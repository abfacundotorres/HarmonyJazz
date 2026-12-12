/**
 * Audioperceptiva ampliada: modos, cómo resuelve un ii–V, dictado rítmico, 7ª y tensiones sobre un acorde,
 * inversiones y líneas de bajo. Núcleo puro: cada pregunta es de opción múltiple, como las de `core.ts`.
 */
import { QUALITY_DEFS, type EarEvent, type Question, type Rng } from './core';
import {
  bajoId, BAJO_IDS, BAJOS, fmtSlots, GRADOS_SEP, INV_IDS, INVERSIONES, invId, MODO_IDS, MODOS, modoId, RESOLUCIONES, RITMOS_OIDO, ritId, SEP_IDS, sepId, SIG_PREFIJOS, sigId, CALIDADES_INV,
  type ExtraKind,
} from './extraData';

export type { ExtraKind };
export { EXTRA_DEFS, EXTRA_IDS, EXTRA_ITEMS, extraItemId, extraKey } from './extraData';

const between = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Lleva la altura `pc` al registro [base, base+11]. */
const near = (pc: number, base: number) => base + (((pc - base) % 12) + 12) % 12;

const chordNotes = (rootPc: number, tones: number[], start: number, dur: number, base = 55): EarEvent[] => [
  { midi: near(rootPc, 36), start, dur, voice: 'piano' },
  ...tones.slice(1).map((t) => ({ midi: near(rootPc + t, base), start, dur, voice: 'piano' as const })),
];

// ---------- modos ----------

const modoEvents = (modo: string, root: number): EarEvent[] => {
  const s = MODOS.find((m) => m.id === modo)!.semis;
  const up = s.map((x, i) => ({ midi: root + x, start: i * 0.38, dur: 0.42, voice: 'horn' as const }));
  const down = [...s].reverse().slice(1).map((x, i) => ({ midi: root + x, start: (s.length + i) * 0.38, dur: 0.42, voice: 'horn' as const }));
  const largo = (s.length * 2 - 1) * 0.38 + 0.3;
  return [
    { midi: root - 24, start: 0, dur: largo, voice: 'piano' },
    { midi: root - 17, start: 0, dur: largo, voice: 'piano' },
    ...up,
    ...down,
  ];
};

export function modoQuestion(modo: string, rng: Rng): Question {
  const root = between(rng, 55, 62);
  return {
    id: modoId(modo),
    prompt: '¿Qué modo toca la trompeta?',
    events: modoEvents(modo, root),
    options: MODOS.map((m) => ({ id: m.id, label: m.label })),
    answer: modo,
    optionEvents: Object.fromEntries(MODO_IDS.map((k) => [k, modoEvents(k, root)])),
  };
}

// ---------- cómo resuelve un ii–V ----------

const sigEvents = (prefijo: string, res: string, tonic: number): EarEvent[] => {
  const p = SIG_PREFIJOS.find((x) => x.id === prefijo)!;
  const r = RESOLUCIONES.find((x) => x.id === res)!;
  return [
    ...chordNotes((tonic + 2) % 12, QUALITY_DEFS[p.ii.q].tones, 0, 1.6),
    ...chordNotes((tonic + 7) % 12, QUALITY_DEFS.dom7.tones, 1.7, 1.6),
    ...chordNotes((tonic + r.off) % 12, QUALITY_DEFS[r.q].tones, 3.4, 2.4),
  ];
};

/** `key` = `M:I`, `M:vi`, `m:bVI`, etc. */
export function sigQuestion(key: string, rng: Rng): Question {
  const [prefijo, res] = key.split(':');
  const tonic = between(rng, 0, 11);
  const p = SIG_PREFIJOS.find((x) => x.id === prefijo)!;
  const r = RESOLUCIONES.find((x) => x.id === res)!;
  return {
    id: sigId(key),
    prompt: `Sonó un ${p.label} y luego otro acorde: ¿a dónde va?`,
    events: sigEvents(prefijo, res, tonic),
    options: RESOLUCIONES.map((x) => ({ id: x.id, label: x.label })),
    answer: res,
    optionEvents: Object.fromEntries(RESOLUCIONES.map((x) => [x.id, sigEvents(prefijo, x.id, tonic)])),
    chords: [
      NAMES[(tonic + 2) % 12] + p.ii.suffix,
      NAMES[(tonic + 7) % 12] + '7',
      NAMES[(tonic + r.off) % 12] + r.suffix,
    ],
  };
}

// ---------- dictado rítmico ----------

const ritEvents = (slots: string, nota: number): EarEvent[] => {
  const e = 0.25; // corchea a 120
  const out: EarEvent[] = [];
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    for (let b = 0; b < 4; b++) out.push({ midi: 36, start: (vuelta * 4 + b) * 0.5, dur: 0.2, voice: 'piano' });
    [...slots].forEach((c, i) => {
      if (c === 'X') out.push({ midi: nota, start: vuelta * 2 + i * e, dur: e * 0.8, voice: 'horn' });
    });
  }
  return out;
};

export function ritmoQuestion(ritmo: string, rng: Rng): Question {
  const nota = between(rng, 62, 72);
  const slots = RITMOS_OIDO.find((r) => r.id === ritmo)!.slots;
  return {
    id: ritId(ritmo),
    prompt: '¿Qué ritmo toca la trompeta? (X ataque, · silencio; cada símbolo es una corchea)',
    events: ritEvents(slots, nota),
    options: RITMOS_OIDO.map((r) => ({ id: r.id, label: `${r.label}  ${fmtSlots(r.slots)}` })),
    answer: ritmo,
    optionEvents: Object.fromEntries(RITMOS_OIDO.map((r) => [r.id, ritEvents(r.slots, nota)])),
  };
}

// ---------- 7ª y tensiones ----------

const sepEvents = (grado: string, root: number, menor: boolean): EarEvent[] => {
  const g = GRADOS_SEP.find((x) => x.id === grado)!;
  const tri = [0, menor ? 3 : 4, 7];
  return [
    ...tri.map((t) => ({ midi: root - 12 + t, start: 0, dur: 3.2, voice: 'piano' as const })),
    { midi: root + g.semis, start: 0.9, dur: 2.2, voice: 'horn' },
  ];
};

export function sepQuestion(grado: string, rng: Rng): Question {
  const root = between(rng, 55, 60);
  const menor = rng() < 0.5;
  return {
    id: sepId(grado),
    prompt: `Sobre una tríada ${menor ? 'menor' : 'mayor'}: ¿qué grado toca la trompeta?`,
    events: sepEvents(grado, root, menor),
    options: GRADOS_SEP.map((g) => ({ id: g.id, label: g.label })),
    answer: grado,
    optionEvents: Object.fromEntries(SEP_IDS.map((k) => [k, sepEvents(k, root, menor)])),
  };
}

// ---------- inversiones ----------

const invEvents = (inv: number, root: number, q: string): EarEvent[] => {
  const base = QUALITY_DEFS[q].tones.map((t) => root + t);
  const notas = [...base.slice(inv), ...base.slice(0, inv).map((m) => m + 12)];
  const bloque = (start: number) => notas.map((m) => ({ midi: m, start, dur: 1.2, voice: 'piano' as const }));
  return [...bloque(0), ...bloque(1.5)];
};

export function invQuestion(inv: string, rng: Rng): Question {
  const root = between(rng, 48, 56);
  const q = CALIDADES_INV[between(rng, 0, CALIDADES_INV.length - 1)];
  return {
    id: invId(inv),
    prompt: `Acorde ${QUALITY_DEFS[q].label}: ¿qué nota está en el bajo?`,
    events: invEvents(Number(inv), root, q),
    options: INVERSIONES.map((x) => ({ id: x.id, label: x.label })),
    answer: inv,
    optionEvents: Object.fromEntries(INV_IDS.map((k) => [k, invEvents(Number(k), root, q)])),
  };
}

// ---------- líneas de bajo ----------

/** ii–V–I mayor: fundamental, tercera y aproximación del bajo por compás. */
const bajoEvents = (patron: string, tonic: number, signo: 1 | -1): EarEvent[] => {
  const acordes = [
    { off: 2, tercera: 3 },
    { off: 7, tercera: 4 },
    { off: 0, tercera: 4 },
    { off: 0, tercera: 4 },
  ];
  const raiz = (off: number) => near((tonic + off) % 12, 36);
  const out: EarEvent[] = [];
  acordes.forEach((a, c) => {
    const r = raiz(a.off);
    const sig = c < acordes.length - 1 ? raiz(acordes[c + 1].off) : r;
    const lineas: Record<string, number[]> = {
      raices: [r, r + 7, r, r + 7],
      arp: [r, r + a.tercera, r + 7, r + a.tercera],
      esc: [r, r + 2, r + a.tercera, r + 5],
      crom: [r, r + a.tercera, r + 7, sig + signo],
    };
    lineas[patron].forEach((m, i) => out.push({ midi: m, start: (c * 4 + i) * 0.5, dur: 0.48, voice: 'piano' }));
  });
  return out;
};

export function bajoQuestion(patron: string, rng: Rng): Question {
  const tonic = between(rng, 0, 11);
  const signo: 1 | -1 = rng() < 0.5 ? 1 : -1;
  return {
    id: bajoId(patron),
    prompt: '¿Cómo camina el bajo sobre este ii–V–I?',
    events: bajoEvents(patron, tonic, signo),
    options: BAJOS.map((b) => ({ id: b.id, label: b.label })),
    answer: patron,
    optionEvents: Object.fromEntries(BAJO_IDS.map((k) => [k, bajoEvents(k, tonic, signo)])),
    chords: [NAMES[(tonic + 2) % 12] + 'm7', NAMES[(tonic + 7) % 12] + '7', NAMES[tonic] + 'maj7'],
  };
}

// ---------- despacho ----------

export function extraQuestion(kind: ExtraKind, key: string, rng: Rng): Question {
  switch (kind) {
    case 'mod': return modoQuestion(key, rng);
    case 'sig': return sigQuestion(key, rng);
    case 'rit': return ritmoQuestion(key, rng);
    case 'sep': return sepQuestion(key, rng);
    case 'inv': return invQuestion(key, rng);
    case 'baj': return bajoQuestion(key, rng);
  }
}

