import { describe, expect, it } from 'vitest';
import { anotarRegistro, flexLick, PATRONES_FLEX, resumenRegistro, rutina } from './tecnica';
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
