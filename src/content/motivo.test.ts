import { describe, expect, it } from 'vitest';
import type { MelNote } from '../exercises/generators';
import { parseChart } from '../theory/chart';
import { midi, midiToFreq, parsePitch } from '../theory/notes';
import { desarrollo, generarMotivo } from './motivo';

const chart = parseChart('Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7');
void midiToFreq;

/** Pone el motivo en `start` (corcheas), subido `sube` semitonos. */
const colocar = (notas: MelNote[], start: number, sube: number): MelNote[] =>
  notas.map((n) => ({ ...n, start: n.start + start, pitch: { ...n.pitch!, octave: n.pitch!.octave + Math.floor(sube / 12) } }));

describe('generarMotivo', () => {
  it('es determinista por semilla y siempre da entre 4 y 5 notas dentro del primer compás', () => {
    for (let s = 0; s < 40; s++) {
      const m = generarMotivo(chart, s)!;
      expect(m).toEqual(generarMotivo(chart, s));
      expect(m.notas.length).toBeGreaterThanOrEqual(4);
      expect(m.notas.length).toBeLessThanOrEqual(5);
      expect(m.notas.every((n) => n.start >= 0 && n.start + n.dur <= 8)).toBe(true);
      expect(m.intervalos).toHaveLength(m.notas.length - 1);
      const ms = m.notas.map((n) => midi(n.pitch!));
      expect(Math.min(...ms)).toBeGreaterThanOrEqual(52);
      expect(Math.max(...ms)).toBeLessThanOrEqual(84);
    }
  });
  it('las semillas distintas dan motivos distintos', () => {
    const a = new Set(Array.from({ length: 12 }, (_, s) => JSON.stringify(generarMotivo(chart, s)!.intervalos)));
    expect(a.size).toBeGreaterThan(2);
  });
  it('sin acordes no hay motivo', () => {
    expect(generarMotivo({ ...chart, chords: [] }, 1)).toBeNull();
  });
});

describe('desarrollo', () => {
  const motivo = generarMotivo(chart, 0)!;
  it('cuenta apariciones idénticas aunque estén en otra octava y en acordes distintos', () => {
    const tocado = [...colocar(motivo.notas, 0, 0), ...colocar(motivo.notas, 16, 12), ...colocar(motivo.notas, 32, 0)];
    const d = desarrollo(motivo, tocado, chart);
    expect(d.exactas).toBe(3);
    expect(d.acordes).toBeGreaterThanOrEqual(2);
    expect(d.logrado).toBe(true);
  });
  it('si sólo lo repetís sobre el mismo acorde, no alcanza', () => {
    const d = desarrollo(motivo, [...colocar(motivo.notas, 0, 0), ...colocar(motivo.notas, 4 + 8 - 8 + 0, 0).map((n) => ({ ...n, start: n.start + 3 }))], chart);
    expect(d.logrado).toBe(false);
  });
  it('una escala no cuenta como el motivo', () => {
    const escala: MelNote[] = ['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5'].map((p, i) => ({ start: i, dur: 1, pitch: parsePitch(p) }));
    expect(desarrollo(motivo, escala, chart).exactas).toBe(0);
  });
  it('sin notas no hay desarrollo', () => {
    expect(desarrollo(motivo, [], chart)).toEqual({ exactas: 0, variaciones: 0, acordes: 0, logrado: false });
  });
});
