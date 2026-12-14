import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { PROGRESSIONS } from './progressions';
import { FORMAS_GENERICAS } from './formasGenericas';

describe('formas genéricas', () => {
  it('ids únicos en todo el catálogo', () => {
    const ids = PROGRESSIONS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('todas se parsean sin acordes inválidos y no están vacías', () => {
    for (const f of FORMAS_GENERICAS) {
      const c = parseChart(f.chart);
      expect(c.bars, f.id).toBeGreaterThanOrEqual(4);
    }
  });
  it('hay al menos 40', () => expect(FORMAS_GENERICAS.length).toBeGreaterThanOrEqual(40));
});
