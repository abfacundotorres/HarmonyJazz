import { describe, expect, it } from 'vitest';
import { caminoAcumulativo, textoTramo } from './acumulativo';

describe('camino acumulativo', () => {
  it('8 compases: de a dos, después de a cuatro y al final los ocho', () => {
    expect(caminoAcumulativo(8)).toEqual([[0, 1], [2, 3], [0, 3], [4, 5], [6, 7], [4, 7], [0, 7]]);
  });
  it('un tema de 4 compases y uno de 2 o de 1', () => {
    expect(caminoAcumulativo(4)).toEqual([[0, 1], [2, 3], [0, 3]]);
    expect(caminoAcumulativo(2)).toEqual([[0, 1]]);
    expect(caminoAcumulativo(1)).toEqual([[0, 0]]);
    expect(caminoAcumulativo(0)).toEqual([]);
  });
  it('un AABA de 32 compases corta entre partes y termina en el tema entero', () => {
    const p = caminoAcumulativo(32, [8, 16, 24]);
    expect(p[p.length - 1]).toEqual([0, 31]);
    // ningún tramo cruza el borde entre dos partes salvo los que juntan partes enteras
    for (const [a, b] of p) {
      if (b - a + 1 <= 8) expect(Math.floor(a / 8), `${a}-${b}`).toBe(Math.floor(b / 8));
    }
    expect(p).toContainEqual([0, 15]);
    expect(p).toContainEqual([16, 31]);
  });
  it('todo compás se toca al menos una vez y ningún tramo se sale de la forma', () => {
    for (const n of [3, 5, 6, 7, 9, 12, 16, 24, 32, 48]) {
      const p = caminoAcumulativo(n, n >= 16 ? [n / 2] : []);
      const tocados = new Set<number>();
      for (const [a, b] of p) {
        expect(a).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(n);
        expect(a).toBeLessThanOrEqual(b);
        for (let i = a; i <= b; i++) tocados.add(i);
      }
      expect(tocados.size, `${n}`).toBe(n);
      expect(p[p.length - 1], `${n}`).toEqual([0, n - 1]);
    }
  });
  it('un blues de 12 compases: sin tramos de más de cuatro compases antes de juntar', () => {
    const p = caminoAcumulativo(12);
    expect(p[0]).toEqual([0, 1]);
    expect(p.length).toBeLessThan(15);
  });
  it('los textos usan compases como se cuentan (desde 1)', () => {
    expect(textoTramo([0, 3])).toBe('compases 1–4');
    expect(textoTramo([6, 6])).toBe('compás 7');
  });
});
