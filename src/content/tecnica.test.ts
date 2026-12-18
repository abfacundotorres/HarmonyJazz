import { describe, expect, it } from 'vitest';
import { anotarRegistro, DESCANSO_SEG, flexLick, secuenciaGuiada, PATRONES_FLEX, resumenRegistro, rutina } from './tecnica';
import { lickInKey, parseLine } from './licks';
import { parseChart } from '../theory/chart';

describe('técnica', () => {
  it('cada patrón de flexibilidad llena justo sus compases y se lleva a las doce raíces', () => {
    for (const p of PATRONES_FLEX) {
      const notas = parseLine(p.line);
      const total = notas.reduce((a, n) => a + n.dur, 0);
      expect(total, p.id).toBe(parseChart(p.chart).bars * 8);
      for (const k of ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'B', 'E', 'A', 'D', 'G']) {
        const { notes } = lickInKey(flexLick(p), k, { low: 48, high: 88 });
        expect(notes.length).toBe(notas.length);
      }
    }
  });
  it('la rutina suma justo los minutos pedidos y ningún paso queda en cero', () => {
    for (const m of [5, 7, 10, 15, 20, 33, 60]) {
      const r = rutina(m);
      expect(r.reduce((a, p) => a + p.minutos, 0), `${m} min`).toBe(m);
      expect(Math.min(...r.map((p) => p.minutos))).toBeGreaterThanOrEqual(1);
    }
    expect(rutina(1).reduce((a, p) => a + p.minutos, 0)).toBe(5);
  });
  it('el registro guarda la más aguda del día y resume lo reciente', () => {
    let r = anotarRegistro([], 100, 77);
    r = anotarRegistro(r, 100, 74);
    r = anotarRegistro(r, 101, 79);
    r = anotarRegistro(r, 60, 84);
    expect(r.find((x) => x.day === 100)!.midi).toBe(77);
    expect(resumenRegistro(r, 101)).toEqual({ mejor: 84, reciente: 79 });
    expect(resumenRegistro([], 5)).toEqual({ mejor: null, reciente: null });
  });
});

describe('rutina guiada', () => {
  it('intercala descansos entre pasos y no los pone al principio ni al final', () => {
    const t = secuenciaGuiada(rutina(15));
    expect(t).toHaveLength(5 + 4);
    expect(t[0].descanso).toBe(false);
    expect(t[t.length - 1].descanso).toBe(false);
    expect(t.filter((x) => x.descanso).every((x) => x.segundos === DESCANSO_SEG)).toBe(true);
  });
  it('los pasos suman justo los minutos pedidos y los descansos van aparte', () => {
    const t = secuenciaGuiada(rutina(20));
    expect(t.filter((x) => !x.descanso).reduce((a, x) => a + x.segundos, 0)).toBe(20 * 60);
    expect(secuenciaGuiada(rutina(20), 0).every((x) => !x.descanso)).toBe(true);
  });
});
