/**
 * Entradas en frío: elegir un compás de arranque sorpresa para entrar al tema sin haber tocado lo anterior. Mezcla puntos
 * "de libro" (comienzo de sección) con puntos a mitad de frase, y no repite el anterior.
 */
export type Entrada = { desde: number; hasta: number };

export const LARGO_ENTRADA = 4;

export function puntosDeEntrada(compases: number, partes: number[]): number[] {
  const set = new Set<number>();
  for (const p of partes) if (p >= 0 && p < compases) set.add(p);
  for (let b = 0; b < compases; b += 2) set.add(b);
  // a mitad de frase (compás impar): lo más incómodo, también entra
  for (let b = 1; b < compases; b += 4) set.add(b);
  return [...set].sort((a, b) => a - b);
}

export function entradaFria(compases: number, partes: number[], anterior: number | null, rnd: () => number = Math.random): Entrada | null {
  if (compases < 2) return null;
  let puntos = puntosDeEntrada(compases, partes);
  if (anterior !== null && puntos.length > 1) puntos = puntos.filter((p) => p !== anterior);
  const desde = puntos[Math.min(puntos.length - 1, Math.floor(rnd() * puntos.length))];
  return { desde, hasta: Math.min(compases - 1, desde + LARGO_ENTRADA - 1) };
}
