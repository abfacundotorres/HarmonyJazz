/**
 * Mapa de afinación: cuánto se corre cada nota, con las notas largas guardadas. La trompeta tiene notas que tienden a salir altas o bajas
 * por construcción; lo que importa es el desvío que se repite. Notas en concierto; los consejos hablan de la nota escrita.
 */
import type { LongNote } from '../state/longnotes';

export interface NotaMapa {
  midi: number;
  n: number;
  /** Desvío medio en cents, y cuánto se mueve la nota mientras suena. */
  desvio: number;
  spread: number;
}
export const MINIMO_NOTAS = 2;
/** Menos que esto no se corrige: está dentro de lo que se mueve cualquier nota. */
export const CORRIDA = 8;

export function mapaAfinacion(rows: readonly LongNote[], desde = ''): NotaMapa[] {
  const m = new Map<number, LongNote[]>();
  for (const r of rows) if (r.day >= desde && r.secs >= 1.5) m.set(r.midi, [...(m.get(r.midi) ?? []), r]);
  return [...m]
    .filter(([, l]) => l.length >= MINIMO_NOTAS)
    .map(([midi, l]) => {
      const s = l.reduce((a, r) => a + r.secs, 0);
      return { midi, n: l.length, desvio: l.reduce((a, r) => a + r.offset * r.secs, 0) / s, spread: l.reduce((a, r) => a + r.spread * r.secs, 0) / s };
    })
    .sort((a, b) => a.midi - b.midi);
}
/** Desvío general: si todo está corrido para el mismo lado, es la bomba y no las notas. */
export function general(mapa: readonly NotaMapa[]): number {
  if (mapa.length < 3) return 0;
  const l = mapa.map((x) => x.desvio).sort((a, b) => a - b);
  const med = l.length % 2 ? l[(l.length - 1) / 2] : (l[l.length / 2 - 1] + l[l.length / 2]) / 2;
  return Math.abs(med) >= CORRIDA ? med : 0;
}

/** Por nota escrita (midi escrito). */
const ALTAS: Record<number, string> = {
  54: 'Con 1-2-3 sale alta: sacá bastante la bomba del 3.º.', 61: 'Con 1-2-3 sale alta: sacá bastante la bomba del 3.º.',
  55: 'Con 1-3 sale alta: sacá un poco la bomba del 3.º.', 62: 'Con 1-3 sale alta: sacá un poco la bomba del 3.º.',
  64: 'Con 1-2 tiende a salir alta: sacá apenas la bomba del 1.º.', 69: 'Con 1-2 tiende a salir alta: sacá apenas la bomba del 1.º.',
};
const BAJAS: Record<number, string> = {
  74: 'Es un armónico que sale bajo: en notas largas probá 1-3.', 75: 'Es un armónico que sale bajo: en notas largas probá 2-3.', 76: 'Es un armónico que sale bajo: en notas largas probá 1-2.',
};
/** Qué hacer con una nota, según lo que le queda después de descontar el desvío general; null si está bien. */
export function consejoNota(x: NotaMapa, gral = 0): string | null {
  const d = x.desvio - gral;
  if (Math.abs(d) < CORRIDA) return null;
  if (d > 0) return ALTAS[x.midi + 2] ?? 'Sale alta: aflojá la presión y pensá en una vocal más abierta.';
  return BAJAS[x.midi + 2] ?? 'Sale baja: sostené el aire hasta el final y no dejes caer la nota.';
}
