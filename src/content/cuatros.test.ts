import { describe, expect, it } from 'vitest';
import type { MelNote } from '../exercises/generators';
import { parseChart } from '../theory/chart';
import { analyzePc } from '../theory/chords';
import { midi, mod, parsePitch } from '../theory/notes';
import { chordAt } from '../theory/chart';
import { evaluarCuatros, generarCuatros, turnoDeLaApp, turnos } from './cuatros';

const chart = parseChart('Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7');
const n = (start: number, dur: number, p: string): MelNote => ({ start, dur, pitch: parsePitch(p) });

describe('turnos', () => {
  it('alternan de a cuatro compases empezando por la app', () => {
    expect(turnos(chart)).toEqual([[0, 3, true], [4, 7, false], [8, 11, true], [12, 15, false]]);
    expect(turnoDeLaApp(3)).toBe(true);
    expect(turnoDeLaApp(4)).toBe(false);
  });
  it('un tema de 12 compases tiene tres turnos', () => {
    expect(turnos(parseChart('C7 | F7 | C7 | C7 | F7 | F7 | C7 | C7 | G7 | F7 | C7 | G7')).length).toBe(3);
  });
});

describe('generarCuatros', () => {
  const m = generarCuatros(chart, 3);
  it('sólo toca en los compases de la app y deja el resto en silencio', () => {
    expect(m.length).toBeGreaterThan(10);
    for (const x of m) expect(turnoDeLaApp(Math.floor(x.start / 8))).toBe(true);
  });
  it('es determinista y cambia con la semilla', () => {
    expect(generarCuatros(chart, 3)).toEqual(m);
    expect(JSON.stringify(generarCuatros(chart, 4))).not.toBe(JSON.stringify(m));
  });
  it('todas las notas están en un registro cómodo y dentro de la escala o el acorde', () => {
    for (const x of m) {
      const mm = midi(x.pitch!);
      expect(mm).toBeGreaterThanOrEqual(53);
      expect(mm).toBeLessThanOrEqual(81);
      const cc = chordAt(chart, x.start)!;
      expect(analyzePc(cc.chord, mod(mm, 12)).role).not.toBe('chromatic');
    }
  });
  it('cada frase arranca en un guide tone y el compás nunca se pasa de largo', () => {
    for (let b = 0; b < chart.bars; b++) {
      if (!turnoDeLaApp(b)) continue;
      const del = m.filter((x) => Math.floor(x.start / 8) === b);
      expect(del.length).toBeGreaterThanOrEqual(3);
      const cc = chordAt(chart, b * 8)!;
      expect(analyzePc(cc.chord, mod(midi(del[0].pitch!), 12)).guide).toBe(true);
      expect(del.every((x) => x.start + x.dur <= (b + 1) * 8)).toBe(true);
    }
  });
  it('la última frase de cada turno cierra en una nota del acorde', () => {
    for (const b of [3, 11]) {
      const del = m.filter((x) => Math.floor(x.start / 8) === b);
      const cc = chordAt(chart, b * 8)!;
      expect(analyzePc(cc.chord, mod(midi(del[del.length - 1].pitch!), 12)).role).toBe('chord');
    }
  });
});

describe('evaluarCuatros', () => {
  // respuesta: frases de 4 notas por compás en los turnos tuyos, arrancando en el guide tone y cerrando en el acorde
  const respuesta = (): MelNote[] => {
    const notas: MelNote[] = [];
    const por: Record<number, string[]> = { 4: ['F4', 'G4', 'A4', 'D5'], 5: ['B4', 'C5', 'D5', 'G4'], 6: ['E4', 'F4', 'G4', 'E4'], 7: ['E4', 'G4', 'B4', 'G4'], 12: ['F4', 'G4', 'A4', 'D5'], 13: ['B4', 'C5', 'D5', 'G4'], 14: ['E4', 'F4', 'G4', 'E4'], 15: ['E4', 'G4', 'B4', 'G4'] };
    for (const [b, ps] of Object.entries(por)) ps.forEach((p, i) => notas.push(n(Number(b) * 8 + 1 + i, 1, p)));
    return notas;
  };
  it('contestar sólo en tus turnos y apoyar en los acordes logra el reto', () => {
    const r = evaluarCuatros(chart, respuesta());
    expect(r.respondidos).toBe(2);
    expect(r.pisadas).toBe(0);
    expect(r.logrado).toBe(true);
  });
  it('tocar encima de los compases de la app no lo logra y lo dice', () => {
    const encima = [...respuesta(), ...Array.from({ length: 12 }, (_, i) => n(i + 1, 1, 'D4'))];
    const r = evaluarCuatros(chart, encima);
    expect(r.pisadas).toBe(12);
    expect(r.logrado).toBe(false);
    expect(r.detalle).toMatch(/encima de la app/);
  });
  it('no contestar un turno baja el logro', () => {
    const r = evaluarCuatros(chart, respuesta().filter((x) => x.start < 96));
    expect(r.respondidos).toBe(1);
    expect(r.logrado).toBe(false);
  });
  it('sin notas no hay logro ni errores', () => {
    const r = evaluarCuatros(chart, []);
    expect(r.logrado).toBe(false);
    expect(r.respondidos).toBe(0);
  });
});

describe('turnos de ocho compases', () => {
  it('alternan de a ocho', () => {
    expect(turnos(chart, 8)).toEqual([[0, 7, true], [8, 15, false]]);
    expect(turnoDeLaApp(7, 8)).toBe(true);
    expect(turnoDeLaApp(8, 8)).toBe(false);
  });
  it('la app sólo toca en sus ocho compases y cierra la frase en el último', () => {
    const m = generarCuatros(chart, 2, 8);
    for (const x of m) expect(Math.floor(x.start / 8)).toBeLessThan(8);
    expect(m.some((x) => Math.floor(x.start / 8) === 7)).toBe(true);
    expect(m.some((x) => Math.floor(x.start / 8) >= 8)).toBe(false);
  });
  it('evalúa contra turnos de ocho', () => {
    const tuyas: MelNote[] = [];
    for (let b = 8; b < 16; b++) ['F4', 'G4', 'A4', 'D5'].forEach((p, i) => tuyas.push(n(b * 8 + 1 + i, 1, p)));
    const r = evaluarCuatros(chart, tuyas, 8);
    expect(r.turnosTuyos).toBe(1);
    expect(r.respondidos).toBe(1);
    expect(r.pisadas).toBe(0);
  });
});
