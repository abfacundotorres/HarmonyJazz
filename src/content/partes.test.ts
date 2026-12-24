import { describe, expect, it } from 'vitest';
import type { DocLayout } from './chartDoc';
import { anotarCaida, MAX_CAIDAS, parteFloja, partesDe, pasosDeParte } from './partes';

const layout = (secs: (string | undefined)[]) => ({ bars: secs.map((section) => ({ section })) }) as unknown as DocLayout;

describe('memorizar por partes', () => {
  it('sin secciones, tramos de ocho (de cuatro en las formas cortas)', () => {
    expect(partesDe(32).map((p) => [p.desde, p.hasta])).toEqual([[0, 7], [8, 15], [16, 23], [24, 31]]);
    expect(partesDe(12).map((p) => p.nombre)).toEqual(['Compases 1–4', 'Compases 5–8', 'Compases 9–12']);
    expect(partesDe(4)).toHaveLength(1);
  });
  it('cada repetición de una sección cuenta aparte', () => {
    const l = layout(['A', undefined, 'B', undefined]);
    expect(partesDe(6, l, [0, 1, 0, 1, 2, 3])).toEqual([
      { nombre: 'A (1.ª vez)', desde: 0, hasta: 1 }, { nombre: 'A (2.ª vez)', desde: 2, hasta: 3 }, { nombre: 'B', desde: 4, hasta: 5 },
    ]);
  });
  it('la sección marcada en todos sus compases no se parte', () => {
    expect(partesDe(4, layout(['A', 'A', 'B', 'B']), [0, 1, 2, 3]).map((p) => p.nombre)).toEqual(['A', 'B']);
  });
  it('trabaja la parte con más caídas y la une con la anterior', () => {
    const p = partesDe(32);
    expect(parteFloja(p, [])).toBeNull();
    expect(parteFloja(p, [1, 17, 18, 30])).toBe(2);
    expect(pasosDeParte(p, 2).map((x) => [...x.tramo, x.memo])).toEqual([[16, 23, 'off'], [16, 23, 'oculto'], [8, 23, 'oculto'], [0, 31, 'oculto']]);
    expect(pasosDeParte(p, 0)[2].tramo).toEqual([0, 15]);
    // con dos partes, unirlas ya es el tema entero
    expect(pasosDeParte(partesDe(8), 1)).toHaveLength(3);
  });
  it('guarda las últimas caídas', () => {
    expect(anotarCaida(Array(MAX_CAIDAS).fill(1), 5)).toHaveLength(MAX_CAIDAS);
    expect(anotarCaida(undefined, 5)).toEqual([5]);
  });
});
