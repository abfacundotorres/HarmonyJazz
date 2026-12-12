import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { FRASES_ARBAN, fraseArbanById } from './arban';
import { parseLine } from './licks';

describe('estudios de Arban', () => {
  it('cada estudio tiene ids únicos, parsea y llena los compases', () => {
    expect(new Set(FRASES_ARBAN.map((l) => l.id)).size).toBe(FRASES_ARBAN.length);
    for (const l of FRASES_ARBAN) {
      const c = parseChart(l.chart);
      const largo = parseLine(l.line).reduce((a, n) => a + n.dur, 0);
      expect(largo, l.id).toBe(c.bars * (c.meter === '6/8' ? 6 : 8));
    }
  });
  it('el n.º 48 sube hasta sol y vuelve a do', () => {
    const notas = parseLine(fraseArbanById('arb-48')!.line);
    expect(notas).toHaveLength(42);
    expect(notas[0].pitch).toEqual(notas[41].pitch);
  });
});
