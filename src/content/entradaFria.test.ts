import { describe, expect, it } from 'vitest';
import { entradaFria, puntosDeEntrada } from './entradaFria';

describe('entradaFria', () => {
  it('incluye comienzos de sección y compases pares e impares de frase', () => {
    const p = puntosDeEntrada(16, [0, 8]);
    expect(p).toContain(8);
    expect(p).toContain(4);
    expect(p).toContain(5);
  });
  it('no repite el anterior y respeta el largo del tema', () => {
    for (let i = 0; i < 200; i++) {
      const e = entradaFria(12, [0], 4)!;
      expect(e.desde).not.toBe(4);
      expect(e.hasta).toBeLessThanOrEqual(11);
      expect(e.hasta).toBeGreaterThanOrEqual(e.desde);
    }
  });
  it('un tema de un compás no tiene entrada', () => {
    expect(entradaFria(1, [0], null)).toBeNull();
  });
});
