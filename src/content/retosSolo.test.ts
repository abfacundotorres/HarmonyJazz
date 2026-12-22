import { describe, expect, it } from 'vitest';
import type { MelNote } from '../exercises/generators';
import { parseChart } from '../theory/chart';
import { parsePitch } from '../theory/notes';
import { evaluarToma, medir, mejorChorus, RETOS, retoActual, retoPorId } from './retosSolo';

const chart = parseChart('Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7');
const n = (start: number, dur: number, p: string): MelNote => ({ start, dur, pitch: parsePitch(p) });
const BAR = 8;
/** Una frase por compás, en el «y» del tiempo 1: dos notas, la segunda del acorde. */
const frasesCortas = (): MelNote[] => [
  n(0 * BAR + 1, 1, 'F4'), n(0 * BAR + 2, 2, 'A4'), // Dm7: 3.ª y 5.ª
  n(1 * BAR + 1, 1, 'B4'), n(1 * BAR + 2, 2, 'D5'), // G7
  n(2 * BAR + 1, 1, 'E4'), n(2 * BAR + 2, 2, 'G4'), // Cmaj7
  n(3 * BAR + 1, 1, 'C#5'), n(3 * BAR + 2, 2, 'E5'), // A7
  n(4 * BAR + 1, 1, 'F4'), n(4 * BAR + 2, 2, 'D4'),
  n(5 * BAR + 1, 1, 'F4'), n(5 * BAR + 2, 2, 'B4'),
];

describe('medir', () => {
  it('cuenta frases, inicios en contratiempo y finales en el acorde', () => {
    const m = medir(frasesCortas(), chart);
    expect(m.frases).toBe(6);
    expect(m.inicioContratiempo).toBe(100);
    expect(m.finalAcorde).toBe(100);
    expect(m.guide).toBeGreaterThanOrEqual(70);
    expect(m.acordesConNotas).toBe(6);
  });
  it('detecta aproximaciones cromáticas por semitono', () => {
    const notas = [n(0, 1, 'C#4'), n(1, 1, 'D4'), n(8, 1, 'F#4'), n(9, 1, 'G4'), n(16, 1, 'D#4'), n(17, 1, 'E4'), n(24, 1, 'G#4'), n(25, 1, 'A4')];
    expect(medir(notas, chart).aproximaciones).toBeGreaterThanOrEqual(3);
  });
  it('rango en semitonos y notas por acorde', () => {
    const m = medir([n(0, 2, 'D4'), n(2, 2, 'F4'), n(4, 2, 'D5'), n(8, 2, 'G4')], chart);
    expect(m.registro).toBe(12);
    expect(m.pocasNotas).toBe(100);
  });
  it('sin notas, todo en cero', () => {
    const m = medir([], chart);
    expect(m.notas).toBe(0);
    expect(m.frases).toBe(0);
  });
});

describe('retos', () => {
  it('ids únicos y cada reto tiene consigna', () => {
    expect(new Set(RETOS.map((r) => r.id)).size).toBe(RETOS.length);
    for (const r of RETOS) expect(r.consigna.length).toBeGreaterThan(20);
  });
  it('«frases con aire» no se cumple con una sola frase larga', () => {
    const larga = Array.from({ length: 30 }, (_, i) => n(i * 2, 2, i % 2 ? 'F4' : 'A4'));
    expect(retoPorId('respiro')!.evaluar(medir(larga, chart)).ok).toBe(false);
  });
  it('«empezar en el y» se cumple con frases que arrancan en contratiempo y no con las que arrancan en el pulso', () => {
    const ok = retoPorId('contratiempo')!.evaluar(medir(frasesCortas(), chart));
    expect(ok.ok).toBe(true);
    const enPulso = frasesCortas().map((x) => ({ ...x, start: x.start - 1 }));
    expect(retoPorId('contratiempo')!.evaluar(medir(enPulso, chart)).ok).toBe(false);
  });
  it('«cerrar en el acorde» falla si las frases terminan en notas de paso', () => {
    const afuera = [n(1, 1, 'E4'), n(2, 1, 'G4'), n(9, 1, 'A4'), n(10, 1, 'C5'), n(17, 1, 'D4'), n(18, 1, 'F4'), n(25, 1, 'B4'), n(26, 1, 'D5')];
    expect(retoPorId('final')!.evaluar(medir(afuera, chart)).ok).toBe(false);
  });
  it('retoActual pasa al siguiente sin logrados y termina en null', () => {
    expect(retoActual({})!.id).toBe(RETOS[0].id);
    expect(retoActual({ [RETOS[0].id]: 5 })!.id).toBe(RETOS[1].id);
    expect(retoActual(Object.fromEntries(RETOS.map((r) => [r.id, 1])))).toBeNull();
  });
  it('evaluarToma ignora coros con muy pocas notas y toma el que cumple', () => {
    const r = evaluarToma(retoPorId('contratiempo')!, [{ notes: [n(0, 1, 'D4')] }, { notes: frasesCortas() }], chart);
    expect(r?.ok).toBe(true);
    expect(r?.coro).toBe(1);
    expect(evaluarToma(retoPorId('contratiempo')!, [{ notes: [] }], chart)).toBeNull();
  });
  it('mejorChorus elige el de más notas', () => {
    expect(mejorChorus([{ notes: [n(0, 1, 'D4')] }, { notes: frasesCortas() }])!.length).toBe(frasesCortas().length);
    expect(mejorChorus([])).toBeNull();
  });
});
