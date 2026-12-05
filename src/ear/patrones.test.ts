import { describe, expect, it } from 'vitest';
import { ALL_ITEMS, PATRON_IDS, PATRONES, patronQuestion } from './core';

const lcg = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

describe('patrones de línea de oído', () => {
  it('cada pregunta lleva el acorde en el piano y la línea en la trompeta, y ofrece los cinco patrones', () => {
    for (const k of PATRON_IDS) {
      for (let s = 1; s <= 12; s++) {
        const q = patronQuestion(k, lcg(s));
        expect(q.answer).toBe(k);
        expect(q.options.map((o) => o.id)).toEqual(PATRON_IDS);
        const horn = q.events.filter((e) => e.voice === 'horn');
        const piano = q.events.filter((e) => e.voice === 'piano');
        expect(horn.length).toBeGreaterThanOrEqual(4);
        expect(piano.length).toBeGreaterThanOrEqual(3);
        for (const e of horn) {
          expect(e.midi).toBeGreaterThanOrEqual(50);
          expect(e.midi).toBeLessThanOrEqual(82);
          expect(e.start).toBeGreaterThan(0);
        }
        expect(q.chords).toHaveLength(1);
      }
    }
  });

  it('las opciones suenan sobre el mismo acorde: el piano es el mismo y la respuesta coincide con lo que suena', () => {
    const q = patronQuestion('cel', lcg(5));
    expect(q.optionEvents.cel).toEqual(q.events);
    const pianoDe = (k: string) => q.optionEvents[k].filter((e) => e.voice === 'piano').map((e) => e.midi);
    for (const k of PATRON_IDS) expect(pianoDe(k)).toEqual(pianoDe('cel'));
  });

  it('los patrones son distintos entre sí sobre un mismo acorde', () => {
    const q = patronQuestion('tri', lcg(3));
    const lineas = PATRON_IDS.map((k) => q.optionEvents[k].filter((e) => e.voice === 'horn').map((e) => e.midi).join(','));
    expect(new Set(lineas).size).toBe(PATRON_IDS.length);
  });

  it('entran en el resumen de aciertos', () => {
    expect(ALL_ITEMS.filter((i) => i.group === 'Patrones de línea')).toHaveLength(PATRONES.length);
  });
});
