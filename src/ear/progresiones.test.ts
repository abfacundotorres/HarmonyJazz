import { describe, expect, it } from 'vitest';
import { ALL_ITEMS, PROG_IDS, PROGS, progQuestion } from './core';

const seq = (xs: number[]) => () => xs.shift() ?? 0;

describe('progresiones del oído', () => {
  it('cada progresión suena con el bajo en el grave y las demás notas del acorde encima', () => {
    for (const k of PROG_IDS) {
      const q = progQuestion(k, seq([0.5]));
      expect(q.answer).toBe(k);
      expect(q.options.map((o) => o.id)).toEqual(PROG_IDS);
      const porAcorde = PROGS[k].chords.length;
      const starts = [...new Set(q.events.map((e) => e.start))];
      expect(starts).toHaveLength(porAcorde);
      for (const t of starts) {
        const ev = q.events.filter((e) => e.start === t);
        const bajo = Math.min(...ev.map((e) => e.midi));
        expect(bajo).toBeGreaterThanOrEqual(36);
        expect(bajo).toBeLessThan(48);
        for (const e of ev) if (e.midi !== bajo) expect(e.midi).toBeGreaterThanOrEqual(55);
      }
    }
  });

  it('en Do, ii–V–I suena Dm7 G7 Cmaj7 y lo dice', () => {
    const q = progQuestion('iivI', () => 0); // tónica 0 = Do
    expect(q.chords).toEqual(['Dm7', 'G7', 'Cmaj7']);
    const bajos = [0, 1.7, 3.4].map((t) => Math.min(...q.events.filter((e) => e.start === t).map((e) => e.midi) ));
    expect(bajos.map((m) => m % 12)).toEqual([2, 7, 0]);
  });

  it('las opciones reproducen cada progresión en la misma tonalidad', () => {
    const q = progQuestion('IviiiV', () => 0.3);
    expect(q.optionEvents.IviiiV).toEqual(q.events);
    // la tónica es la del I de IviiiV: el primer bajo de iivI (un ii) queda un tono arriba
    const bajoI = Math.min(...q.optionEvents.IviiiV.filter((e) => e.start === 0).map((e) => e.midi));
    const bajoII = Math.min(...q.optionEvents.iivI.filter((e) => e.start === 0).map((e) => e.midi));
    expect((bajoII - bajoI + 12) % 12).toBe(2);
  });

  it('entran en el resumen de aciertos y en el repaso', () => {
    expect(ALL_ITEMS.filter((i) => i.group === 'Progresiones')).toHaveLength(PROG_IDS.length);
  });
});
