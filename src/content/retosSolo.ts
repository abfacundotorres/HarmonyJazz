/**
 * Retos de solo: consignas que suben de dificultad y se comprueban con lo que tocaste en una toma. Cada reto mira una sola cosa
 * (aterrizar en guide tones, cerrar las frases en notas del acorde, empezar en contratiempo…), así se sabe qué practicar. Todo
 * sale de las notas detectadas, con tolerancias amplias: el micrófono se equivoca, y un reto que dice «mal» sin motivo desanima.
 */
import type { MelNote } from '../exercises/generators';
import { analyzeSolo } from '../pitch/transcribe';
import { analyzePc, type Chord } from '../theory/chords';
import { chordAt, pulseLen, type Chart } from '../theory/chart';
import { midi, mod } from '../theory/notes';

export interface Medidas {
  notas: number;
  /** Acordes de la forma y cuántos tuvieron al menos una nota. */
  acordes: number;
  acordesConNotas: number;
  /** % de cambios de acorde con un guide tone al llegar. */
  guide: number;
  /** % de notas en tiempo fuerte que son del acorde. */
  fuertes: number;
  frases: number;
  /** % de frases que arrancan en contratiempo. */
  inicioContratiempo: number;
  /** % de frases que terminan en una nota del acorde. */
  finalAcorde: number;
  /** % de la forma en silencio. */
  espacio: number;
  /** Frase más larga, en corcheas. */
  fraseMaxima: number;
  /** Notas cromáticas que resuelven por semitono a una nota del acorde. */
  aproximaciones: number;
  /** % de acordes con notas que se resolvieron con 3 notas distintas o menos. */
  pocasNotas: number;
  /** Rango en semitonos. */
  registro: number;
  cromaticas: number;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** Un silencio de una negra o más separa una frase de la siguiente. */
const SILENCIO_FRASE = 2;

/** Agrupa las notas (ordenadas, con altura) en frases: un silencio de una negra o más corta la frase. */
export function frasesDe(tocadas: MelNote[]): MelNote[][] {
  const frases: MelNote[][] = [];
  for (const n of tocadas) {
    const ult = frases[frases.length - 1];
    const fin = ult ? ult[ult.length - 1].start + ult[ult.length - 1].dur : -Infinity;
    if (ult && n.start - fin < SILENCIO_FRASE) ult.push(n);
    else frases.push([n]);
  }
  return frases;
}

export function medir(notas: MelNote[], chart: Chart): Medidas {
  const tocadas = notas.filter((n) => n.pitch).sort((a, b) => a.start - b.start);
  const a = analyzeSolo(notas, chart);
  const pulso = pulseLen(chart);
  const m = (n: MelNote) => midi(n.pitch!);
  const acordeDe = (n: MelNote): Chord | null => chordAt(chart, n.start)?.chord ?? null;
  const rol = (n: MelNote) => {
    const c = acordeDe(n);
    return c ? analyzePc(c, mod(m(n), 12)).role : 'chromatic';
  };

  const frases = frasesDe(tocadas);
  const iniciosOff = frases.filter((f) => f[0].start % pulso !== 0).length;
  const finalesAcorde = frases.filter((f) => rol(f[f.length - 1]) === 'chord').length;
  const largo = Math.max(0, ...frases.map((f) => f[f.length - 1].start + f[f.length - 1].dur - f[0].start));

  let aprox = 0;
  for (let i = 0; i + 1 < tocadas.length; i++) {
    if (rol(tocadas[i]) === 'chromatic' && Math.abs(m(tocadas[i + 1]) - m(tocadas[i])) === 1 && rol(tocadas[i + 1]) === 'chord') aprox++;
  }

  let conNotas = 0;
  let pocas = 0;
  for (const c of chart.chords) {
    const dentro = tocadas.filter((n) => n.start >= c.start && n.start < c.start + c.dur);
    if (!dentro.length) continue;
    conNotas++;
    if (new Set(dentro.map((n) => mod(m(n), 12))).size <= 3) pocas++;
  }

  const ms = tocadas.map(m);
  return {
    notas: tocadas.length,
    acordes: chart.chords.length,
    acordesConNotas: conNotas,
    guide: a.guideLandings,
    fuertes: a.strongChordTones,
    frases: frases.length,
    inicioContratiempo: pct(iniciosOff, frases.length),
    finalAcorde: pct(finalesAcorde, frases.length),
    espacio: a.space,
    fraseMaxima: largo,
    aproximaciones: aprox,
    pocasNotas: pct(pocas, conNotas),
    registro: ms.length ? Math.max(...ms) - Math.min(...ms) : 0,
    cromaticas: a.chromatic,
  };
}

export interface Reto {
  id: string;
  titulo: string;
  /** Qué hacer en el chorus. */
  consigna: string;
  /** Por qué sirve. */
  para: string;
  /** Cumple, y una frase con el número que decide. */
  evaluar: (m: Medidas) => { ok: boolean; detalle: string };
}

const MIN_FRASES = 4;
/** Hace falta tocar en una parte razonable de la forma para que el resultado valga. */
const cubre = (m: Medidas, fraccion = 0.6) => m.acordes > 0 && m.acordesConNotas / m.acordes >= fraccion;

export const RETOS: Reto[] = [
  {
    id: 'respiro',
    titulo: 'Frases con aire',
    consigna: 'Un chorus en frases cortas: tocá una idea, respirá y recién después la siguiente. Ninguna frase más larga que dos compases.',
    para: 'Las frases cortas y respiradas se oyen y te cuidan la embocadura.',
    evaluar: (m) => ({
      ok: m.frases >= MIN_FRASES && m.espacio >= 20 && m.espacio <= 65 && m.fraseMaxima <= 16,
      detalle: `${m.frases} frases, ${m.espacio} % de silencio, la más larga de ${Math.round(m.fraseMaxima / 2)} tiempos (hasta 8 vale).`,
    }),
  },
  {
    id: 'guide',
    titulo: 'Aterrizar en la 3.ª o la 7.ª',
    consigna: 'Un chorus donde, apenas cambia el acorde, la primera nota sea su 3.ª o su 7.ª. Lo de entre medio es libre.',
    para: 'Los guide tones son lo que hace que se escuche la armonía en tu línea.',
    evaluar: (m) => ({ ok: cubre(m) && m.guide >= 70, detalle: `Aterrizaste bien en el ${m.guide} % de los cambios (con 70 % alcanza).` }),
  },
  {
    id: 'final',
    titulo: 'Cerrar cada frase en una nota del acorde',
    consigna: 'Un chorus en el que cada frase termine en una nota del acorde que suena (fundamental, 3.ª, 5.ª o 7.ª).',
    para: 'Una frase que termina en el acorde suena resuelta; una que termina afuera, sin terminar.',
    evaluar: (m) => ({ ok: m.frases >= MIN_FRASES && m.finalAcorde >= 70, detalle: `${m.finalAcorde} % de las ${m.frases} frases cerraron en el acorde (con 70 % alcanza).` }),
  },
  {
    id: 'fuertes',
    titulo: 'Notas del acorde en los tiempos fuertes',
    consigna: 'Un chorus con notas del acorde en los tiempos fuertes (1, 2, 3, 4). En los contratiempos, notas de paso.',
    para: 'Ahí está el esqueleto de una línea: lo fuerte afirma el acorde, lo débil lo adorna.',
    evaluar: (m) => ({ ok: cubre(m) && m.fuertes >= 65, detalle: `${m.fuertes} % de tus notas en tiempo fuerte eran del acorde (con 65 % alcanza).` }),
  },
  {
    id: 'contratiempo',
    titulo: 'Empezar las frases en el «y»',
    consigna: 'Un chorus en el que las frases arranquen en el contratiempo (el «y» del tiempo), no encima del pulso.',
    para: 'Entrar atrasado de entrada es lo que más ayuda al swing.',
    evaluar: (m) => ({ ok: m.frases >= MIN_FRASES && m.inicioContratiempo >= 60, detalle: `${m.inicioContratiempo} % de las ${m.frases} frases empezaron en contratiempo (con 60 % alcanza).` }),
  },
  {
    id: 'pocas',
    titulo: 'Solo con tres notas por acorde',
    consigna: 'Un chorus usando como mucho tres notas distintas sobre cada acorde. Hacé que suene a música con esa limitación.',
    para: 'Con pocas notas se oyen el ritmo y la intención; es la mejor forma de dejar de tocar escalas.',
    evaluar: (m) => ({ ok: cubre(m) && m.pocasNotas >= 80, detalle: `En el ${m.pocasNotas} % de los acordes usaste tres notas o menos (con 80 % alcanza).` }),
  },
  {
    id: 'aproximacion',
    titulo: 'Aproximación cromática',
    consigna: 'Un chorus con al menos tres notas que lleguen a una nota del acorde desde medio tono (de abajo o de arriba).',
    para: 'Es el recurso más usado del bebop para que una nota del acorde «llegue» con tensión.',
    evaluar: (m) => ({ ok: m.aproximaciones >= 3, detalle: `Hiciste ${m.aproximaciones} aproximaciones por semitono (con 3 alcanza).` }),
  },
  {
    id: 'registro',
    titulo: 'Usar más de una octava y media',
    consigna: 'Un chorus que recorra por lo menos una octava y media (18 semitonos), subiendo y bajando de registro.',
    para: 'El registro da forma al solo: arranque grave, clímax agudo, vuelta.',
    evaluar: (m) => ({ ok: m.notas >= 10 && m.registro >= 18, detalle: `Recorriste ${m.registro} semitonos (con 18 alcanza).` }),
  },
];

/** Cuántos retos están logrados (sólo cuentan los que existen). */
export const cuantosLogrados = (logrados: Record<string, unknown>) => RETOS.filter((r) => Object.hasOwn(logrados, r.id)).length;

export const retoPorId = (id: string) => RETOS.find((r) => r.id === id);

/** Primer reto que todavía no se logró (null si están todos). */
export function retoActual(logrados: Record<string, unknown>): Reto | null {
  return RETOS.find((r) => !(r.id in logrados)) ?? null;
}

/** Mejor chorus de la toma para evaluar: el que tiene más notas. */
export function mejorChorus(choruses: { notes: MelNote[] }[]): MelNote[] | null {
  let mejor: MelNote[] | null = null;
  let max = 0;
  for (const c of choruses) {
    const n = c.notes.filter((x) => x.pitch).length;
    if (n > max) {
      max = n;
      mejor = c.notes;
    }
  }
  return mejor;
}

/** Evalúa un reto sobre todos los coros de la toma: pasa si algún coro lo cumple. Devuelve el detalle del que más se acercó (el primero que lo cumple, o el último). */
export function evaluarToma(reto: Reto, choruses: { notes: MelNote[] }[], chart: Chart): { ok: boolean; detalle: string; coro: number } | null {
  let ultimo: { ok: boolean; detalle: string; coro: number } | null = null;
  for (const c of choruses) {
    if (c.notes.filter((n) => n.pitch).length < 6) continue;
    const r = reto.evaluar(medir(c.notes, chart));
    ultimo = { ...r, coro: choruses.indexOf(c) };
    if (r.ok) return ultimo;
  }
  return ultimo;
}
