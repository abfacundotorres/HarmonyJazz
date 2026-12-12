/**
 * Entrenamiento del oído: intervalos, calidades de acorde y dictado de guide tones. Núcleo puro (sin audio ni React):
 * genera preguntas como listas de notas a tocar y opciones a elegir, y lleva la cuenta de aciertos para repetir más lo que se falla.
 * Todo está en alturas de concierto; la pantalla traduce los nombres de nota a la lectura elegida.
 */
import { chordTones, parseChord, type Chord } from '../theory/chords';
import { parseChart } from '../theory/chart';
import { EXTRA_ITEMS } from './extraData';
import { generatorById } from '../exercises/generators';
import { degreeNote, midi, parseNote, placeNear, type Note } from '../theory/notes';

export type Rng = () => number;
export type Voice = 'horn' | 'piano';
/** Nota a tocar: `start` y `dur` en segundos desde el comienzo de la pregunta. */
export interface EarEvent {
  midi: number;
  start: number;
  dur: number;
  voice: Voice;
}

// ---------- estadísticas ----------

/** Por ítem: respuestas, aciertos y último día que se contestó (número de día). */
export type EarStats = Record<string, { n: number; ok: number; d: number }>;

export function record(stats: EarStats, id: string, right: boolean, day: number): EarStats {
  const cur = stats[id] ?? { n: 0, ok: 0, d: day };
  return { ...stats, [id]: { n: cur.n + 1, ok: cur.ok + (right ? 1 : 0), d: day } };
}

/** Peso para elegir un ítem: lo que nunca se contestó y lo que se falla pesan más; con pocos datos se supone un 50 %. */
export function weight(s: EarStats[string] | undefined): number {
  const n = s?.n ?? 0;
  const ok = s?.ok ?? 0;
  const rate = (ok + 1) / (n + 2); // acierto suavizado
  return 0.4 + 3 * (1 - rate);
}

/** Elige un ítem según el peso; no repite el anterior si hay alternativa. */
export function pickItem(ids: readonly string[], stats: EarStats, rng: Rng, last?: string): string {
  const pool = ids.length > 1 ? ids.filter((i) => i !== last) : ids;
  const w = pool.map((i) => weight(stats[i]));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= w[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export const rate = (s: EarStats[string] | undefined) => (s && s.n > 0 ? s.ok / s.n : null);

// ---------- intervalos ----------

export const INTERVAL_NAMES: Record<number, string> = {
  1: '2ª menor', 2: '2ª mayor', 3: '3ª menor', 4: '3ª mayor', 5: '4ª justa', 6: 'Tritono',
  7: '5ª justa', 8: '6ª menor', 9: '6ª mayor', 10: '7ª menor', 11: '7ª mayor', 12: '8ª justa',
};
export const INTERVAL_SEMIS = Object.keys(INTERVAL_NAMES).map(Number);
export type IntervalMode = 'asc' | 'desc' | 'harm';
export const MODE_LABEL: Record<IntervalMode, string> = { asc: 'Ascendente', desc: 'Descendente', harm: 'Armónico' };
export const intervalId = (mode: IntervalMode, semis: number) => `i:${mode}:${semis}`;

export interface Question {
  /** Ítem que se contabiliza (el de la respuesta correcta). */
  id: string;
  prompt: string;
  events: EarEvent[];
  options: { id: string; label: string }[];
  answer: string;
  /** Cómo sonaría cada opción con la misma nota de partida, para comparar la respuesta con la correcta. */
  optionEvents: Record<string, EarEvent[]>;
  /** Acordes de la respuesta (cifrado de concierto), para mostrarlos al contestar. */
  chords?: string[];
}

const between = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

const intervalEvents = (mode: IntervalMode, a: number, semis: number): EarEvent[] => {
  const b = mode === 'desc' ? a - semis : a + semis;
  return mode === 'harm'
    ? [{ midi: a, start: 0, dur: 2, voice: 'piano' }, { midi: b, start: 0, dur: 2, voice: 'piano' }]
    : [{ midi: a, start: 0, dur: 0.9, voice: 'horn' }, { midi: b, start: 1, dur: 1.2, voice: 'horn' }];
};

/** Pregunta de intervalo. La nota de base queda entre Sol3 y Sol4 (concierto) y la otra dentro del registro de la trompeta. */
export function intervalQuestion(mode: IntervalMode, semis: number, rng: Rng): Question {
  const low = 55;
  const high = 79;
  let a = between(rng, 55, 67);
  if (mode === 'desc') a = Math.max(a, low + semis);
  if (mode !== 'desc') a = Math.min(a, high - semis);
  return {
    id: intervalId(mode, semis),
    prompt: '¿Qué intervalo es?',
    events: intervalEvents(mode, a, semis),
    options: INTERVAL_SEMIS.map((x) => ({ id: String(x), label: INTERVAL_NAMES[x] })),
    answer: String(semis),
    optionEvents: Object.fromEntries(INTERVAL_SEMIS.map((x) => [String(x), intervalEvents(mode, a, x)])),
  };
}

// ---------- calidades de acorde ----------

export interface QualityDef {
  label: string;
  /** Semitonos sobre la fundamental. */
  tones: number[];
  seventh: boolean;
}
export const QUALITY_DEFS: Record<string, QualityDef> = {
  maj: { label: 'Mayor', tones: [0, 4, 7], seventh: false },
  min: { label: 'Menor', tones: [0, 3, 7], seventh: false },
  dim: { label: 'Disminuido', tones: [0, 3, 6], seventh: false },
  aug: { label: 'Aumentado', tones: [0, 4, 8], seventh: false },
  maj7: { label: 'maj7', tones: [0, 4, 7, 11], seventh: true },
  m7: { label: 'm7', tones: [0, 3, 7, 10], seventh: true },
  dom7: { label: '7 (dominante)', tones: [0, 4, 7, 10], seventh: true },
  m7b5: { label: 'm7♭5', tones: [0, 3, 6, 10], seventh: true },
};
export type ChordSet = 'triads' | 'sevenths';
export const CHORD_SETS: Record<ChordSet, string[]> = {
  triads: ['maj', 'min', 'dim', 'aug'],
  sevenths: ['maj7', 'm7', 'dom7', 'm7b5'],
};
export type ChordMode = 'arp' | 'block';
export const CHORD_MODE_LABEL: Record<ChordMode, string> = { arp: 'Arpegiado', block: 'En bloque' };
export const chordId = (mode: ChordMode, q: string) => `c:${mode}:${q}`;

const chordEvents = (mode: ChordMode, root: number, q: string): EarEvent[] => {
  const notes = QUALITY_DEFS[q].tones.map((t) => root + t);
  return mode === 'arp'
    ? notes.map((m, i) => ({ midi: m, start: i * 0.55, dur: 0.7, voice: 'horn' as Voice }))
    : notes.map((m) => ({ midi: m, start: 0, dur: 2.2, voice: 'piano' as Voice }));
};

export function chordQuestion(set: ChordSet, mode: ChordMode, q: string, rng: Rng): Question {
  const root = between(rng, 48, 58);
  return {
    id: chordId(mode, q),
    prompt: '¿Qué calidad de acorde es?',
    events: chordEvents(mode, root, q),
    options: CHORD_SETS[set].map((k) => ({ id: k, label: QUALITY_DEFS[k].label })),
    answer: q,
    optionEvents: Object.fromEntries(CHORD_SETS[set].map((k) => [k, chordEvents(mode, root, k)])),
  };
}

// ---------- progresiones ----------

export interface ProgDef {
  label: string;
  /** Cada acorde: semitonos sobre la tónica, calidad (de QUALITY_DEFS) y sufijo para el cifrado. */
  chords: { off: number; q: string; suffix: string }[];
}
/** Progresiones típicas del jazz; las opciones de la pregunta son todas. */
export const PROGS: Record<string, ProgDef> = {
  iivI: { label: 'ii–V–I mayor', chords: [{ off: 2, q: 'm7', suffix: 'm7' }, { off: 7, q: 'dom7', suffix: '7' }, { off: 0, q: 'maj7', suffix: 'maj7' }] },
  iivIm: { label: 'ii–V–I menor', chords: [{ off: 2, q: 'm7b5', suffix: 'm7b5' }, { off: 7, q: 'dom7', suffix: '7' }, { off: 0, q: 'm7', suffix: 'm7' }] },
  IviiiV: { label: 'I–vi–ii–V', chords: [{ off: 0, q: 'maj7', suffix: 'maj7' }, { off: 9, q: 'm7', suffix: 'm7' }, { off: 2, q: 'm7', suffix: 'm7' }, { off: 7, q: 'dom7', suffix: '7' }] },
  iiiviiiV: { label: 'iii–VI7–ii–V', chords: [{ off: 4, q: 'm7', suffix: 'm7' }, { off: 9, q: 'dom7', suffix: '7' }, { off: 2, q: 'm7', suffix: 'm7' }, { off: 7, q: 'dom7', suffix: '7' }] },
  IIVVI: { label: 'I–IV–V–I', chords: [{ off: 0, q: 'maj7', suffix: 'maj7' }, { off: 5, q: 'maj7', suffix: 'maj7' }, { off: 7, q: 'dom7', suffix: '7' }, { off: 0, q: 'maj7', suffix: 'maj7' }] },
  sub: { label: 'ii–♭II7–I (sustitución tritonal)', chords: [{ off: 2, q: 'm7', suffix: 'm7' }, { off: 1, q: 'dom7', suffix: '7' }, { off: 0, q: 'maj7', suffix: 'maj7' }] },
  imivV: { label: 'i–iv–V (menor)', chords: [{ off: 0, q: 'm7', suffix: 'm7' }, { off: 5, q: 'm7', suffix: 'm7' }, { off: 7, q: 'dom7', suffix: '7' }] },
};
export const PROG_IDS = Object.keys(PROGS);
export const progId = (k: string) => `p:${k}`;

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** El bajo en el registro grave y las demás notas del acorde en posición cerrada sobre la zona central del piano. */
const progEvents = (key: string, tonicPc: number, base: number): EarEvent[] => {
  const out: EarEvent[] = [];
  PROGS[key].chords.forEach((c, i) => {
    const rootPc = (tonicPc + c.off) % 12;
    const start = i * 1.7;
    out.push({ midi: base + ((rootPc - base) % 12 + 12) % 12, start, dur: 1.6, voice: 'piano' });
    const tones = QUALITY_DEFS[c.q].tones.slice(1).map((t) => {
      const pc = (rootPc + t) % 12;
      return 55 + ((pc - 55) % 12 + 12) % 12;
    });
    for (const m of tones) out.push({ midi: m, start, dur: 1.6, voice: 'piano' });
  });
  return out;
};

export function progQuestion(key: string, rng: Rng): Question {
  const tonicPc = between(rng, 0, 11);
  const base = 36;
  return {
    id: progId(key),
    prompt: '¿Qué progresión es?',
    events: progEvents(key, tonicPc, base),
    options: PROG_IDS.map((k) => ({ id: k, label: PROGS[k].label })),
    answer: key,
    optionEvents: Object.fromEntries(PROG_IDS.map((k) => [k, progEvents(k, tonicPc, base)])),
    chords: PROGS[key].chords.map((c) => NAMES[(tonicPc + c.off) % 12] + c.suffix),
  };
}

// ---------- patrones de línea ----------

/** Patrones que se reconocen de oído: los generadores del camino de líneas, sobre un mismo acorde. */
export const PATRONES: { id: string; label: string }[] = [
  { id: 'tri', label: 'Tríada' },
  { id: 'tri1', label: 'Tríada + 1' },
  { id: 'cel', label: 'Célula 1-2-3-5 / 1-♭3-4-5' },
  { id: 'arp', label: 'Arpegio 1-3-5-7-9' },
  { id: 'pent', label: 'Pentatónica' },
];
export const PATRON_IDS = PATRONES.map((p) => p.id);
export const patronId = (k: string) => `pt:${k}`;
/** Acordes sobre los que suenan: la célula y la pentatónica cambian según sea mayor, menor o dominante. */
const ACORDES_PATRON = [
  { suffix: 'maj7', q: 'maj7' },
  { suffix: 'm7', q: 'm7' },
  { suffix: '7', q: 'dom7' },
];
const PATRON_RANGO = { low: 55, high: 77 };
const CORCHEA = 0.32;

const patronEvents = (patron: string, nombre: string, suffix: string, root: number): EarEvent[] => {
  const notes = generatorById(patron).run(parseChart(`${nombre}${suffix}`), PATRON_RANGO);
  const out: EarEvent[] = [];
  const largo = Math.max(...notes.map((n) => n.start + n.dur));
  // el acorde en el piano: fundamental grave y las notas del acorde juntas, debajo de la línea
  const q = QUALITY_DEFS[ACORDES_PATRON.find((a) => a.suffix === suffix)!.q];
  for (const t of q.tones) out.push({ midi: root + t, start: 0, dur: largo * CORCHEA, voice: 'piano' });
  for (const n of notes) if (n.pitch) out.push({ midi: midi(n.pitch), start: 0.4 + n.start * CORCHEA, dur: n.dur * CORCHEA * 0.92, voice: 'horn' });
  return out;
};

/**
 * Pregunta de patrón de línea: suena una línea sobre un acorde (con el acorde en el piano) y se elige qué patrón es. Todas
 * las opciones se pueden oír sobre el mismo acorde para comparar con la respuesta.
 */
export function patronQuestion(patron: string, rng: Rng): Question {
  const rootPc = between(rng, 0, 11);
  const nombre = NAMES[rootPc];
  const ac = ACORDES_PATRON[between(rng, 0, ACORDES_PATRON.length - 1)];
  const root = 48 + ((rootPc - 48) % 12 + 12) % 12; // el piano, desde el Do2 hacia arriba
  return {
    id: patronId(patron),
    prompt: '¿Qué patrón toca la trompeta?',
    events: patronEvents(patron, nombre, ac.suffix, root),
    options: PATRONES.map((p) => ({ id: p.id, label: p.label })),
    answer: patron,
    optionEvents: Object.fromEntries(PATRON_IDS.map((k) => [k, patronEvents(k, nombre, ac.suffix, root)])),
    chords: [nombre + ac.suffix],
  };
}

// ---------- dictado de guide tones ----------

export type GtDegree = '1' | '3' | '5' | '7';
export interface GtSlot {
  chord: string; // cifrado en concierto
  /** Nombre de cada nota del acorde (concierto, ortografía correcta), por grado. */
  names: Record<GtDegree, Note>;
  /** Grado que toca la trompeta (3ª o 7ª). */
  played: '3' | '7';
}
export interface GtQuestion {
  key: string;
  slots: GtSlot[];
  events: EarEvent[];
}

const II_V_I = [
  { deg: '2', suffix: 'm7' },
  { deg: '5', suffix: '7' },
  { deg: '1', suffix: 'maj7' },
] as const;

/** ii–V–I mayor: el piano toca fundamental y quinta (sin 3ª ni 7ª) y la trompeta una línea de guide tones con la conducción más cercana. */
export function guideToneQuestion(key: string, rng: Rng, stats: EarStats = {}): GtQuestion {
  // la 3ª y la 7ª salen según lo que se falla de cada una
  const w3 = weight(stats[gtId('3')]);
  const w7 = weight(stats[gtId('7')]);
  const tonic = parseNote(key);
  let prev = 64;
  const slots: GtSlot[] = [];
  const events: EarEvent[] = [];
  II_V_I.forEach((c, i) => {
    const root = degreeNote(tonic, c.deg);
    const chord: Chord = parseChord(`${spell(root)}${c.suffix}`);
    const t = chordTones(chord); // 1, 3, 5, 7
    const names: Record<GtDegree, Note> = { '1': t[0], '3': t[1], '5': t[2], '7': t[3] };
    // cada acorde toca la 3ª o la 7ª, con más chance la que peor sale
    const played: '3' | '7' = rng() < w3 / (w3 + w7) ? '3' : '7';
    // la aparición más cercana a la nota anterior dentro del registro de la trompeta
    const pcN = midi(placeNear(names[played], 60, 'near')) % 12;
    let m = -1;
    for (let c = 55; c <= 76; c++) if (c % 12 === pcN && (m < 0 || Math.abs(c - prev) < Math.abs(m - prev))) m = c;
    prev = m;
    const start = i * 2.2;
    const r = midi(placeNear(chord.root, 45, 'near'));
    const f = midi(placeNear(names['5'], r + 5, 'up'));
    events.push({ midi: r, start, dur: 2, voice: 'piano' }, { midi: f, start, dur: 2, voice: 'piano' });
    events.push({ midi: m, start: start + 0.05, dur: 1.9, voice: 'horn' });
    slots.push({ chord: spell(root) + c.suffix, names, played });
  });
  return { key, slots, events };
}

const spell = (n: Note) => {
  const acc = n.acc < 0 ? 'b'.repeat(-n.acc) : '#'.repeat(n.acc);
  return 'CDEFGAB'[n.letter] + acc;
};

// ---------- dictado melódico ----------

export interface DictQuestion {
  key: string;
  /** Grados de la escala mayor (1–7) de cada nota de la melodía. */
  degrees: number[];
  /** Nombre de cada nota (concierto, ortografía correcta). */
  names: Note[];
  events: EarEvent[];
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const DICT_DEGREES = [1, 2, 3, 4, 5, 6, 7];
export const dictId = (d: number) => `d:${d}`;
export const DICT_LEN = 4;

/** Posición diatónica (0 = tónica, 7 = octava) → semitonos sobre la tónica. */
const semisOf = (p: number) => MAJOR[((p % 7) + 7) % 7] + 12 * Math.floor(p / 7);

/**
 * Melodía de cuatro notas en una tonalidad mayor: el piano toca la tónica (acorde de Imaj7) y la trompeta la melodía,
 * moviéndose por grados cercanos. Los grados que más se fallan salen más seguido.
 */
export function dictadoQuestion(key: string, rng: Rng, stats: EarStats = {}): DictQuestion {
  const tonic = parseNote(key);
  const tonicMidi = midi(placeNear(tonic, 58, 'near')); // 53..64
  const pos: number[] = [];
  let p = [0, 2, 4][Math.floor(rng() * 3)];
  for (let i = 0; i < DICT_LEN; i++) {
    if (i > 0) {
      const cands = [-3, -2, -1, 1, 2, 3].map((d) => p + d).filter((x) => x >= -1 && x <= 8 && x !== p);
      const w = cands.map((x) => weight(stats[dictId(((x % 7) + 7) % 7 + 1)]));
      let r = rng() * w.reduce((a, b) => a + b, 0);
      let k = 0;
      for (; k < cands.length - 1; k++) {
        r -= w[k];
        if (r <= 0) break;
      }
      p = cands[k];
    }
    pos.push(p);
  }
  const degrees = pos.map((x) => (((x % 7) + 7) % 7) + 1);
  const names = degrees.map((d) => degreeNote(tonic, String(d)));
  const events: EarEvent[] = [];
  for (const t of [0, 4, 7, 11]) events.push({ midi: tonicMidi - 12 + t, start: 0, dur: 1.8, voice: 'piano' });
  pos.forEach((x, i) => events.push({ midi: tonicMidi + semisOf(x), start: 2 + i * 0.8, dur: 0.75, voice: 'horn' }));
  return { key, degrees, names, events };
}

export const GT_DEGREES: GtDegree[] = ['1', '3', '5', '7'];
export const GT_DEGREE_LABEL: Record<GtDegree, string> = { '1': 'Fundamental', '3': '3ª', '5': '5ª', '7': '7ª' };
export const gtId = (d: '3' | '7') => `g:${d}`;
export const GT_IDS = [gtId('3'), gtId('7')];

/** Ítems con su rótulo, para el resumen de aciertos. */
export const ALL_ITEMS: { id: string; group: string; label: string }[] = [
  ...(['asc', 'desc', 'harm'] as const).flatMap((m) => INTERVAL_SEMIS.map((s) => ({ id: intervalId(m, s), group: `Intervalos · ${MODE_LABEL[m]}`, label: INTERVAL_NAMES[s] }))),
  ...(['arp', 'block'] as const).flatMap((m) => Object.keys(QUALITY_DEFS).map((q) => ({ id: chordId(m, q), group: `Acordes · ${CHORD_MODE_LABEL[m]}`, label: QUALITY_DEFS[q].label }))),
  ...PATRONES.map((p) => ({ id: patronId(p.id), group: 'Patrones de línea', label: p.label })),
  ...PROG_IDS.map((k) => ({ id: progId(k), group: 'Progresiones', label: PROGS[k].label })),
  ...DICT_DEGREES.map((d) => ({ id: dictId(d), group: 'Dictado melódico', label: `Grado ${d}` })),
  { id: gtId('3'), group: 'Guide tones', label: 'Reconocer la 3ª' },
  { id: gtId('7'), group: 'Guide tones', label: 'Reconocer la 7ª' },
  ...EXTRA_ITEMS,
];

// ---------- repaso del oído ----------

export interface EarReview {
  /** Los ítems que más cuestan (3+ respuestas y menos de 70 % de aciertos), del peor al mejor. */
  weak: { id: string; group: string; label: string; rate: number; n: number }[];
  /** Días desde la última vez que se practicó el oído (null si nunca). */
  idle: number | null;
}

/** Qué repasar del oído: lo que se falla seguido y cuánto hace que no se practica. */
export function earReview(stats: EarStats, today: number): EarReview {
  const weak = ALL_ITEMS.flatMap((it) => {
    const s = stats[it.id];
    return s && s.n >= 3 && s.ok / s.n < 0.7 ? [{ ...it, rate: s.ok / s.n, n: s.n }] : [];
  }).sort((a, b) => a.rate - b.rate || b.n - a.n);
  const last = Math.max(-1, ...Object.values(stats).map((s) => s.d));
  return { weak, idle: last < 0 ? null : Math.max(0, today - last) };
}

/** ¿Hay algo del oído para mostrar en el repaso? Lo flojo, o tres días o más sin practicar (habiendo practicado antes). */
export const earDue = (r: EarReview) => r.weak.length > 0 || (r.idle !== null && r.idle >= 3);
