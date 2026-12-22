/**
 * Cuatros alternados: la app toca cuatro compases sobre los acordes (frases generadas con reglas: arrancan en un guide tone, caminan por la
 * escala del acorde y cierran en una nota del acorde) y los cuatro siguientes son tuyos, y así sin parar. Es el diálogo del jazz, y obliga
 * a contestar lo que se acaba de oír. Después se mira la toma: si contestaste, si pisaste a la app y si tu respuesta cayó en los acordes.
 */
import type { MelNote } from '../exercises/generators';
import { barLen, chordAt, type Chart } from '../theory/chart';
import { qdef } from '../theory/chords';
import { degreeNote, midi, mod, placeNear } from '../theory/notes';
import { SCALES } from '../theory/scales';
import { medir, type Medidas } from './retosSolo';

/** Compases por turno. */
export const TURNO = 4;

/** ¿El compás es de la app (true) o tuyo (false)? Los turnos alternan de a cuatro compases, empezando por la app. */
export const turnoDeLaApp = (compas: number, largo = TURNO) => Math.floor(compas / largo) % 2 === 0;

/** Los turnos de la forma como [desde, hasta, deLaApp] (compases 0-based, inclusive). */
export function turnos(chart: Chart, largo = TURNO): [number, number, boolean][] {
  const out: [number, number, boolean][] = [];
  for (let b = 0; b < chart.bars; b += largo) out.push([b, Math.min(chart.bars - 1, b + largo - 1), turnoDeLaApp(b, largo)]);
  return out;
}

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

/** La melodía de la app: una frase por compás en los turnos de la app, sobre la forma completa. */
export function generarCuatros(chart: Chart, semilla: number, largo = TURNO): MelNote[] {
  const r = rng(semilla + 1);
  const bl = barLen(chart);
  const out: MelNote[] = [];
  let ref = 66;
  for (let b = 0; b < chart.bars; b++) {
    if (!turnoDeLaApp(b, largo)) continue;
    const ult = b % largo === largo - 1 || b === chart.bars - 1 || !turnoDeLaApp(b + 1, largo);
    const cc = chordAt(chart, b * bl);
    if (!cc) continue;
    const d = qdef(cc.chord);
    const pcsEscala = SCALES[d.scale].degrees.map((g) => mod(midi(placeNear(degreeNote(cc.chord.root, g), 60)), 12));
    const pcsAcorde = d.tones.map((g) => mod(midi(placeNear(degreeNote(cc.chord.root, g), 60)), 12));
    const pcsGuide = d.guide.map((g) => mod(midi(placeNear(degreeNote(cc.chord.root, g), 60)), 12));
    const escala = enRegistro(pcsEscala);
    const acorde = enRegistro(pcsAcorde);
    const guide = enRegistro(pcsGuide);
    const cerca = (l: number[], x: number) => l.reduce((a, c) => (Math.abs(c - x) < Math.abs(a - x) ? c : a), l[0]);
    const ritmo = RITMOS[Math.floor(r() * RITMOS.length)];
    // a veces el último compás del turno es más corto: respira
    const notas = ult ? ritmo.slice(0, Math.max(3, ritmo.length - 1)) : ritmo;
    let dir = r() < 0.5 ? 1 : -1;
    let actual = cerca(guide, ref); // arranca en un guide tone
    notas.forEach(([start, dur], i) => {
      if (i > 0) {
        if (i === notas.length - 1 && ult) actual = cerca(acorde, actual + dir); // cierra en el acorde
        else if (r() < 0.25) actual = cerca(acorde, actual + dir * (3 + Math.floor(r() * 3))); // un salto por notas del acorde
        else {
          const k = escala.indexOf(cerca(escala, actual)) + dir; // paso por la escala
          actual = escala[Math.max(0, Math.min(escala.length - 1, k))];
        }
        if (actual >= ALTO - 2) dir = -1;
        else if (actual <= BAJO + 2) dir = 1;
        else if (r() < 0.2) dir = -dir;
      }
      out.push({ start: b * bl + start, dur, pitch: placeNear(noteDe(actual, cc.chord.root), actual) });
      ref = actual;
    });
  }
  return out;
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
export function evaluarCuatros(chart: Chart, notas: MelNote[], largo = TURNO): ResultadoCuatros {
  const bl = barLen(chart);
  const tocadas = notas.filter((n) => n.pitch);
  const enTurno = (n: MelNote) => Math.floor(n.start / bl);
  const tuyas = tocadas.filter((n) => !turnoDeLaApp(enTurno(n), largo));
  const pisadas = tocadas.length - tuyas.length;
  const mios = turnos(chart, largo).filter((t) => !t[2]);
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

