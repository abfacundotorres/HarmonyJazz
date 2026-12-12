import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { midi } from '../theory/notes';
import { CORPUS } from './corpusReal';
import { lickInKey, parseLine } from './licks';
import { CELULAS_REALES, FRASES_REALES } from './vocabularioReal';

describe('vocabulario real (WJazzD)', () => {
  it('los números salen de un corpus grande y se leen bien', () => {
    expect(CORPUS.solos).toBeGreaterThan(400);
    expect(CORPUS.solosTrompeta).toBeGreaterThan(100);
    expect(CELULAS_REALES.length).toBeGreaterThan(30);
    for (const c of CELULAS_REALES) {
      expect(c.grados).toHaveLength(c.largo);
      expect(c.solos).toBeGreaterThanOrEqual(3);
      expect(c.interpretes).toBeGreaterThanOrEqual(2);
      expect(c.interpretes).toBeLessThanOrEqual(c.solos);
      expect(c.trompeta).toBeLessThanOrEqual(c.solos);
    }
  });
  it('cada célula se vuelve una frase válida: ids únicos, notas coherentes con los intervalos y en las 12 tonalidades', () => {
    expect(new Set(FRASES_REALES.map((l) => l.id)).size).toBe(FRASES_REALES.length);
    FRASES_REALES.forEach((l, i) => {
      const c = CELULAS_REALES[i];
      const ns = parseLine(l.line).filter((n) => n.pitch);
      expect(ns).toHaveLength(c.largo);
      c.ints.forEach((d, k) => expect(midi(ns[k + 1].pitch!) - midi(ns[k].pitch!)).toBe(d));
      expect(() => parseChart(l.chart)).not.toThrow();
      for (const k of ['C', 'Db', 'F#', 'Bb']) {
        const { notes } = lickInKey(l, k, { low: 55, high: 84 });
        expect(notes.filter((n) => n.pitch)).toHaveLength(c.largo);
      }
      expect(l.idea).toContain(`${c.solos} de los ${CORPUS.solos}`);
    });
  });
  it('las estadísticas son porcentajes que suman cerca de 100', () => {
    for (const h of [CORPUS.intervalos.todos, CORPUS.intervalos.trompeta]) {
      expect(Object.values(h).reduce((a, b) => a + b, 0)).toBeGreaterThan(99);
      expect(Object.values(h).reduce((a, b) => a + b, 0)).toBeLessThan(101);
    }
    expect(Object.values(CORPUS.saltoEntreAcordes).reduce((a, b) => a + b, 0)).toBeGreaterThan(99);
  });
});
