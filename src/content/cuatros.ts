/**
 * Cuatros alternados: la app toca cuatro compases sobre los acordes (frases generadas con reglas, en varios estilos: arrancan en un guide
 * tone y cierran en una nota del acorde) y los cuatro siguientes son tuyos, y así sin parar. Es el diálogo del jazz, y obliga
 * a contestar lo que se acaba de oír. Después se mira la toma: si contestaste, si pisaste a la app y si tu respuesta cayó en los acordes.
 */
import type { MelNote } from '../exercises/generators';
import { barLen, chordAt, type Chart } from '../theory/chart';
import { qdef, type Chord } from '../theory/chords';
import { degreeNote, degreePc, midi, mod, pc, placeNear } from '../theory/notes';
import { SCALES } from '../theory/scales';
import { medir, type Medidas } from './retosSolo';

/** Compases por turno. */
export const TURNO = 4;

/** Largos de turno que se ofrecen, en compases. */
export const LARGOS = [2, 4, 8] as const;

/** Cómo son las frases de la app. */
export type Estilo = 'mezcla' | 'lineas' | 'riff' | 'arpegios' | 'bebop' | 'aire';
export const ESTILOS: { id: Estilo; nombre: string; ayuda: string }[] = [
  { id: 'mezcla', nombre: 'Mezcla', ayuda: 'Cada turno de la app cambia de estilo.' },
  { id: 'lineas', nombre: 'Líneas', ayuda: 'Por la escala de cada acorde. Contestá siguiendo la dirección de la última frase.' },
  { id: 'riff', nombre: 'Riff', ayuda: 'Una misma idea repetida y adaptada a cada acorde. Contestá con su ritmo y otras notas.' },
  { id: 'arpegios', nombre: 'Arpegios', ayuda: 'Sube por el acorde hasta la 9.ª y baja por la escala. Contestá al revés: bajá por el acorde.' },
  { id: 'bebop', nombre: 'Bebop', ayuda: 'Corcheas que llegan por semitono al guide tone siguiente. Contestá con una llegada cromática.' },
  { id: 'aire', nombre: 'Con aire', ayuda: 'Pocas notas largas. Contestá con más movimiento, o con el mismo espacio.' },
];

/** ¿El compás es de la app (true) o tuyo (false)? Los turnos alternan; empieza la app salvo que se pida lo contrario. */
export const turnoDeLaApp = (compas: number, largo = TURNO, empiezaApp = true) => (Math.floor(compas / largo) % 2 === 0) === empiezaApp;

/** Los turnos de la forma como [desde, hasta, deLaApp] (compases 0-based, inclusive). */
export function turnos(chart: Chart, largo = TURNO, empiezaApp = true): [number, number, boolean][] {
  const out: [number, number, boolean][] = [];
  for (let b = 0; b < chart.bars; b += largo) out.push([b, Math.min(chart.bars - 1, b + largo - 1), turnoDeLaApp(b, largo, empiezaApp)]);
  return out;
}

/**
 * ¿Empieza la app en esta vuelta? Con una cantidad impar de turnos (un blues de 12 en cuatros) el diálogo sigue de largo: la vuelta que
 * viene arranca el otro, y así nadie toca dos turnos seguidos.
 */
export const empiezaLaApp = (compases: number, largo: number, empiezaApp: boolean, vuelta: number) =>
  Math.ceil(compases / largo) % 2 === 1 && vuelta % 2 === 1 ? !empiezaApp : empiezaApp;

/** Generador pseudoaleatorio con semilla (mulberry32): el mismo número da la misma frase. */
function rng(semilla: number) {
  let a = (semilla * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ritmos de un compás (inicio, duración en corcheas): siempre dejan aire al final. */
const RITMOS: [number, number][][] = [
  [[1, 1], [2, 1], [3, 1], [4, 2]],
  [[0, 2], [2, 1], [3, 1], [4, 1]],
  [[1, 1], [2, 1], [3, 2], [5, 1]],
  [[0, 1], [1, 1], [2, 1], [3, 1], [4, 2]],
  [[1, 2], [3, 1], [4, 1], [5, 2]],
  [[0, 1], [1, 1], [2, 1], [4, 1], [5, 1], [6, 1]],
  [[2, 1], [3, 1], [4, 1], [5, 1], [6, 2]],
];
const BAJO = 55;
const ALTO = 79;

/** Todas las alturas (midi) de unas clases de altura dentro del registro, de grave a agudo. */
const enRegistro = (pcs: number[]) => {
  const l: number[] = [];
  for (let m = BAJO; m <= ALTO; m++) if (pcs.includes(mod(m, 12))) l.push(m);
  return l;
};

/** Riffs: el dibujo de una idea, en pasos de escala desde la nota de arranque. */
const DIBUJOS = [[0, 1, 2, 0, -1, 0], [0, -1, 0, 2, 1, 0], [0, 2, 1, -1, 0, 2], [0, 0, 1, 0, -1, -2], [0, -2, -1, 0, 1, 0]];
/** Ritmos de una frase con aire: dos o tres notas largas. */
const LARGAS: [number, number][][] = [[[0, 3], [3, 3]], [[1, 2], [3, 3]], [[2, 4]], [[0, 2], [3, 3]], [[1, 1], [2, 4]]];
/** Ritmos de arpegio: suben de corrido y, si queda lugar, bajan. */
const DE_CORRIDO: [number, number][][] = [
  [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1]],
  [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1]],
  [[0, 1], [1, 1], [2, 1], [3, 2]],
  [[2, 1], [3, 1], [4, 1], [5, 1]],
];

const cerca = (l: number[], x: number) => l.reduce((a, c) => (Math.abs(c - x) < Math.abs(a - x) ? c : a), l[0]);
/** La nota que está `pasos` lugares más arriba o más abajo en la lista (sin salirse del registro). */
const mover = (l: number[], x: number, pasos: number) => l[Math.max(0, Math.min(l.length - 1, l.indexOf(cerca(l, x)) + pasos))];
/** La más cercana sin repetir la misma altura (dos notas iguales seguidas cortan la línea). */
const cercaDistinta = (l: number[], x: number, no: number) => cerca(l.filter((y) => y !== no), x);

/** Las alturas útiles de un acorde dentro del registro. */
function alturas(c: Chord) {
  const d = qdef(c);
  const pcs = (gs: readonly string[]) => gs.map((g) => mod(pc(c.root) + degreePc(g), 12));
  return { escala: enRegistro(pcs(SCALES[d.scale].degrees)), acorde: enRegistro(pcs(d.tones)), guide: enRegistro(pcs(d.guide)) };
}

export interface OpcionesCuatros {
  estilo?: Estilo;
  /** ¿El primer turno es de la app? */
  empiezaApp?: boolean;
}

/** La melodía de la app en una vuelta de la forma: una frase por turno, sobre los acordes que suenan en cada momento. */
export function generarCuatros(chart: Chart, semilla: number, largo = TURNO, { estilo = 'lineas', empiezaApp = true }: OpcionesCuatros = {}): MelNote[] {
  const r = rng(semilla + 1);
  const azar = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const bl = barLen(chart);
  const enCompas = (rit: [number, number][]) => rit.filter(([s, d]) => s + d <= bl);
  const out: MelNote[] = [];
  let ref = 66;
  const poner = (start: number, dur: number, m: number, c: Chord) => {
    out.push({ start, dur, pitch: placeNear(noteDe(m, c.root), m) });
    ref = m;
  };
  let previo: Estilo | null = null;
  for (const [desde, hasta, app] of turnos(chart, largo, empiezaApp)) {
    if (!app) continue;
    const e: Estilo = estilo === 'mezcla' ? azar(ESTILOS.map((x) => x.id).filter((x) => x !== 'mezcla' && x !== previo)) : estilo;
    previo = e;
    ref = 60 + Math.floor(r() * 13); // cada turno arranca en un lugar distinto del centro del registro
    if (e === 'bebop') {
      turnoBebop(chart, desde, hasta, r, () => ref, poner);
      continue;
    }
    const riff = { ritmo: enCompas(azar(RITMOS)), dibujo: azar(DIBUJOS) };
    for (let b = desde; b <= hasta; b++) {
      const ult = b === hasta;
      const ritmo = enCompas(e === 'riff' ? riff.ritmo : e === 'aire' ? azar(LARGAS) : e === 'arpegios' ? azar(DE_CORRIDO) : azar(RITMOS));
      // a veces el último compás del turno es más corto: respira
      const notas = ult && ritmo.length > 3 ? ritmo.slice(0, ritmo.length - 1) : ritmo;
      let dir = r() < 0.5 ? 1 : -1;
      let ancla = ref;
      let actual = ref;
      let previoAcorde: Chord | null = null;
      notas.forEach(([s, dur], i) => {
        const start = b * bl + s;
        const c = chordAt(chart, start)?.chord;
        if (!c) return;
        const { escala, acorde, guide } = alturas(c);
        const cambia = previoAcorde !== null && previoAcorde !== c;
        previoAcorde = c;
        if (i === 0) {
          // arranca en un guide tone; los arpegios, desde abajo, para tener adónde subir
          actual = cerca(guide, e === 'arpegios' ? ref - 5 : ref);
          ancla = actual;
        } else if (i === notas.length - 1 && ult) actual = cercaDistinta(acorde, actual + dir, actual); // cierra en el acorde
        else if (e === 'riff') actual = mover(escala, ancla, riff.dibujo[i % riff.dibujo.length]);
        else if (cambia) actual = cercaDistinta(guide, actual, actual); // cambió el acorde en medio del compás: se oye el cambio
        else if (e === 'arpegios') {
          if (i <= 3) actual = i === 3 ? mover(escala, mover(acorde, actual, 1), 0) : mover(acorde, actual, 1);
          else actual = mover(escala, actual, -1);
        } else if (e === 'aire') actual = cercaDistinta(acorde, actual + dir * 3, actual);
        else {
          if (r() < 0.25) actual = cercaDistinta(acorde, actual + dir * (3 + Math.floor(r() * 3)), actual); // un salto por notas del acorde
          else actual = mover(escala, actual, dir); // paso por la escala
          if (actual >= ALTO - 2) dir = -1;
          else if (actual <= BAJO + 2) dir = 1;
          else if (r() < 0.2) dir = -dir;
        }
        poner(start, dur, actual, c);
      });
    }
  }
  return out;
}

/**
 * Un turno de bebop: corcheas de corrido (con un respiro en el medio si es largo) en las que cada cambio de acorde cae en un guide tone, y
 * la nota anterior llega a él por semitono, a veces rodeándolo (una de arriba y una de abajo).
 */
function turnoBebop(chart: Chart, desde: number, hasta: number, r: () => number, ref: () => number, poner: (start: number, dur: number, m: number, c: Chord) => void) {
  const bl = barLen(chart);
  const fin = (hasta + 1) * bl - 3; // termina antes del cambio de turno: deja respirar y entrar al otro
  const medio = desde + Math.ceil((hasta - desde + 1) / 2);
  const ts: number[] = [];
  for (let t = desde * bl + (r() < 0.5 ? 1 : 0); t <= fin; t++) {
    if (hasta - desde >= 3 && t >= medio * bl - 2 && t < medio * bl) continue; // el respiro
    ts.push(t);
  }
  const ac = (t: number) => chordAt(chart, t)!;
  // tramos: corcheas seguidas sobre un mismo acorde
  const tramos: number[][] = [];
  ts.forEach((t, i) => (i > 0 && ts[i - 1] === t - 1 && ac(ts[i - 1]).start === ac(t).start ? tramos[tramos.length - 1].push(t) : tramos.push([t])));
  let inicio = cerca(alturas(ac(ts[0]).chord).guide, ref());
  tramos.forEach((tramo, k) => {
    const c = ac(tramo[0]).chord;
    const { escala, acorde } = alturas(c);
    const sig = tramos[k + 1];
    const pegado = !!sig && sig[0] === tramo[tramo.length - 1] + 1;
    // el guide tone del acorde que viene: se elige recién al llegar, cerca de donde quedó la línea
    let meta: number | null = null;
    const elegirMeta = (x: number) => (meta ??= cerca(alturas(ac(sig[0]).chord).guide, Math.max(BAJO + 4, Math.min(ALTO - 4, x))));
    const lado = r() < 0.5 ? 1 : -1;
    const rodeo = r() < 0.5;
    let actual = inicio;
    let dir = inicio >= 69 ? -1 : inicio <= 62 ? 1 : r() < 0.5 ? 1 : -1;
    tramo.forEach((t, i) => {
      const faltan = tramo.length - 1 - i;
      if (i > 0) {
        if (pegado && faltan === 0) actual = elegirMeta(actual + dir * 2) + lado;
        else if (pegado && faltan === 1 && rodeo && i > 1) actual = elegirMeta(actual + dir * 2) - lado;
        else if (!pegado && faltan === 0) actual = cercaDistinta(acorde, actual + dir, actual); // cierra en el acorde
        else {
          if (actual >= ALTO - 3) dir = -1;
          else if (actual <= BAJO + 3) dir = 1;
          else if (r() < 0.15) dir = -dir;
          actual = mover(escala, actual, dir);
        }
      }
      poner(t, 1, actual, c);
    });
    if (sig) inicio = elegirMeta(actual);
  });
}

/** Cuántas vueltas distintas se preparan antes de volver a empezar. */
export const VUELTAS = 8;

/** Las frases de la app para varias vueltas seguidas: en cada una toca otra cosa, y el diálogo sigue de largo si los turnos son impares. */
export function generarVueltas(chart: Chart, semilla: number, largo: number, { estilo = 'mezcla', empiezaApp = true }: OpcionesCuatros = {}): MelNote[][] {
  return Array.from({ length: VUELTAS }, (_, v) => generarCuatros(chart, semilla * VUELTAS + v, largo, { estilo, empiezaApp: empiezaLaApp(chart.bars, largo, empiezaApp, v) }));
}

/** La nota (con la ortografía del acorde) de una altura midi: usa el grado que le corresponde, si es del acorde o la escala. */
function noteDe(m: number, root: import('../theory/notes').Note) {
  const rel = mod(m - midi({ ...root, octave: 4 }), 12);
  const grados = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
  return degreeNote(root, grados[rel]);
}

export interface ResultadoCuatros {
  /** Turnos tuyos en que tocaste (3 notas o más) sobre los que había. */
  respondidos: number;
  turnosTuyos: number;
  /** Notas tocadas encima de los turnos de la app. */
  pisadas: number;
  notasTuyas: number;
  medidas: Medidas;
  logrado: boolean;
  detalle: string;
}

/** Evalúa un chorus de la toma: ¿contestaste en tus turnos, sin pisar a la app, y tu respuesta cayó en los acordes? */
export function evaluarCuatros(chart: Chart, notas: MelNote[], largo = TURNO, empiezaApp = true): ResultadoCuatros {
  const bl = barLen(chart);
  const tocadas = notas.filter((n) => n.pitch);
  const enTurno = (n: MelNote) => Math.floor(n.start / bl);
  const tuyas = tocadas.filter((n) => !turnoDeLaApp(enTurno(n), largo, empiezaApp));
  const pisadas = tocadas.length - tuyas.length;
  const mios = turnos(chart, largo, empiezaApp).filter((t) => !t[2]);
  const respondidos = mios.filter(([d, h]) => tuyas.filter((n) => enTurno(n) >= d && enTurno(n) <= h).length >= 3).length;
  const medidas = medir(tuyas, chart);
  const fit = medidas.guide >= 50 || medidas.finalAcorde >= 60;
  const logrado = mios.length > 0 && respondidos / mios.length >= 0.75 && tocadas.length > 0 && pisadas / tocadas.length <= 0.15 && fit;
  const partes = [`Contestaste ${respondidos} de ${mios.length} turnos tuyos.`];
  if (pisadas / Math.max(1, tocadas.length) > 0.15) partes.push(`Tocaste ${pisadas} notas encima de la app: esperá a que termine.`);
  if (!fit && respondidos > 0) partes.push('Tus respuestas no apoyaron en los acordes: probá empezar en un guide tone y cerrar en una nota del acorde.');
  if (logrado) partes.push('Buen diálogo: contestaste a tiempo y sobre los cambios.');
  return { respondidos, turnosTuyos: mios.length, pisadas, notasTuyas: tuyas.length, medidas, logrado, detalle: partes.join(' ') };
}

