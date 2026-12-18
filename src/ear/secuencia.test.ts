import { describe, expect, it } from 'vitest';
import { CHORD_SETS } from './core';
import { corregirSecuencia, LARGO_SECUENCIA, secuenciaAcordes } from './secuencia';

const rngDe = (semilla: number) => () => {
  semilla = (semilla * 1664525 + 1013904223) % 4294967296;
  return semilla / 4294967296;
};

describe('cuatro acordes seguidos', () => {
  it('arma cuatro acordes del conjunto elegido, sin repetir la calidad dos veces seguidas', () => {
    for (let s = 1; s < 60; s++) {
      for (const set of ['triads', 'sevenths'] as const) {
        const q = secuenciaAcordes(set, rngDe(s));
        expect(q.calidades).toHaveLength(LARGO_SECUENCIA);
        for (const c of q.calidades) expect(CHORD_SETS[set]).toContain(c);
        for (let i = 1; i < q.calidades.length; i++) expect(q.calidades[i]).not.toBe(q.calidades[i - 1]);
        expect(q.opciones.map((o) => o.id)).toEqual(CHORD_SETS[set]);
      }
    }
  });
  it('los acordes suenan uno después de otro, en el registro del piano', () => {
    const q = secuenciaAcordes('sevenths', rngDe(7));
    expect(q.events.length).toBe(LARGO_SECUENCIA * 4);
    const inicios = [...new Set(q.events.map((e) => e.start))];
    expect(inicios).toHaveLength(LARGO_SECUENCIA);
    expect(Math.min(...q.events.map((e) => e.midi))).toBeGreaterThanOrEqual(48);
    expect(Math.max(...q.events.map((e) => e.midi))).toBeLessThanOrEqual(59 + 11);
  });
  it('corrige acorde por acorde y devuelve los ítems para las estadísticas', () => {
    const q = secuenciaAcordes('sevenths', rngDe(3));
    const r = corregirSecuencia(q, [q.calidades[0], 'otra', q.calidades[2], undefined]);
    expect(r.ok).toEqual([true, false, true, false]);
    expect(r.aciertos).toBe(2);
    expect(r.items[0]).toEqual({ id: `c:block:${q.calidades[0]}`, right: true });
  });
});
