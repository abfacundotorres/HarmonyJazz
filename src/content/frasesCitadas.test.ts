import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { CADENCIAS, citaInfo, FRASES_CITADAS_LICKS } from './frasesCitadas';
import { parseLine } from './licks';

describe('frases reales en contexto', () => {
  it('hay frases de cada cadencia', () => {
    for (const c of CADENCIAS) expect(FRASES_CITADAS_LICKS.filter((l) => citaInfo(l.id)?.kind === c.id).length, c.id).toBeGreaterThan(2);
  });
  it('ids únicos, el cifrado se lee y la línea llena exactamente los compases', () => {
    expect(new Set(FRASES_CITADAS_LICKS.map((l) => l.id)).size).toBe(FRASES_CITADAS_LICKS.length);
    for (const l of FRASES_CITADAS_LICKS) {
      const c = parseChart(l.chart);
      const largo = parseLine(l.line).reduce((a, n) => a + n.dur, 0);
      expect(largo, l.id).toBe(c.bars * 8);
      expect(c.bars, l.id).toBeLessThanOrEqual(4);
    }
  });
  it('la mayoría son de trompeta o corneta', () => {
    const tp = FRASES_CITADAS_LICKS.filter((l) => ['trompeta', 'corneta'].includes(citaInfo(l.id)!.inst));
    expect(tp.length / FRASES_CITADAS_LICKS.length).toBeGreaterThan(0.5);
  });
});
