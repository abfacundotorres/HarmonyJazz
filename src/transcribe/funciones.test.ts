import { describe, expect, it } from 'vitest';
import { funciones, tramosDeAcordes } from './funciones';
import type { Grid } from './grid';
import type { DetectedNote } from './pitch';

const G: Grid = { bpm: 120, offset: 0, beats: 4 }; // negra = 0,5 s; compás = 2 s
const nota = (midi: number, start: number, dur = 0.4): DetectedNote => ({ midi, start, end: start + dur, cents: 0, strength: 0.8 });
// concierto, lectura de concierto (semis 0): Dm7 | G7 | Cmaj7 Cmaj7
const FILAS = [
  { n: 1, texto: 'Dm7' },
  { n: 2, texto: 'G7' },
  { n: 3, texto: 'Cmaj7' },
];

describe('notas sobre los acordes', () => {
  it('arma los tramos de cada acorde sobre la grilla (también con dos acordes por compás)', () => {
    const t = tramosDeAcordes([{ n: 1, texto: 'Dm7 G7' }, { n: 2, texto: 'Cmaj7' }], G, 0);
    expect(t.map((x) => [x.start, x.end])).toEqual([[0, 1], [1, 2], [2, 4]]);
  });

  it('en lectura de Si♭ los acordes escritos se pasan a concierto', () => {
    const t = tramosDeAcordes([{ n: 1, texto: 'Em7' }], G, 2); // Em7 escrito = Dm7 de concierto
    expect(t[0].chord.root).toEqual({ letter: 1, acc: 0 });
  });

  it('dice el papel y el grado de cada nota: 3.ª y 7.ª, tensión, escala y cromática', () => {
    const tr = tramosDeAcordes(FILAS, G, 0);
    // sobre Dm7: F (b3), E (9), C# (cromática) ; sobre G7: B (3), F (b7)
    const r = funciones([nota(65, 0), nota(64, 0.5), nota(61, 1), nota(71, 2), nota(65, 2.5)], tr, G);
    expect(r.notas.map((n) => [n.grado, n.rol])).toEqual([
      ['♭3', 'chord'],
      ['9', 'tension'],
      ['7', 'chromatic'],
      ['3', 'chord'],
      ['♭7', 'chord'],
    ]);
    expect(r.notas[0].guia).toBe(true);
    expect(r.notas[3].guia).toBe(true);
    expect(r.notas[1].guia).toBe(false);
  });

  it('marca los tiempos fuertes (1 y 3) y resume cuántos son del acorde', () => {
    const tr = tramosDeAcordes(FILAS, G, 0);
    // tiempo 1 del compás 1: F (del acorde); tiempo 2: E (no cuenta como fuerte); tiempo 3: E (tensión, fuerte)
    const r = funciones([nota(65, 0), nota(64, 0.5), nota(64, 1)], tr, G);
    expect(r.notas.map((n) => n.fuerte)).toEqual([true, false, true]);
    expect(r.resumen.fuertes).toBe(2);
    expect(r.resumen.fuerteDelAcorde).toBeCloseTo(0.5);
  });

  it('una nota del acorde que viene, un tiempo antes del cambio, es una anticipación', () => {
    const tr = tramosDeAcordes(FILAS, G, 0);
    // B (3.ª de G7) en el último medio tiempo del compás de Dm7, donde B no es del Dm7
    const r = funciones([nota(71, 1.75)], tr, G);
    expect(r.notas[0]).toMatchObject({ anticipa: true, rol: 'chord', grado: '3', acorde: 'G7' });
    expect(r.resumen.anticipaciones).toBe(1);
  });

  it('cuenta cuántos cambios de acorde arrancan en 3.ª o 7.ª (guide tones)', () => {
    const tr = tramosDeAcordes(FILAS, G, 0);
    // Dm7 → F (b3), G7 → F (b7), Cmaj7 → G (5: no es guía)
    const r = funciones([nota(65, 0), nota(65, 2), nota(67, 4)], tr, G);
    expect(r.resumen.cambios).toEqual({ total: 3, guias: 2 });
  });

  it('las notas fuera de los acordes no se analizan', () => {
    const tr = tramosDeAcordes(FILAS, G, 0);
    const r = funciones([nota(60, 20)], tr, G);
    expect(r.notas).toEqual([]);
    expect(r.resumen.analizadas).toBe(0);
  });

  it('los grados más usados salen ordenados', () => {
    const tr = tramosDeAcordes([{ n: 1, texto: 'Cmaj7' }], G, 0);
    const r = funciones([nota(64, 0), nota(64, 0.5), nota(64, 1), nota(67, 1.5)], tr, G);
    expect(r.resumen.grados[0]).toEqual({ grado: '3', n: 3 });
  });
});
