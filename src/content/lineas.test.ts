import { describe, expect, it } from 'vitest';
import { KEY_ORDER } from '../state/progress';
import { LESSONS } from './lessons';
import { estadoPasos, PASOS, proximoPaso, TONALIDADES_FIRMES } from './lineas';

describe('camino de líneas', () => {
  it('cada paso es una lección que existe y no se repite', () => {
    const ids = PASOS.map((p) => p.lesson);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(LESSONS.some((l) => l.id === id), id).toBe(true);
  });

  it('arranca por las tríadas y sigue tríada + 1 y las células antes de los pares de tríadas', () => {
    const orden = PASOS.map((p) => p.lesson);
    expect(orden.slice(0, 3)).toEqual(['triadas-lineas', 'triada-mas-uno', 'celulas-1235']);
    expect(orden.indexOf('triad-pairs')).toBeGreaterThan(orden.indexOf('pentatonic'));
  });

  it('sin marcas, todo es nuevo y se sigue por el primer paso', () => {
    const e = estadoPasos({});
    expect(e.every((p) => p.estado === 'nuevo' && p.marcadas === 0)).toBe(true);
    expect(proximoPaso(e)?.lesson).toBe('triadas-lineas');
    expect(e[0].siguiente).toEqual({ ex: 0, key: KEY_ORDER[0] });
  });

  it('las marcas por tonalidad cuentan una vez por tonalidad aunque sean de distintos ejercicios', () => {
    const e = estadoPasos({ 'triadas-lineas:0': { C: 80, F: 80 }, 'triadas-lineas:1': { C: 90, G: 70 } });
    expect(e[0].marcadas).toBe(3);
    expect(e[0].estado).toBe('en-curso');
    expect(e[0].claves.C && e[0].claves.F && e[0].claves.G).toBe(true);
    expect(e[0].claves.D).toBe(false);
  });

  it('un ejercicio por las doce marcado en «todas» pone el paso en curso pero no suma tonalidades', () => {
    const e = estadoPasos({ 'triadas-lineas:1': { todas: 100 } });
    expect(e[0]).toMatchObject({ estado: 'en-curso', marcadas: 0, recorridos: 1 });
  });

  it('con nueve tonalidades el paso está firme y se sigue por el siguiente', () => {
    const m = Object.fromEntries(KEY_ORDER.slice(0, TONALIDADES_FIRMES).map((k) => [k, 80]));
    const e = estadoPasos({ 'triadas-lineas:0': m });
    expect(e[0].estado).toBe('firme');
    expect(proximoPaso(e)?.lesson).toBe('triada-mas-uno');
  });

  it('el siguiente ejercicio es el menos marcado y la tonalidad es la primera que falta', () => {
    const e = estadoPasos({ 'triadas-lineas:0': { [KEY_ORDER[0]]: 80, [KEY_ORDER[1]]: 80 }, 'triadas-lineas:1': { [KEY_ORDER[0]]: 80 } });
    expect(e[0].siguiente).toEqual({ ex: 2, key: KEY_ORDER[0] });
  });

  it('con todo firme no queda próximo paso', () => {
    const m = Object.fromEntries(KEY_ORDER.map((k) => [k, 80]));
    const todo = Object.fromEntries(PASOS.map((p) => [`${p.lesson}:0`, m]));
    expect(proximoPaso(estadoPasos(todo))).toBeNull();
  });
});

describe('ejercicio por acorde', () => {
  it('una tonalidad: cuatro compases del mismo acorde', async () => {
    const { cartaPorAcorde } = await import('./lineas');
    expect(cartaPorAcorde('m7', 'D')).toBe('Dm7 | Dm7 | Dm7 | Dm7');
    expect(cartaPorAcorde('7', 'Bb')).toBe('Bb7 | Bb7 | Bb7 | Bb7');
  });

  it('las doce: un compás por tonalidad, por el ciclo de cuartas', async () => {
    const { cartaPorAcorde } = await import('./lineas');
    const c = cartaPorAcorde('maj7', 'doce').split(' | ');
    expect(c).toHaveLength(12);
    expect(c.slice(0, 3)).toEqual(['Cmaj7', 'Fmaj7', 'Bbmaj7']);
  });

  it('todos los patrones y tipos generan una línea sin huecos sobre su carta', async () => {
    const { cartaPorAcorde, PATRONES_LIBRES, TIPOS_ACORDE } = await import('./lineas');
    const { parseChart } = await import('../theory/chart');
    const { generatorById } = await import('../exercises/generators');
    for (const p of PATRONES_LIBRES) {
      for (const t of TIPOS_ACORDE) {
        for (const raiz of ['C', 'F#', 'doce'] as const) {
          const chart = parseChart(cartaPorAcorde(t.id, raiz));
          const notes = generatorById(p).run(chart, { low: 55, high: 77 });
          const total = notes.reduce((a, n) => a + n.dur, 0);
          expect(total, `${p} ${t.id} ${raiz}`).toBe(chart.bars * 8);
        }
      }
    }
  });
});
