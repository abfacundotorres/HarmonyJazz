import type { Grid } from './grid';
import { barLen, beatLen } from './grid';
import type { DetectedNote } from './pitch';

/**
 * Ideas melódicas y rítmicas de un solo, sobre las notas ya detectadas (no toca el audio).
 * Todo es descriptivo: dónde se repiten motivos, qué células rítmicas usa, cuánto toca, cuánto respira y cuánto swinguea.
 * Es tan bueno como la transcripción: unas notas mal detectadas generan motivos falsos o esconden los verdaderos.
 */

export interface FraseInfo {
  /** Primera y última nota de la frase (posición en la lista recibida). */
  desde: number;
  hasta: number;
  inicio: number;
  fin: number;
  /** Contorno general. */
  contorno: 'asciende' | 'desciende' | 'arco' | 'valle' | 'plano';
  min: number;
  max: number;
}

export interface Aparicion {
  /** Posición de la primera nota del motivo en la lista recibida. */
  nota: number;
  t: number;
  midi: number;
}

export interface Motivo {
  /** Intervalos en semitonos (con signo) entre notas consecutivas. */
  intervalos: number[];
  apariciones: Aparicion[];
}

export interface Celula {
  /** Distancias entre ataques, en tiempos (negra = 1). */
  ioi: number[];
  texto: string;
  apariciones: { nota: number; t: number }[];
}

export interface Analisis {
  notas: number;
  duracion: number;
  frases: FraseInfo[];
  /** Notas por segundo mientras toca (sin contar los silencios entre frases). */
  porSegundo: number;
  /** Fracción del tiempo total en que no suena nada. */
  silencio: number;
  rango: { min: number; max: number; mediana: number };
  /** Fracción de intervalos: de a un tono o semitono, saltos de tercera/cuarta, y saltos mayores. */
  pasos: { conjuntos: number; terceras: number; saltos: number };
  densidad: { desde: number; hasta: number; porSegundo: number; etiqueta: string }[];
  /** Relación larga:corta de las corcheas (1 = parejas, ~2 = swing ternario). */
  swing: { razon: number; pares: number } | null;
  /** Dónde caen los ataques respecto del pulso (sólo con grilla). */
  ritmo: { enTiempo: number; contratiempo: number; otro: number } | null;
  motivos: Motivo[];
  celulas: Celula[];
}

const mediana = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

/** Parte las notas en frases: un silencio de más de `corte` segundos (o de un tiempo, con grilla) separa una de otra. */
export function dividirFrases(notas: DetectedNote[], grid?: Grid | null): FraseInfo[] {
  const corte = grid ? Math.max(0.25, beatLen(grid) * 0.9) : 0.45;
  const out: FraseInfo[] = [];
  let a = 0;
  const cerrar = (b: number) => {
    const sub = notas.slice(a, b + 1);
    const midis = sub.map((n) => n.midi);
    const min = Math.min(...midis);
    const max = Math.max(...midis);
    const iMax = midis.indexOf(max);
    const iMin = midis.indexOf(min);
    const dif = midis[midis.length - 1] - midis[0];
    const mid = (x: number) => x > 0 && x < midis.length - 1;
    const contorno: FraseInfo['contorno'] =
      max - min <= 2 ? 'plano' : mid(iMax) && max - Math.max(midis[0], midis[midis.length - 1]) >= 2 ? 'arco' : mid(iMin) && Math.min(midis[0], midis[midis.length - 1]) - min >= 2 ? 'valle' : dif >= 0 ? 'asciende' : 'desciende';
    out.push({ desde: a, hasta: b, inicio: sub[0].start, fin: Math.max(...sub.map((n) => n.end)), contorno, min, max });
  };
  for (let i = 1; i < notas.length; i++) {
    if (notas[i].start - notas[i - 1].end > corte) {
      cerrar(i - 1);
      a = i;
    }
  }
  if (notas.length) cerrar(notas.length - 1);
  return out;
}

/**
 * Secuencias de símbolos que se repiten (sin pisarse) dentro de las frases, de `minLen` a `maxLen` símbolos, al menos `minVeces`.
 * Se descartan las que están contenidas en otra más larga que aparece igual de seguido (la larga ya las explica).
 */
function repetidas(seqs: number[][], minLen: number, maxLen: number, minVeces: number, descartar: (p: number[]) => boolean): { patron: number[]; en: { f: number; i: number }[] }[] {
  const mapa = new Map<string, { patron: number[]; en: { f: number; i: number }[] }>();
  seqs.forEach((s, f) => {
    for (let L = minLen; L <= maxLen; L++) {
      for (let i = 0; i + L <= s.length; i++) {
        const patron = s.slice(i, i + L);
        if (descartar(patron)) continue;
        const k = patron.join(',');
        const e = mapa.get(k) ?? { patron, en: [] };
        const ult = e.en[e.en.length - 1];
        if (!ult || ult.f !== f || i >= ult.i + L) e.en.push({ f, i });
        mapa.set(k, e);
      }
    }
  });
  const todas = [...mapa.values()].filter((e) => e.en.length >= minVeces);
  const contiene = (grande: number[], chico: number[]) => {
    for (let i = 0; i + chico.length <= grande.length; i++) if (chico.every((x, j) => grande[i + j] === x)) return true;
    return false;
  };
  const ordenadas = todas.sort((a, b) => b.patron.length * b.en.length - a.patron.length * a.en.length || b.patron.length - a.patron.length);
  const out: typeof ordenadas = [];
  for (const e of ordenadas) {
    if (out.some((o) => o.patron.length > e.patron.length && o.en.length >= e.en.length && contiene(o.patron, e.patron))) continue;
    out.push(e);
  }
  return out;
}

const VALORES = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 3, 4];
export const nombreValor = (v: number): string => {
  const r = Math.round(v * 12) / 12;
  const tabla: [number, string][] = [
    [0.25, 'semicorchea'],
    [1 / 3, 'corchea de tresillo'],
    [0.5, 'corchea'],
    [2 / 3, 'negra de tresillo'],
    [0.75, 'corchea con puntillo'],
    [1, 'negra'],
    [1.5, 'negra con puntillo'],
    [2, 'blanca'],
    [3, 'blanca con puntillo'],
    [4, 'redonda'],
  ];
  return tabla.find(([x]) => Math.abs(x - r) < 0.03)?.[1] ?? `${v.toFixed(2)} tiempos`;
};
const aValor = (b: number) => VALORES.reduce((m, v) => (Math.abs(v - b) < Math.abs(m - b) ? v : m), VALORES[0]);

export function analizar(notas: DetectedNote[], grid?: Grid | null): Analisis | null {
  if (notas.length < 2) return null;
  const n = [...notas].sort((a, b) => a.start - b.start);
  const frases = dividirFrases(n, grid);
  const inicio = n[0].start;
  const fin = Math.max(...n.map((x) => x.end));
  const duracion = fin - inicio;
  const sonando = frases.reduce((s, f) => s + (f.fin - f.inicio), 0);
  const midis = n.map((x) => x.midi);

  // intervalos dentro de las frases
  const ivs: number[][] = frases.map((f) => {
    const v: number[] = [];
    for (let i = f.desde; i < f.hasta; i++) v.push(n[i + 1].midi - n[i].midi);
    return v;
  });
  const todos = ivs.flat().map(Math.abs);
  const frac = (p: (x: number) => boolean) => (todos.length ? todos.filter(p).length / todos.length : 0);
  const pasos = { conjuntos: frac((x) => x <= 2), terceras: frac((x) => x >= 3 && x <= 5), saltos: frac((x) => x >= 6) };

  // motivos melódicos: mismos intervalos, en cualquier transposición
  const motivos: Motivo[] = repetidas(ivs, 3, 8, 2, (p) => new Set(p).size < 2 || p.every((x) => x === 0))
    .slice(0, 5)
    .map((e) => ({
      intervalos: e.patron,
      apariciones: e.en.map(({ f, i }) => {
        const k = frases[f].desde + i;
        return { nota: k, t: n[k].start, midi: n[k].midi };
      }),
    }));

  // ritmo: sólo con grilla
  let swing: Analisis['swing'] = null;
  let ritmo: Analisis['ritmo'] = null;
  let celulas: Celula[] = [];
  let densidad: Analisis['densidad'] = [];
  const total = Math.max(0.5, duracion);
  if (grid) {
    const bl = beatLen(grid);
    const b = n.map((x) => (x.start - grid.offset) / bl);
    const fr = (x: number) => x - Math.floor(x);
    let tiempo = 0;
    let contra = 0;
    for (const x of b) {
      const f = fr(x);
      if (f < 0.12 || f > 0.88) tiempo++;
      else if (f >= 0.38 && f <= 0.72) contra++;
    }
    ritmo = { enTiempo: tiempo / b.length, contratiempo: contra / b.length, otro: (b.length - tiempo - contra) / b.length };
    // swing: ataque en el tiempo, otro entre medio, y el siguiente de nuevo en el tiempo
    const razones: number[] = [];
    for (let i = 0; i + 2 < n.length; i++) {
      const B = Math.round(b[i]);
      if (Math.abs(b[i] - B) > 0.12) continue;
      const m = b[i + 1] - B;
      if (m < 0.4 || m > 0.85) continue;
      if (Math.abs(b[i + 2] - (B + 1)) > 0.15) continue;
      razones.push(m / (1 - m));
    }
    if (razones.length >= 6) swing = { razon: mediana(razones), pares: razones.length };
    // células rítmicas: distancias entre ataques, en valores de figura
    const ternario = swing !== null && swing.razon >= 1.4;
    const ioiPorFrase = frases.map((f) => {
      const v: number[] = [];
      for (let i = f.desde; i < f.hasta; i++) {
        let d = aValor((n[i + 1].start - n[i].start) / bl);
        if (ternario && (Math.abs(d - 2 / 3) < 0.01 || Math.abs(d - 1 / 3) < 0.01)) d = 0.5; // corcheas con swing
        v.push(d);
      }
      return v;
    });
    celulas = repetidas(ioiPorFrase, 3, 6, 3, (p) => new Set(p).size < 2)
      .slice(0, 4)
      .map((e) => {
        const ioi = e.patron;
        return {
          ioi,
          texto: ioi.map(nombreValor).join(' · '),
          apariciones: e.en.map(({ f, i }) => {
            const k = frases[f].desde + i;
            return { nota: k, t: n[k].start };
          }),
        };
      });
    // densidad por compás (o cada 4 compases si hay muchos)
    const bar = barLen(grid);
    const barras = Math.max(1, Math.round(duracion / bar));
    const paso = barras > 48 ? bar * 4 : bar;
    const primero = Math.floor((inicio - grid.offset) / paso);
    const ultimo = Math.floor((fin - 1e-6 - grid.offset) / paso);
    for (let k = primero; k <= ultimo; k++) {
      const a = grid.offset + k * paso;
      const c = n.filter((x) => x.start >= a && x.start < a + paso).length;
      densidad.push({ desde: a, hasta: a + paso, porSegundo: c / paso, etiqueta: `c. ${Math.floor(k * (paso / bar)) + 1}` });
    }
  } else {
    const paso = 4;
    for (let a = inicio; a < fin; a += paso) densidad.push({ desde: a, hasta: a + paso, porSegundo: n.filter((x) => x.start >= a && x.start < a + paso).length / paso, etiqueta: `${Math.round(a)} s` });
  }
  densidad = densidad.slice(0, 64);

  return {
    notas: n.length,
    duracion,
    frases,
    porSegundo: sonando > 0 ? n.length / sonando : 0,
    silencio: Math.max(0, 1 - sonando / total),
    rango: { min: Math.min(...midis), max: Math.max(...midis), mediana: mediana(midis) },
    pasos,
    densidad,
    swing,
    ritmo,
    motivos,
    celulas,
  };
}
