/**
 * Compara lo que había que tocar con lo que se tocó, nota por nota. Se alinea como un corrector ortográfico: una nota de más o de menos no
 * arruina todo lo que sigue. El ritmo se mide contra el tempo propio, así que no importan ni la demora del celular ni a qué velocidad se contestó.
 */
export interface Esperada {
  /** Concierto. */
  midi: number;
  /** Comienzo en corcheas. */
  start: number;
}
export interface Oida {
  midi: number;
  /** Comienzo en ms. */
  t: number;
}
export type Estado = 'bien' | 'octava' | 'mal' | 'falta';
export interface Correccion {
  notas: { estado: Estado; /** Lo que se tocó en ese lugar (concierto). */ tocada?: number; /** A tiempo, con el ritmo propio. Null: no se puede saber. */ aTiempo: boolean | null }[];
  /** Notas tocadas que no estaban. */
  deMas: number;
  /** 0 a 100: notas y ritmo por separado, y juntos. */
  alturas: number;
  ritmo: number | null;
  total: number;
}

const clase = (m: number) => ((m % 12) + 12) % 12;
const FALTA = 0.7;
function costo(a: number, b: number): number {
  if (a === b) return 0;
  if (clase(a) === clase(b)) return 0.3;
  return Math.abs(a - b) === 1 ? 0.9 : 1.1;
}

/** Pares [esperada, oída] (null: falta o sobra). `sinAltura`: sólo importa el ritmo. */
function alinear(e: readonly Esperada[], o: readonly Oida[], sinAltura: boolean): [number | null, number | null][] {
  const n = e.length;
  const m = o.length;
  const c = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j * FALTA : j === 0 ? i * FALTA : 0)));
  const par = (i: number, j: number) => (sinAltura ? 0 : costo(e[i].midi, o[j].midi));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) c[i][j] = Math.min(c[i - 1][j - 1] + par(i - 1, j - 1), c[i - 1][j] + FALTA, c[i][j - 1] + FALTA);
  const out: [number | null, number | null][] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && Math.abs(c[i][j] - c[i - 1][j - 1] - par(i - 1, j - 1)) < 1e-9) out.push([--i, --j]);
    else if (i > 0 && Math.abs(c[i][j] - c[i - 1][j] - FALTA) < 1e-9) out.push([--i, null]);
    else out.push([null, --j]);
  }
  return out.reverse();
}

/** Lugar de una corchea con swing: el contratiempo se atrasa hasta `s` del pulso (0,5: corcheas parejas). */
const conSwing = (x: number, s: number) => {
  const pulso = Math.floor(x / 2) * 2;
  const r = x - pulso;
  return pulso + (r <= 1 ? r * 2 * s : 2 * s + (r - 1) * 2 * (1 - s));
};
/** Cuánto se puede correr una nota (en corcheas) sin dejar de estar a tiempo. */
export const TOLERANCIA = 0.33;

/** Qué notas cayeron a tiempo, con la recta tempo-comienzo que mejor explica lo que se tocó (con o sin swing). */
function aTiempo(pares: [number, number][]): boolean[] | null {
  if (pares.length < 3) return null;
  let mejor: { ok: boolean[]; err: number } | null = null;
  for (const s of [0.5, 0.58, 0.66]) {
    const xs = pares.map(([x]) => conSwing(x, s));
    const ts = pares.map(([, t]) => t);
    // pendiente como mediana de las pendientes: una nota muy corrida no tuerce el resto
    const p: number[] = [];
    for (let a = 0; a < xs.length; a++) for (let b = a + 1; b < xs.length; b++) if (xs[b] - xs[a] >= 0.9) p.push((ts[b] - ts[a]) / (xs[b] - xs[a]));
    if (!p.length) return null;
    const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
    const k = mediana(p);
    if (k <= 0) return pares.map(() => false);
    const c = mediana(ts.map((t, i) => t - k * xs[i]));
    const e = ts.map((t, i) => Math.abs(t - c - k * xs[i]) / k);
    const err = e.reduce((a, b) => a + Math.min(b, 1), 0);
    if (!mejor || err < mejor.err) mejor = { ok: e.map((x) => x <= TOLERANCIA), err };
  }
  return mejor!.ok;
}

export function corregir(esperadas: readonly Esperada[], oidas: readonly Oida[], { sinAltura = false }: { sinAltura?: boolean } = {}): Correccion {
  const pares = alinear(esperadas, oidas, sinAltura);
  const tocadas = pares.filter((p): p is [number, number] => p[0] !== null && p[1] !== null);
  const ok = aTiempo(tocadas.map(([i, j]) => [esperadas[i].start, oidas[j].t]));
  const notas: Correccion['notas'] = esperadas.map(() => ({ estado: 'falta', aTiempo: null }));
  tocadas.forEach(([i, j], k) => {
    const [a, b] = [esperadas[i].midi, oidas[j].midi];
    notas[i] = { estado: sinAltura || a === b ? 'bien' : clase(a) === clase(b) ? 'octava' : 'mal', tocada: b, aTiempo: ok ? ok[k] : null };
  });
  const deMas = pares.length - pares.filter((p) => p[0] !== null).length;
  const n = Math.max(1, esperadas.length);
  const buenas = notas.reduce((s, x) => s + (x.estado === 'bien' ? 1 : x.estado === 'octava' ? 0.8 : 0), 0);
  const pct = (x: number) => Math.round(100 * Math.max(0, Math.min(1, x)));
  const alturas = pct((buenas - 0.5 * deMas) / n);
  const ritmo = ok ? pct((ok.filter(Boolean).length - 0.5 * (sinAltura ? deMas : 0)) / n) : null;
  return { notas, deMas, alturas, ritmo, total: sinAltura ? (ritmo ?? 0) : ritmo === null ? alturas : Math.round(0.75 * alturas + 0.25 * ritmo) };
}
