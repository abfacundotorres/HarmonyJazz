import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { midi } from '../theory/notes';
import { FORMAS, generatorById, ordenForma } from './generators';

const chart = parseChart('| Dm7 | G7 | Cmaj7 | Cmaj7 |');
const opt = { low: 48, high: 84 };

describe('formas de recorrer un patrón', () => {
  it('ascendente sube siempre y descendente baja siempre dentro de cada acorde', () => {
    for (const id of ['digital', 'cel', 'tri', 'tri1', 'arp', 'arp3', 'pent']) {
      const g = generatorById(id);
      expect(g.formas).toBe(true);
      const asc = g.run(chart, { ...opt, forma: 'asc' }).filter((n) => n.pitch).map((n) => midi(n.pitch!));
      const desc = g.run(chart, { ...opt, forma: 'desc' }).filter((n) => n.pitch).map((n) => midi(n.pitch!));
      for (let c = 0; c < 4; c++) {
        const a = asc.slice(c * 8, c * 8 + 8);
        const d = desc.slice(c * 8, c * 8 + 8);
        for (let i = 1; i < 8; i++) {
          expect(a[i]).toBeGreaterThan(a[i - 1]);
          expect(d[i]).toBeLessThan(d[i - 1]);
        }
      }
    }
  });
  it('todas las formas dan 8 corcheas por acorde y sin forma queda igual que antes', () => {
    for (const f of FORMAS) {
      const n = generatorById('digital').run(chart, { ...opt, forma: f.id });
      expect(n).toHaveLength(32);
    }
    const base = generatorById('digital').run(chart, opt);
    expect(base).toEqual(generatorById('digital').run(chart, { ...opt, forma: undefined }));
  });
  it('las formas dan líneas distintas entre sí', () => {
    const lines = FORMAS.map((f) => JSON.stringify(generatorById('cel').run(chart, { ...opt, forma: f.id })));
    expect(new Set(lines).size).toBe(FORMAS.length);
  });
  it('sube y baja / baja y sube sobre 4 notas', () => {
    expect(ordenForma(4, 'sb').idx).toEqual([0, 1, 2, 3, 2, 1, 0, 1]);
    expect(ordenForma(4, 'bs').idx).toEqual([3, 2, 1, 0, 1, 2, 3, 2]);
    expect(ordenForma(4, 'des1').idx.slice(0, 4)).toEqual([0, 2, 1, 3]);
  });
});

describe('formas en los demás patrones', () => {
  it('pares de tríadas: ascendente y descendente fuerzan el sentido; el desplazado también admite forma', () => {
    const g = generatorById('triads');
    expect(g.formas).toEqual(['asc', 'desc', 'sb', 'bs']);
    const a = g.run(chart, { ...opt, forma: 'asc' });
    const d = g.run(chart, { ...opt, forma: 'desc' });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(d));
    expect(generatorById('displaced').formas).toBe(true);
    expect(JSON.stringify(generatorById('displaced').run(chart, { ...opt, forma: 'desc' }))).not.toBe(JSON.stringify(generatorById('displaced').run(chart, opt)));
  });
});

import { aplicarRitmo, RITMOS } from './generators';
describe('ritmos', () => {
  const base = generatorById('digital').run(chart, opt);
  it('corcheas deja la línea igual y cada ritmo conserva la duración total', () => {
    expect(aplicarRitmo(base, 'corcheas', chart)).toEqual(base);
    for (const r of RITMOS) {
      const out = aplicarRitmo(base, r.id, chart);
      const fin = Math.max(...out.map((n) => n.start + n.dur));
      expect(fin).toBeLessThanOrEqual(chart.bars * 8);
      for (let i = 1; i < out.length; i++) expect(out[i].start).toBeGreaterThanOrEqual(out[i - 1].start + out[i - 1].dur);
    }
  });
  it('a negras tiene la mitad de notas; contratiempos silencia los tiempos; respiro y corrido agregan silencio', () => {
    expect(aplicarRitmo(base, 'negras', chart)).toHaveLength(base.length / 2);
    const c = aplicarRitmo(base, 'contratiempos', chart);
    expect(c.filter((n) => n.start % 2 === 0).every((n) => n.pitch === null)).toBe(true);
    expect(aplicarRitmo(base, 'respiro', chart).filter((n) => n.pitch === null).length).toBe(4);
    expect(aplicarRitmo(base, 'corrido', chart)[0].pitch).toBeNull();
  });
});
