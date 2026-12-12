import { describe, expect, it } from 'vitest';
import { ALL_ITEMS } from './core';
import { EXTRA_DEFS, EXTRA_IDS, extraItemId, extraKey, extraQuestion } from './extra';

const seeded = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);

describe('audioperceptiva ampliada', () => {
  for (const d of EXTRA_DEFS) {
    it(`${d.label}: cada ítem genera una pregunta válida`, () => {
      expect(EXTRA_IDS[d.kind].length).toBeGreaterThanOrEqual(4);
      for (const key of EXTRA_IDS[d.kind]) {
        const q = extraQuestion(d.kind, key, seeded(7));
        expect(q.id).toBe(extraItemId(d.kind, key));
        expect(extraKey(q.id)).toBe(key);
        expect(q.events.length).toBeGreaterThan(0);
        expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
        expect(q.options.some((o) => o.id === q.answer)).toBe(true);
        for (const o of q.options) expect(q.optionEvents[o.id].length).toBeGreaterThan(0);
        for (const e of q.events) {
          expect(e.midi).toBeGreaterThanOrEqual(24);
          expect(e.midi).toBeLessThanOrEqual(96);
          expect(e.dur).toBeGreaterThan(0);
        }
      }
    });
  }
  it('las opciones suenan distinto entre sí', () => {
    for (const d of EXTRA_DEFS) {
      const key = EXTRA_IDS[d.kind][0];
      const q = extraQuestion(d.kind, key, seeded(3));
      const firmas = q.options.map((o) => JSON.stringify(q.optionEvents[o.id]));
      expect(new Set(firmas).size, d.kind).toBe(firmas.length);
    }
  });
  it('los ítems nuevos están en el resumen y no se repiten ids', () => {
    const ids = ALL_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of EXTRA_DEFS) for (const k of EXTRA_IDS[d.kind]) expect(ids).toContain(extraItemId(d.kind, k));
  });
  it('los modos tienen ocho notas ascendentes y terminan en la octava', () => {
    const q = extraQuestion('mod', 'dorian', seeded(1));
    const horn = q.events.filter((e) => e.voice === 'horn').map((e) => e.midi);
    expect(horn[7] - horn[0]).toBe(12);
  });
  it('las inversiones tienen la nota más grave que corresponde', () => {
    for (let k = 0; k < 4; k++) {
      const q = extraQuestion('inv', String(k), seeded(5 + k));
      const a = q.events.filter((e) => e.start === 0).map((e) => e.midi);
      const root = Math.min(...extraQuestion('inv', '0', seeded(5 + k)).events.map((e) => e.midi));
      expect(a.length).toBe(4);
      expect(Math.min(...a) >= root).toBe(true);
    }
  });
});
