/**
 * «Dónde te adelantás o te atrasás»: con el desvío de cada ataque respecto del pulso del acompañamiento (ms, + = tarde), arma el
 * resumen por coro y por compás. El desvío general mezcla tu tendencia con la latencia del celular y los auriculares, así que lo que
 * vale es la diferencia entre coros y compases, que se muestra restada al desvío general.
 */
export interface Ataque {
  chorus: number;
  /** Compás dentro del tema (0-based). */
  compas: number;
  ms: number;
}

export interface FilaDesvio {
  clave: number;
  /** Desvío medio relativo al general (ms), + = más tarde que tu promedio. */
  ms: number;
  ataques: number;
}

export interface ResumenDesvios {
  ataques: number;
  /** Mediana general (ms): en gran parte latencia, no toques tuyos. */
  general: number;
  /** Dispersión (desvío medio absoluto respecto del general): qué tan parejo tocás. */
  dispersion: number;
  porCoro: FilaDesvio[];
  porCompas: FilaDesvio[];
  /** Pendiente por coro (ms por coro): >0 se va atrasando, <0 se va apurando. Sólo con 2+ coros. */
  tendencia: number | null;
}

export const MIN_ATAQUES = 8;
/** Tolerancia: por debajo, es «en tiempo». */
export const TOLERANCIA_MS = 25;

const mediana = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function agrupar(a: Ataque[], por: (x: Ataque) => number, general: number): FilaDesvio[] {
  const m = new Map<number, number[]>();
  for (const x of a) m.set(por(x), [...(m.get(por(x)) ?? []), x.ms - general]);
  return [...m.entries()]
    .sort((p, q) => p[0] - q[0])
    .map(([clave, v]) => ({ clave, ms: v.reduce((s, y) => s + y, 0) / v.length, ataques: v.length }));
}

export function resumirDesvios(a: Ataque[]): ResumenDesvios | null {
  if (a.length < MIN_ATAQUES) return null;
  const general = mediana(a.map((x) => x.ms));
  const dispersion = a.reduce((s, x) => s + Math.abs(x.ms - general), 0) / a.length;
  const porCoro = agrupar(a, (x) => x.chorus, general);
  const porCompas = agrupar(a, (x) => x.compas, general);
  let tendencia: number | null = null;
  if (porCoro.length >= 2) {
    const n = porCoro.length;
    const mx = porCoro.reduce((s, f) => s + f.clave, 0) / n;
    const my = porCoro.reduce((s, f) => s + f.ms, 0) / n;
    const den = porCoro.reduce((s, f) => s + (f.clave - mx) ** 2, 0);
    tendencia = den > 0 ? porCoro.reduce((s, f) => s + (f.clave - mx) * (f.ms - my), 0) / den : 0;
  }
  return { ataques: a.length, general, dispersion, porCoro, porCompas, tendencia };
}

/** Compases en que más te corrés (siempre más allá de la tolerancia y con 2+ ataques), de mayor a menor desvío. */
export function compasesDesparejos(r: ResumenDesvios, cuantos = 3): FilaDesvio[] {
  return r.porCompas
    .filter((f) => f.ataques >= 2 && Math.abs(f.ms) > TOLERANCIA_MS)
    .sort((a, b) => Math.abs(b.ms) - Math.abs(a.ms))
    .slice(0, cuantos);
}

export const textoDesvio = (ms: number) => (Math.abs(ms) <= TOLERANCIA_MS ? 'en tiempo' : ms > 0 ? `atrás ${Math.round(ms)} ms` : `adelante ${Math.round(-ms)} ms`);
