/**
 * Patrones de acompañamiento (bajo, piano, batería) como funciones puras y reproducibles.
 * No tocan el audio: devuelven golpes ("hits") con su posición en corcheas, y el motor los
 * reproduce. Así las reglas musicales se pueden verificar con tests.
 */
import { qdef, Chord } from '../theory/chords';
import { barLen, Chart, ChartChord, EIGHTHS_PER_BAR, type Meter } from '../theory/chart';
import { degreePc, mod, pc } from '../theory/notes';
import { SCALES } from '../theory/scales';
import { buildVoicing } from '../theory/voicings';

export type Style =
  | 'swing' | 'two' | 'slow' | 'bebop' | 'shuffle' | 'funk'
  | 'ballad' | 'balladRide' | 'balladBrush'
  | 'bossa' | 'samba' | 'latin'
  | 'basie' | 'charleston' | 'swingBrush' | 'stoptime' | 'balladRoll' | 'balladWalk' | 'bebopBombs';

/** Las baladas (la base y sus variantes) comparten el bajo en 2 y el piano sostenido. */
export const isBallad = (s: Style) => s === 'ballad' || s === 'balladRide' || s === 'balladBrush' || s === 'balladRoll' || s === 'balladWalk';
/** Estilos que usan el kit de escobillas aunque el usuario tenga otro elegido. */
export const usaEscobillas = (s: Style) => s === 'balladBrush' || s === 'balladRoll' || s === 'swingBrush';
const isBebop = (s: Style) => s === 'bebop' || s === 'bebopBombs';
/** Estilos con corcheas rectas (sin swing). */
export const isStraight = (s: Style) => s === 'bossa' || s === 'latin' || s === 'samba' || s === 'funk';

// ---------- azar con semilla ----------

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r: Rng, a: number, b: number) => a + r() * (b - a);
function weighted<T>(r: Rng, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [it, w] of items) {
    x -= w;
    if (x <= 0) return it;
  }
  return items[items.length - 1][0];
}

/** En 3/4 y 6/8 hay swing (vals y 6/8) y balada; los demás estilos de 4/4 se tocan como swing. */
export const meterStyle = (style: Style, meter?: Meter): Style => (!meter ? style : isBallad(style) ? 'ballad' : 'swing');

// ---------- swing ----------

/**
 * Relación de la corchea larga (0,5 = recto, 0,67 = tresillo). El swing real se aplana al subir el tempo:
 * a ritmo lento se acerca al tresillo y a ritmo rápido casi a corcheas iguales. `amount` es el ajuste del usuario.
 */
export function effectiveSwing(tempo: number, amount: number, style: Style): number {
  if (isStraight(style)) return 0.5;
  if (style === 'shuffle') return 0.67; // tresillo fijo: es lo que define al shuffle
  const pts: [number, number][] = [[80, 1.15], [100, 1.1], [160, 0.9], [200, 0.65], [260, 0.35], [320, 0.25]];
  let f = pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, f0] = pts[i];
    const [t1, f1] = pts[i + 1];
    if (tempo <= pts[0][0]) {
      f = pts[0][1];
      break;
    }
    if (tempo <= t1) {
      f = f0 + ((f1 - f0) * (tempo - t0)) / (t1 - t0);
      break;
    }
  }
  const v = Math.max(0.5, Math.min(0.72, 0.5 + (amount - 0.5) * f));
  return style === 'slow' ? Math.max(0.64, v) : v;
}

// ---------- feel (cómo se sientan los instrumentos respecto del pulso) ----------

export interface Feel {
  /** Multiplica la dispersión al azar de cada golpe: a tempos rápidos un desfasaje de 20 ms ya es una corchea floja. */
  k: number;
  /** Corrimiento fijo en segundos (positivo = atrás del pulso) de cada instrumento. */
  drums: number;
  bass: number;
  piano: number;
}

/**
 * La sensación de pulso: en las baladas todo se toca un poco atrás; en el bebop veloz el bajo empuja adelante y el ride
 * está encima; el stop-time y los estilos rectos van más justos. La dispersión se achica al subir el tempo.
 */
export function feelOf(style: Style, tempo: number): Feel {
  const k = Math.max(0.4, Math.min(1.3, 110 / Math.max(40, tempo)));
  if (style === 'stoptime') return { k: 0.35, drums: 0, bass: 0, piano: 0 };
  if (isBallad(style)) return { k: Math.min(k, 1.1), drums: 0.004, bass: 0.008, piano: 0.018 };
  if (isBebop(style) || tempo >= 200) return { k, drums: -0.003, bass: -0.008, piano: 0.008 };
  if (isStraight(style)) return { k: k * 0.7, drums: 0, bass: 0.002, piano: 0.008 };
  if (style === 'slow' || style === 'shuffle') return { k, drums: 0.004, bass: 0.006, piano: 0.016 };
  return { k, drums: 0, bass: -0.002, piano: 0.012 };
}

// ---------- bajo ----------

export const BASS_LOW = 33; // A1
export const BASS_HIGH = 55; // G3 (la muestra más aguda del contrabajo)
/** Centro cómodo del registro: la línea se mantiene cerca para no "derivar" hacia un borde. */
const BASS_CENTER = 43;

export interface BassHit {
  /** Posición en corcheas desde el inicio del chorus. */
  e: number;
  /** Duración en corcheas. */
  dur: number;
  midi: number;
  vel: number;
}

/** Clases de altura de las notas del acorde y de su escala (exportado para los tests). */
export function chordPcs(c: Chord) {
  const d = qdef(c);
  const r = pc(c.root);
  return {
    root: r,
    tones: d.tones.map((t) => mod(r + degreePc(t), 12)),
    scale: SCALES[d.scale].degrees.map((t) => mod(r + degreePc(t), 12)),
  };
}

/** Todas las alturas dentro del registro del bajo que tienen alguna de estas clases de altura. */
/** Cuántas octavas hay que bajar una melodía (notas MIDI) para que entre en el registro del contrabajo; si no cabe entera, se prioriza la nota más grave. */
export function octavasParaBajo(ms: number[]): number {
  if (!ms.length) return 0;
  const alto = Math.max(...ms);
  const bajo = Math.min(...ms);
  let k = Math.ceil((alto - BASS_HIGH) / 12);
  if (bajo - 12 * k < BASS_LOW) k = Math.floor((bajo - BASS_LOW) / 12);
  return k;
}

function inRange(pcs: number[], lo = BASS_LOW, hi = BASS_HIGH): number[] {
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.includes(mod(m, 12))) out.push(m);
  return out;
}

function nearest(list: number[], target: number): number {
  return list.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
}

/**
 * Octava de la fundamental: la más cercana a la nota anterior, pero mirando también hacia dónde hay que ir
 * (la fundamental siguiente); así no se queda en el borde del registro con un salto forzado.
 */
function pickNext(pcv: number, from: number): number {
  let best = 0;
  let bestCost = Infinity;
  for (const m of inRange([pcv])) {
    const cost = Math.abs(m - from) + 0.45 * Math.abs(m - BASS_CENTER);
    if (cost < bestCost) {
      bestCost = cost;
      best = m;
    }
  }
  return best;
}

function pickRoot(rootPc: number, nextRootPc: number, prev: number): number {
  let best = 0;
  let bestCost = Infinity;
  for (const m of inRange([rootPc])) {
    const cost = Math.abs(m - prev) + 0.9 * Math.abs(pickNext(nextRootPc, m) - m) + 0.45 * Math.abs(m - BASS_CENTER);
    if (cost < bestCost) {
      bestCost = cost;
      best = m;
    }
  }
  return best;
}

/**
 * Un compás de walking bass sobre un acorde de un compás:
 *  1: fundamental · 2: nota de paso o del acorde · 3: nota del acorde · 4: aproximación a la fundamental siguiente.
 * Reglas: movimiento mayormente por grado conjunto, sin repetir notas, sin saltos grandes y con la
 * aproximación a medio tono (o un tono) de la fundamental que sigue.
 */
export function walkBar(chord: Chord, next: Chord, prev: number, r: Rng): [number, number, number, number] {
  const c = chordPcs(chord);
  const n = chordPcs(next);
  const b1 = pickRoot(c.root, n.root, prev);
  const nextRoot = pickNext(n.root, b1);

  // 4.º tiempo: aproximación cromática (la más usada) o a un tono
  const cand4: [number, number][] = [];
  for (const [d, w] of [[-1, 6], [1, 6], [-2, 1.2], [2, 1.2]] as const) {
    const m = nextRoot + d;
    if (m >= BASS_LOW && m <= BASS_HIGH && m !== b1) cand4.push([m, w]);
  }
  const b4 = cand4.length ? weighted(r, cand4) : nextRoot;

  // 3.er tiempo: nota del acorde (3ª, 5ª o 7ª) a una distancia razonable de la aproximación
  const toneMidis = inRange(c.tones).filter((m) => m !== b1 && m !== b4);
  const mid = (b1 + b4) / 2;
  const c3 = toneMidis
    .filter((m) => Math.abs(m - b4) >= 1 && Math.abs(m - b4) <= 7)
    .map((m): [number, number] => [m, Math.abs(m - mid) + Math.abs(m - b1) * 0.15])
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3)
    .map(([m], i): [number, number] => [m, [5, 2.5, 1][i]]);
  const near4 = toneMidis.length ? nearest(toneMidis, b4) : b1 + 4;
  const b3 = c3.length ? weighted(r, c3) : near4;

  // 2.º tiempo: nota de la escala o del acorde, cerca de la primera y de la tercera
  const scaleMidis = inRange(c.scale).filter((m) => m !== b1 && m !== b3 && m !== b4);
  const c2 = scaleMidis
    .filter((m) => Math.abs(m - b1) <= 4 && Math.abs(m - b3) <= 5)
    .map((m): [number, number] => {
      const step = Math.abs(m - b1) <= 2 ? 3 : 1; // se prefiere el grado conjunto
      const towards = Math.sign(m - b1) === Math.sign(b3 - b1) ? 1.5 : 1; // y avanzar hacia la nota siguiente
      return [m, step * towards];
    });
  const fallback2 = inRange(c.tones.concat(c.scale)).filter((m) => m !== b1 && m !== b3 && m !== b4);
  const b2 = c2.length ? weighted(r, c2) : nearest(fallback2.length ? fallback2 : [b1 + 2], (b1 + b3) / 2);
  return [b1, b2, b3, b4];
}

const QUALITY_MINOR3 = (c: Chord) => qdef(c).family === 'minor' || qdef(c).family === 'halfdim' || qdef(c).family === 'dim';

export function bassLine(chart: Chart, style: Style, r: Rng, prev: number): { hits: BassHit[]; last: number } {
  if (chart.meter) return bassLineMeter(chart, meterStyle(style, chart.meter), r, prev);
  const hits: BassHit[] = [];
  const chords = chart.chords;
  let last = prev;
  chords.forEach((cc, i) => {
    const nextCc = chords[(i + 1) % chords.length];
    const beats = cc.dur / 2;
    const c = chordPcs(cc.chord);
    const n = chordPcs(nextCc.chord);
    const place = (pcv: number, near: number) => nearest(inRange([pcv]), near);

    if (style === 'bossa') {
      const root = place(c.root, last);
      const fifth = place(mod(c.root + 7, 12), root + 5);
      const spec: [number, number, number][] =
        beats >= 4 ? [[0, 3, root], [3, 1, fifth], [4, 4, fifth]] : beats >= 2 ? [[0, 3, root], [3, 1, fifth]] : [[0, 2, root]];
      for (const [e, d, m] of spec) hits.push({ e: cc.start + e, dur: d * 0.9, midi: m, vel: 0.85 });
      last = root;
      return;
    }
    if (style === 'latin') {
      // tumbao: fundamental en 1, quinta en el "y" de 2 y la fundamental (o su octava) anticipando el 4
      const root = place(c.root, last);
      const fifth = place(mod(c.root + 7, 12), root + 5);
      const upper = place(c.root, root + 7);
      const spec: [number, number, number, number][] =
        beats >= 4 ? [[0, 2.6, root, 0.92], [3, 1.6, fifth, 0.8], [6, 1.6, upper !== root ? upper : root, 0.82]] : beats >= 2 ? [[0, 2.6, root, 0.92], [3, 0.9, fifth, 0.8]] : [[0, 1.8, root, 0.9]];
      for (const [e, d, m, v] of spec) hits.push({ e: cc.start + e, dur: d, midi: m, vel: v });
      last = beats >= 4 ? upper : root;
      return;
    }
    if (style === 'funk') {
      // groove sincopado sobre la fundamental: 1, "y" de 2 (octava), 3 corto y la quinta que anticipa el 4
      const root = place(c.root, last);
      const upper = place(c.root, root + 12 > BASS_HIGH ? root : root + 12);
      const fifth = place(mod(c.root + 7, 12), root + 4);
      const spec: [number, number, number, number][] =
        beats >= 4 ? [[0, 1.5, root, 0.95], [3, 0.8, upper, 0.75], [4, 1.2, root, 0.85], [6, 0.8, fifth, 0.8], [7, 0.8, root, 0.7]] : beats >= 2 ? [[0, 1.5, root, 0.95], [3, 0.8, upper, 0.75]] : [[0, 1.5, root, 0.9]];
      for (const [e, d, m, v] of spec) hits.push({ e: cc.start + e, dur: d, midi: m, vel: v });
      last = root;
      return;
    }
    if (style === 'samba') {
      // el surdo en el bajo: fundamental larga en 1, quinta en el 2 y la fundamental anticipando el 3
      const root = place(c.root, last);
      const fifth = place(mod(c.root + 7, 12), root + 5);
      const spec: [number, number, number, number][] =
        beats >= 4 ? [[0, 3, root, 0.92], [3, 1, fifth, 0.78], [4, 2.6, root, 0.88], [7, 1, fifth, 0.75]] : beats >= 2 ? [[0, 3, root, 0.92], [3, 1, fifth, 0.78]] : [[0, 2, root, 0.9]];
      for (const [e, d, m, v] of spec) hits.push({ e: cc.start + e, dur: d, midi: m, vel: v });
      last = root;
      return;
    }
    if (style === 'shuffle' && beats >= 4) {
      // clásico de blues: fundamental, 3.ª, 5.ª, 6.ª, 5.ª, 3.ª con el tresillo del shuffle (una nota por negra, se camina entre acordes)
      const root = place(c.root, last);
      const third = place(mod(c.root + (QUALITY_MINOR3(cc.chord) ? 3 : 4), 12), root + 3);
      const fifth = place(mod(c.root + 7, 12), root + 6);
      const sixth = place(mod(c.root + 9, 12), root + 8);
      const seq = [root, third, fifth, i % 2 ? sixth : third];
      seq.forEach((m, k) => hits.push({ e: cc.start + k * 2, dur: 1.85, midi: m, vel: k % 2 === 0 ? between(r, 0.88, 0.98) : between(r, 0.7, 0.82) }));
      last = seq[3];
      return;
    }
    if (style === 'stoptime') {
      // stop-time: sólo el golpe del 1 de cada acorde; el resto es silencio para que se oiga la línea solista
      const root = place(c.root, last);
      hits.push({ e: cc.start, dur: 1.2, midi: root, vel: 0.95 });
      last = root;
      return;
    }
    if (style === 'two' || style === 'charleston' || (isBallad(style) && style !== 'balladWalk')) {
      const root = place(c.root, last);
      const fifth = place(mod(c.root + 7, 12), root + 4);
      if (beats >= 4) {
        hits.push({ e: cc.start, dur: 3.6, midi: root, vel: 0.9 }, { e: cc.start + 4, dur: 3.6, midi: fifth, vel: 0.75 });
        last = fifth;
      } else {
        hits.push({ e: cc.start, dur: Math.max(1.5, cc.dur * 0.9), midi: root, vel: 0.9 });
        last = root;
      }
      return;
    }
    // swing en 4
    if (beats >= 4) {
      const [b1, b2, b3, b4] = walkBar(cc.chord, nextCc.chord, last, r);
      const notes = [b1, b2, b3, b4];
      notes.forEach((m, k) => hits.push({ e: cc.start + k * 2, dur: 1.85, midi: m, vel: k % 2 === 0 ? between(r, 0.88, 0.98) : between(r, 0.7, 0.82) }));
      last = b4;
    } else if (beats >= 2) {
      const root = pickRoot(c.root, n.root, last);
      const nextRoot = pickNext(n.root, root);
      const cands = [nextRoot - 1, nextRoot + 1].filter((m) => m >= BASS_LOW && m <= BASS_HIGH && m !== root);
      const ap = cands.length ? weighted(r, cands.map((m): [number, number] => [m, 1])) : nextRoot;
      hits.push({ e: cc.start, dur: 1.85, midi: root, vel: between(r, 0.88, 0.98) }, { e: cc.start + 2, dur: 1.85, midi: ap, vel: between(r, 0.7, 0.82) });
      last = ap;
    } else {
      const root = nearest(inRange([c.root]), last);
      hits.push({ e: cc.start, dur: 1.85, midi: root, vel: 0.9 });
      last = root;
    }
  });
  return { hits, last };
}

// ---------- piano ----------

export interface CompHit {
  e: number;
  dur: number;
  midis: number[];
  vel: number;
}

/** Células rítmicas de un compás [posición en corcheas, duración en corcheas]. -1 = anticipación del compás anterior. */
const CELLS_BAR: Record<string, [number, number][]> = {
  charleston: [[0, 3], [3, 1]],
  andOfTwo: [[3, 1]],
  twoStabs: [[2, 1], [5, 1]],
  syncopated: [[1, 1], [4, 2], [7, 1]],
  reverseCharleston: [[1, 1], [4, 3]],
  antic: [[-1, 2], [4, 1]],
  offbeats: [[3, 1], [6, 1]],
  sparse: [[4, 1]],
};
const CELL_WEIGHTS: [string, number][] = [
  ['charleston', 3], ['andOfTwo', 2], ['twoStabs', 2], ['syncopated', 1.5], ['reverseCharleston', 1.5], ['antic', 1.5], ['offbeats', 1.5], ['sparse', 1],
];

export interface CompState {
  voicing: number[] | null;
  lastCell: string | null;
  repeats: number;
}
export const newCompState = (): CompState => ({ voicing: null, lastCell: null, repeats: 0 });

export function compLine(chart: Chart, style: Style, r: Rng, chorus: number, st: CompState): CompHit[] {
  if (chart.meter) return compLineMeter(chart, meterStyle(style, chart.meter), r, chorus, st);
  const hits: CompHit[] = [];
  const intensity = 0.85 + 0.15 * Math.min(chorus, 3) / 3;
  chart.chords.forEach((cc: ChartChord, idx: number) => {
    const v = buildVoicing(cc.chord, st.voicing, 52, 64);
    st.voicing = v;
    const push = (e: number, dur: number, vel: number) => hits.push({ e: Math.max(0, cc.start + e), dur, midis: v, vel: Math.min(1, vel * intensity) });

    if (style === 'stoptime') {
      push(0, 1.2, between(r, 0.6, 0.72));
      return;
    }
    if (style === 'basie') {
      // guitarra de Freddie Green: un acorde seco y corto en cada negra, siempre parejo
      const n = Math.min(4, Math.max(1, Math.floor(cc.dur / 2)));
      for (let k = 0; k < n; k++) push(k * 2, 1.1, between(r, 0.3, 0.4) + (k % 2 ? 0.04 : 0));
      return;
    }
    if (style === 'balladRoll') {
      // el piano vuelve a tocar el acorde con suavidad: 1, 3 y a veces el «y» del 4
      push(0, Math.min(cc.dur, 4) * 0.95, between(r, 0.3, 0.4));
      if (cc.dur >= 8) {
        push(4, 3, between(r, 0.2, 0.28));
        if (r() < 0.5) push(7, 1, between(r, 0.16, 0.22));
      } else if (cc.dur >= 6) push(4, cc.dur - 4, between(r, 0.2, 0.28));
      return;
    }
    if (isBallad(style)) {
      push(0, cc.dur * 0.97, between(r, 0.3, 0.4));
      if (cc.dur >= 8 && r() < (style === 'balladRide' || style === 'balladWalk' ? 0.6 : 0.4)) push(style === 'balladRide' || style === 'balladWalk' ? 3 : 5, 3, between(r, 0.22, 0.3));
      return;
    }
    if (style === 'funk') {
      // stabs cortos y secos sobre las corcheas rectas
      if (cc.dur >= 8) {
        const cell = weighted(r, [
          [[[1, 1], [3, 1], [4, 1], [7, 1]], 3],
          [[[0, 1], [3, 1], [6, 1]], 2],
          [[[1, 1], [2, 1], [5, 1], [7, 1]], 2],
        ] as [[number, number][], number][]);
        cell.forEach(([e, d]) => push(e, d * 0.5, between(r, 0.42, 0.58)));
      } else push(0, 1, between(r, 0.42, 0.52));
      return;
    }
    if (style === 'samba') {
      if (cc.dur >= 8) {
        const cell = weighted(r, [[[[0, 1], [3, 1], [4, 1], [7, 1]], 3], [[[1, 1], [3, 1], [5, 1], [7, 1]], 2]] as [[number, number][], number][]);
        cell.forEach(([e, d]) => push(e, d * 0.7, between(r, 0.38, 0.5)));
      } else push(0, 1, between(r, 0.4, 0.5));
      return;
    }
    if (style === 'shuffle') {
      // golpes en el «y» de cada tiempo (las corcheas largas del tresillo), como el piano de un shuffle
      if (cc.dur >= 8) [1, 3, 5, 7].forEach((e) => { if (r() < 0.85) push(e, 1, between(r, 0.34, 0.5) + (e === 3 || e === 7 ? 0.06 : 0)); });
      else push(1, 1, between(r, 0.38, 0.48));
      return;
    }
    if (style === 'latin') {
      // montuno: acordes cortos y sincopados sobre las corcheas rectas
      if (cc.dur >= 8) {
        const cell = weighted(r, [
          [[[1, 1], [3, 1], [6, 1]], 3],
          [[[0, 1], [3, 1], [5, 1], [7, 1]], 2],
          [[[1, 1], [4, 1], [6, 1], [7, 1]], 2],
        ] as [[number, number][], number][]);
        cell.forEach(([e, d]) => push(e, d * 0.8, between(r, 0.4, 0.55)));
      } else if (cc.dur >= 4) push(1, 1, between(r, 0.4, 0.52));
      else push(0, 1, between(r, 0.4, 0.5));
      return;
    }
    if (style === 'bossa') {
      if (cc.dur >= 8) {
        const cell = weighted(r, [[[[0, 2], [3, 3], [6, 2]], 1], [[[1, 2], [4, 1], [6, 2]], 1], [[[0, 2], [3, 2], [7, 1]], 1]] as [[number, number][], number][]);
        cell.forEach(([e, d]) => push(e, d * 0.9, between(r, 0.38, 0.52)));
      } else push(0, 2, between(r, 0.38, 0.5));
      return;
    }
    // swing (y sus variantes: lento = pocos golpes largos; bebop = poco y corto, deja aire)
    const pesos: [string, number][] = style === 'slow'
      ? [['charleston', 3], ['andOfTwo', 2], ['sparse', 3], ['reverseCharleston', 1]]
      : style === 'charleston'
        ? [['charleston', 1]]
      : isBebop(style)
        ? [['andOfTwo', 3], ['sparse', 3], ['antic', 1.5], ['twoStabs', 1]]
        : CELL_WEIGHTS;
    const aire = isBebop(style) ? 0.35 : style === 'slow' ? 0.18 : 0.12;
    if (cc.dur >= 8) {
      // no repetir la misma célula más de dos veces seguidas; dejar aire de vez en cuando
      const rest = r() < aire && st.lastCell !== 'rest';
      let name = rest ? 'rest' : weighted(r, pesos);
      if (name === st.lastCell && st.repeats >= 2 && pesos.length > 1) name = weighted(r, pesos.filter(([n]) => n !== st.lastCell));
      st.repeats = name === st.lastCell ? st.repeats + 1 : 1;
      st.lastCell = name;
      if (name === 'rest') return;
      CELLS_BAR[name].forEach(([e, d]) => {
        if (e < 0 && idx === 0 && chorus === 0) return; // sin compás anterior en el primer chorus
        const accent = e < 0 || e === 3 ? 0.07 : 0;
        push(e, d * (style === 'slow' ? 0.8 : isBebop(style) ? 0.4 : 0.55), between(r, 0.4, 0.58) + accent);
      });
    } else if (cc.dur >= 4) {
      const cell = weighted(r, [[[[0, 2]], 3], [[[1, 1]], 1.5], [[[0, 1], [3, 1]], 1]] as [[number, number][], number][]);
      cell.forEach(([e, d]) => push(e, d * 0.6, between(r, 0.4, 0.55)));
    } else {
      push(0, 1, between(r, 0.4, 0.5));
    }
  });
  return hits;
}

// ---------- batería ----------

export type DrumVoice = 'ride' | 'chick' | 'hatc' | 'kick' | 'ghost' | 'snare' | 'stick';
export interface DrumHit {
  voice: DrumVoice;
  e: number;
  vel: number;
}

/** Probabilidad de un "fill" en este compás: casi seguro al final del chorus, probable al final de cada frase de 8, ocasional cada 4. */
export function fillProbability(bar: number, bars: number): number {
  if (bar === bars - 1) return 0.95;
  if (bars >= 8 && (bar + 1) % 8 === 0) return 0.7;
  if (bars >= 8 && (bar + 1) % 4 === 0) return 0.25;
  return 0;
}

export function drumLine(chart: Chart, style: Style, r: Rng, chorus: number): DrumHit[] {
  if (chart.meter) return drumLineMeter(chart, meterStyle(style, chart.meter), r, chorus);
  const hits: DrumHit[] = [];
  const intensity = 0.88 + 0.12 * Math.min(chorus, 3) / 3;
  const add = (voice: DrumVoice, e: number, vel: number) => hits.push({ voice, e, vel: Math.max(0.04, Math.min(1, vel * intensity)) });

  for (let b = 0; b < chart.bars; b++) {
    const e0 = b * EIGHTHS_PER_BAR;
    const fillP = fillProbability(b, chart.bars);

    if (style === 'stoptime') {
      add('kick', e0, between(r, 0.5, 0.6));
      add('ride', e0, between(r, 0.6, 0.7));
      add('snare', e0, between(r, 0.3, 0.4));
      continue;
    }
    if (style === 'swingBrush') {
      // swing con escobillas: barrido continuo con acento en 2 y 4, pedal y bombo muy suave
      for (let e = 0; e < 8; e++) add('ride', e0 + e, e === 2 || e === 6 ? between(r, 0.46, 0.56) : e % 2 === 0 ? between(r, 0.34, 0.42) : between(r, 0.22, 0.3));
      add('chick', e0 + 2, between(r, 0.4, 0.5));
      add('chick', e0 + 6, between(r, 0.4, 0.5));
      add('kick', e0, between(r, 0.1, 0.18));
      if (r() < 0.25) add('ghost', e0 + weighted(r, [[3, 1], [5, 1], [7, 1]]), between(r, 0.16, 0.26));
      if (fillP > 0 && r() < fillP * 0.7) add('snare', e0 + 7, between(r, 0.34, 0.44));
      continue;
    }
    if (style === 'bossa') {
      const clave = b % 2 === 0 ? [0, 3, 6] : [2, 4];
      for (let e = 0; e < 8; e++) add('hatc', e0 + e, e % 2 ? between(r, 0.26, 0.34) : between(r, 0.4, 0.5));
      for (const e of clave) add('stick', e0 + e, between(r, 0.42, 0.55));
      for (const [e, v] of [[0, 0.5], [3, 0.3], [4, 0.45], [7, 0.3]] as const) add('kick', e0 + e, v + between(r, -0.04, 0.04));
      if (fillP > 0 && r() < fillP) add('ghost', e0 + 6, 0.3);
      continue;
    }

    if (style === 'latin') {
      // clave 3-2 / 2-3 en el palito; ride en corcheas rectas con acento en la clave; pedal en 2 y 4; bombo suave en 1 y 3
      const clave = b % 2 === 0 ? [0, 3, 6] : [2, 4];
      for (let e = 0; e < 8; e++) add('ride', e0 + e, clave.includes(e) ? between(r, 0.46, 0.56) : between(r, 0.24, 0.32));
      for (const e of clave) add('stick', e0 + e, between(r, 0.44, 0.56));
      add('chick', e0 + 2, between(r, 0.4, 0.5));
      add('chick', e0 + 6, between(r, 0.4, 0.5));
      add('kick', e0, between(r, 0.3, 0.4));
      add('kick', e0 + 4, between(r, 0.2, 0.3));
      if (fillP > 0 && r() < fillP) {
        add('ghost', e0 + 5, between(r, 0.3, 0.4));
        add('snare', e0 + 7, between(r, 0.5, 0.6));
      }
      continue;
    }

    if (style === 'funk') {
      // hi-hat en corcheas rectas, caja en 2 y 4 y bombo sincopado
      for (let e = 0; e < 8; e++) add('hatc', e0 + e, e % 2 ? between(r, 0.28, 0.38) : between(r, 0.46, 0.58));
      add('snare', e0 + 2, between(r, 0.52, 0.64));
      add('snare', e0 + 6, between(r, 0.55, 0.68));
      for (const [e, v] of [[0, 0.6], [3, 0.4], [4, 0.3], [5, 0.5]] as const) add('kick', e0 + e, v + between(r, -0.05, 0.05));
      if (r() < 0.3) add('ghost', e0 + weighted(r, [[1, 1], [5, 1], [7, 1]]), between(r, 0.18, 0.28));
      if (fillP > 0 && r() < fillP) {
        add('snare', e0 + 5, between(r, 0.4, 0.5));
        add('snare', e0 + 7, between(r, 0.58, 0.7));
      }
      continue;
    }
    if (style === 'samba') {
      // hi-hat de corcheas, bombo (surdo) en cada tiempo con el 2 más suave y palito (tamborim) sincopado
      for (let e = 0; e < 8; e++) add('hatc', e0 + e, e % 2 ? between(r, 0.26, 0.34) : between(r, 0.4, 0.5));
      for (const k of [0, 2, 4, 6]) add('kick', e0 + k, k === 0 || k === 4 ? between(r, 0.46, 0.56) : between(r, 0.28, 0.36));
      for (const e of [0, 3, 4, 6]) add('stick', e0 + e, between(r, 0.4, 0.52));
      if (fillP > 0 && r() < fillP) {
        add('ghost', e0 + 6, between(r, 0.3, 0.4));
        add('snare', e0 + 7, between(r, 0.5, 0.62));
      }
      continue;
    }
    if (style === 'shuffle') {
      // ride en el patrón del tresillo, pedal en 2 y 4, caja suave de contratiempo y bombo en 1 y 3
      for (const k of [0, 2, 4, 6]) add('ride', e0 + k, k === 2 || k === 6 ? between(r, 0.62, 0.74) : between(r, 0.5, 0.6));
      for (const e of [1, 3, 5, 7]) add('ride', e0 + e, between(r, 0.34, 0.44));
      add('snare', e0 + 2, between(r, 0.34, 0.44));
      add('snare', e0 + 6, between(r, 0.36, 0.48));
      add('kick', e0, between(r, 0.3, 0.4));
      add('kick', e0 + 4, between(r, 0.26, 0.36));
      if (fillP > 0 && r() < fillP) {
        add('snare', e0 + 5, between(r, 0.4, 0.5));
        add('snare', e0 + 7, between(r, 0.56, 0.68));
      }
      continue;
    }
    if (style === 'balladRide' || style === 'balladWalk') {
      // ballad con pulso: ride de negras y "y" de 2 y 4 muy suaves (swing tranquilo), pedal en 2 y 4
      for (const k of [0, 2, 4, 6]) add('ride', e0 + k, k === 2 || k === 6 ? between(r, 0.34, 0.42) : between(r, 0.28, 0.36));
      for (const e of [3, 7]) add('ride', e0 + e, between(r, 0.2, 0.28));
      add('chick', e0 + 2, between(r, 0.32, 0.4));
      add('chick', e0 + 6, between(r, 0.32, 0.4));
      add('kick', e0, between(r, 0.1, 0.18));
      if (r() < 0.25) add('ghost', e0 + weighted(r, [[3, 1], [5, 1], [7, 1]]), between(r, 0.12, 0.2));
      continue;
    }
    if (style === 'balladBrush' || style === 'balladRoll') {
      // escobillas: barrido continuo (golpes suaves en cada corchea que el kit «escobillas» convierte en barrido) y pedal en 2 y 4
      for (let e = 0; e < 8; e++) add('ride', e0 + e, e % 2 === 0 ? (e === 2 || e === 6 ? between(r, 0.3, 0.38) : between(r, 0.24, 0.3)) : between(r, 0.14, 0.2));
      add('chick', e0 + 2, between(r, 0.26, 0.34));
      add('chick', e0 + 6, between(r, 0.26, 0.34));
      add('kick', e0, between(r, 0.06, 0.12));
      if (fillP > 0 && r() < fillP * 0.6) add('snare', e0 + 6, between(r, 0.22, 0.3));
      continue;
    }
    if (style === 'ballad') {
      // sin escobillas en la biblioteca: ride muy suave, pedal en 2 y 4, golpes fantasma de caja
      for (const k of [0, 2, 4, 6]) add('ride', e0 + k, between(r, 0.28, 0.36));
      add('ride', e0 + 3, between(r, 0.16, 0.22));
      add('ride', e0 + 7, between(r, 0.16, 0.22));
      add('chick', e0 + 2, between(r, 0.3, 0.38));
      add('chick', e0 + 6, between(r, 0.3, 0.38));
      for (const k of [0, 2, 4, 6]) add('kick', e0 + k, between(r, 0.08, 0.14));
      if (r() < 0.3) add('ghost', e0 + weighted(r, [[3, 1], [5, 1], [7, 1]]), between(r, 0.12, 0.2));
      continue;
    }

    // swing y swing en 2: ride "spang-a-lang", pedal en 2 y 4, bombo apenas audible y caja que comenta
    const light = style === 'two' || style === 'charleston' ? 0.85 : style === 'basie' ? 0.78 : isBebop(style) ? 1.08 : 1;
    for (const k of [0, 2, 4, 6]) add('ride', e0 + k, (k === 2 || k === 6 ? between(r, 0.66, 0.78) : between(r, 0.5, 0.62)) * light);
    // nota de salto (el "y" de 2 y 4), la que da el swing
    for (const e of [3, 7]) if (r() < 0.96) add('ride', e0 + e, between(r, 0.4, 0.52) * light);
    add('chick', e0 + 2, between(r, 0.5, 0.62));
    add('chick', e0 + 6, between(r, 0.5, 0.62));
    for (const k of [0, 2, 4, 6]) add('kick', e0 + k, between(r, 0.14, 0.24));

    // swing lento: la caja marca el 2 y el 4 muy suave (backbeat de blues)
    if (style === 'slow') {
      add('ghost', e0 + 2, between(r, 0.2, 0.3));
      add('ghost', e0 + 6, between(r, 0.2, 0.3));
    }
    // la caja comenta: golpes fantasma y algún acento anticipando el cambio de acorde (en bebop, más «bombas»)
    const comment = weighted(r, isBebop(style)
      ? ([['none', 2], ['ghost', 2], ['accent', 3.5], ['two', 1]] as [string, number][])
      : ([['none', 3], ['ghost', 3], ['accent', 1.5], ['two', 1]] as [string, number][]));
    if (comment === 'ghost') add('ghost', e0 + weighted(r, [[1, 1], [3, 1], [5, 1], [7, 1]]), between(r, 0.2, 0.34));
    if (comment === 'accent') {
      add('snare', e0 + weighted(r, [[3, 2], [5, 1], [7, 2]]), between(r, 0.38, 0.5));
      add('kick', e0 + 4, between(r, 0.3, 0.4));
    }
    if (comment === 'two') {
      add('ghost', e0 + 5, between(r, 0.2, 0.3));
      add('ghost', e0 + 7, between(r, 0.2, 0.3));
    }
    // bebop con bombas: golpes de bombo y caja que empujan al cambio de acorde
    if (style === 'bebopBombs' && r() < 0.55) {
      const e = weighted(r, [[3, 2], [5, 1], [7, 2]]);
      add('kick', e0 + e, between(r, 0.5, 0.66));
      if (r() < 0.5) add('snare', e0 + e, between(r, 0.4, 0.52));
    }
    // fill al final de la frase
    if (fillP > 0 && r() < fillP) {
      add('ghost', e0 + 4, between(r, 0.3, 0.4));
      add('snare', e0 + 5, between(r, 0.42, 0.52));
      add('ghost', e0 + 6, between(r, 0.3, 0.4));
      add('snare', e0 + 7, between(r, 0.55, 0.68));
      add('kick', e0 + 6, between(r, 0.4, 0.5));
    }
  }
  return hits;
}

// ---------- 3/4 y 6/8 ----------
// Cada compás tiene 6 corcheas. En 3/4 el pulso es la negra (3 pulsos); en 6/8 es la negra con puntillo (2 pulsos de 3 corcheas).

/** Bajo: en 3/4 camina de a tres (fundamental, nota del acorde, aproximación); en 6/8 alterna fundamental y quinta. */
function bassLineMeter(chart: Chart, style: Style, r: Rng, prev: number): { hits: BassHit[]; last: number } {
  const hits: BassHit[] = [];
  const chords = chart.chords;
  const bl = barLen(chart);
  const waltz = chart.meter === '3/4';
  let last = prev;
  chords.forEach((cc, i) => {
    const nextCc = chords[(i + 1) % chords.length];
    const c = chordPcs(cc.chord);
    const n = chordPcs(nextCc.chord);
    const full = cc.dur >= bl;
    if (style === 'ballad') {
      const root = nearest(inRange([c.root]), last);
      hits.push({ e: cc.start, dur: cc.dur * 0.95, midi: root, vel: 0.85 });
      last = root;
      return;
    }
    if (waltz) {
      if (full) {
        const [b1, , b3, b4] = walkBar(cc.chord, nextCc.chord, last, r);
        [b1, b3, b4].forEach((m, k) => hits.push({ e: cc.start + k * 2, dur: 1.85, midi: m, vel: k === 0 ? between(r, 0.88, 0.98) : between(r, 0.7, 0.82) }));
        last = b4;
      } else if (cc.dur >= 4) {
        const root = pickRoot(c.root, n.root, last);
        const nextRoot = pickNext(n.root, root);
        const cands = [nextRoot - 1, nextRoot + 1].filter((m) => m >= BASS_LOW && m <= BASS_HIGH && m !== root);
        const ap = cands.length ? weighted(r, cands.map((m): [number, number] => [m, 1])) : nextRoot;
        hits.push({ e: cc.start, dur: 1.85, midi: root, vel: between(r, 0.88, 0.98) }, { e: cc.start + 2, dur: 1.85, midi: ap, vel: between(r, 0.7, 0.82) });
        last = ap;
      } else {
        const root = nearest(inRange([c.root]), last);
        hits.push({ e: cc.start, dur: 1.85, midi: root, vel: 0.9 });
        last = root;
      }
      return;
    }
    // 6/8: fundamental en el primer pulso, quinta en el segundo
    const root = pickRoot(c.root, n.root, last);
    if (full) {
      const fifth = nearest(inRange([mod(c.root + 7, 12)]), root + 4);
      hits.push({ e: cc.start, dur: 2.7, midi: root, vel: between(r, 0.88, 0.98) }, { e: cc.start + 3, dur: 2.7, midi: fifth, vel: between(r, 0.72, 0.84) });
      last = fifth;
    } else {
      hits.push({ e: cc.start, dur: Math.max(1.5, cc.dur * 0.9), midi: root, vel: 0.9 });
      last = root;
    }
  });
  return { hits, last };
}

/** Células de piano de un compás completo, [posición, duración] en corcheas. */
const WALTZ_CELLS: Record<string, [number, number][]> = {
  waltz: [[2, 2], [4, 2]], // el "pum-ta-ta" del vals
  beatTwo: [[2, 2]],
  andOfTwo: [[3, 1], [4, 2]],
  oneThree: [[0, 2], [4, 2]],
};
const WALTZ_WEIGHTS: [string, number][] = [['waltz', 4], ['beatTwo', 1.5], ['andOfTwo', 1.5], ['oneThree', 1]];
const COMPOUND_CELLS: Record<string, [number, number][]> = {
  pulseTwo: [[3, 2]],
  oneTwo: [[0, 1], [3, 2]],
  synco: [[2, 1], [3, 1], [5, 1]],
  offbeats: [[1, 1], [3, 1], [4, 1]],
};
const COMPOUND_WEIGHTS: [string, number][] = [['pulseTwo', 2], ['oneTwo', 2], ['synco', 1.5], ['offbeats', 1]];

function compLineMeter(chart: Chart, style: Style, r: Rng, chorus: number, st: CompState): CompHit[] {
  const hits: CompHit[] = [];
  const bl = barLen(chart);
  const waltz = chart.meter === '3/4';
  const cells = waltz ? WALTZ_CELLS : COMPOUND_CELLS;
  const weights = waltz ? WALTZ_WEIGHTS : COMPOUND_WEIGHTS;
  const intensity = 0.85 + (0.15 * Math.min(chorus, 3)) / 3;
  chart.chords.forEach((cc: ChartChord) => {
    const v = buildVoicing(cc.chord, st.voicing, 52, 64);
    st.voicing = v;
    const push = (e: number, dur: number, vel: number) => hits.push({ e: cc.start + e, dur, midis: v, vel: Math.min(1, vel * intensity) });
    if (style === 'ballad') {
      push(0, cc.dur * 0.97, between(r, 0.3, 0.4));
      return;
    }
    if (cc.dur >= bl) {
      let name = weighted(r, weights);
      if (name === st.lastCell && st.repeats >= 2) name = weighted(r, weights.filter(([k]) => k !== st.lastCell));
      st.repeats = name === st.lastCell ? st.repeats + 1 : 1;
      st.lastCell = name;
      cells[name].forEach(([e, d]) => push(e, d * 0.6, between(r, 0.4, 0.56)));
    } else push(0, Math.max(1, cc.dur * 0.55), between(r, 0.4, 0.5));
  });
  return hits;
}

/** Batería: ride de vals (1, 2, "y" de 2, 3) en 3/4 y de 6/8 (0, 2, 3, 5) en dos pulsos; el pedal marca el segundo pulso. */
function drumLineMeter(chart: Chart, style: Style, r: Rng, chorus: number): DrumHit[] {
  const hits: DrumHit[] = [];
  const bl = barLen(chart);
  const waltz = chart.meter === '3/4';
  const intensity = 0.88 + (0.12 * Math.min(chorus, 3)) / 3;
  const add = (voice: DrumVoice, e: number, vel: number) => hits.push({ voice, e, vel: Math.max(0.04, Math.min(1, vel * intensity)) });
  for (let b = 0; b < chart.bars; b++) {
    const e0 = b * bl;
    const fillP = fillProbability(b, chart.bars);
    if (style === 'ballad') {
      for (const k of waltz ? [0, 2, 4] : [0, 3]) add('ride', e0 + k, between(r, 0.28, 0.36));
      add('ride', e0 + (waltz ? 3 : 5), between(r, 0.16, 0.22));
      add('chick', e0 + (waltz ? 4 : 3), between(r, 0.3, 0.38));
      add('kick', e0, between(r, 0.08, 0.14));
      if (r() < 0.3) add('ghost', e0 + weighted(r, waltz ? ([[1, 1], [3, 1], [5, 1]] as [number, number][]) : ([[2, 1], [4, 1], [5, 1]] as [number, number][])), between(r, 0.12, 0.2));
      continue;
    }
    if (waltz) {
      for (const [k, v] of [[0, 0.56], [2, 0.62], [4, 0.6]] as const) add('ride', e0 + k, between(r, v - 0.08, v + 0.04));
      if (r() < 0.96) add('ride', e0 + 3, between(r, 0.4, 0.52)); // el "y" de 2, el que da el swing
      add('chick', e0 + 4, between(r, 0.5, 0.62));
      if (r() < 0.4) add('chick', e0 + 2, between(r, 0.3, 0.4));
      add('kick', e0, between(r, 0.14, 0.24));
      const comment = weighted(r, [['none', 3], ['ghost', 3], ['accent', 1.5]] as [string, number][]);
      if (comment === 'ghost') add('ghost', e0 + weighted(r, [[1, 1], [3, 1], [5, 1]] as [number, number][]), between(r, 0.2, 0.34));
      if (comment === 'accent') {
        add('snare', e0 + weighted(r, [[3, 2], [5, 1]] as [number, number][]), between(r, 0.38, 0.5));
        add('kick', e0 + 4, between(r, 0.3, 0.4));
      }
      if (fillP > 0 && r() < fillP) {
        add('ghost', e0 + 2, between(r, 0.3, 0.4));
        add('snare', e0 + 3, between(r, 0.42, 0.52));
        add('ghost', e0 + 4, between(r, 0.3, 0.4));
        add('snare', e0 + 5, between(r, 0.55, 0.68));
      }
      continue;
    }
    // 6/8
    for (const [k, v] of [[0, 0.6], [2, 0.44], [3, 0.58], [5, 0.44]] as const) add('ride', e0 + k, between(r, v - 0.06, v + 0.06));
    add('chick', e0 + 3, between(r, 0.46, 0.58));
    add('kick', e0, between(r, 0.2, 0.3));
    add('kick', e0 + 3, between(r, 0.1, 0.18));
    if (r() < 0.4) add('ghost', e0 + weighted(r, [[1, 1], [2, 1], [4, 1], [5, 1]] as [number, number][]), between(r, 0.18, 0.3));
    if (fillP > 0 && r() < fillP) {
      add('ghost', e0 + 3, between(r, 0.3, 0.4));
      add('snare', e0 + 4, between(r, 0.42, 0.52));
      add('snare', e0 + 5, between(r, 0.55, 0.68));
    }
  }
  return hits;
}
