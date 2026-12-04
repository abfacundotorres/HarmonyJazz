import { describe, expect, it } from 'vitest';
import type { DetectedNote } from './pitch';
import { aplicar, estimarTonalidad, revisar } from './revision';

const n = (midi: number, start: number, dur = 0.25, strength = 0.8): DetectedNote => ({ midi, start, end: start + dur, cents: 0, strength });
/** Escala de Sol mayor subiendo y bajando (concierto), una nota cada 0,3 s. */
const sol = () => [67, 69, 71, 72, 74, 72, 71, 69, 67, 69, 71, 72].map((m, k) => n(m, k * 0.3));

describe('revisión de las notas detectadas', () => {
  it('estima la escala mayor que contiene la línea', () => {
    // sin Fa ni Fa♯ la línea cabe en Sol y en Do mayor: se aceptan las dos
    expect(estimarTonalidad(sol())?.tonicas).toEqual([0, 7]);
    const conFaSostenido = [67, 69, 71, 72, 74, 72, 71, 69, 66, 67].map((m, k) => n(m, k * 0.3));
    expect(estimarTonalidad(conFaSostenido)?.tonicas).toEqual([7]);
  });
  it('con pocas notas o notas que no calzan en ninguna escala no hay tonalidad', () => {
    expect(estimarTonalidad(sol().slice(0, 4))).toBeNull();
    expect(estimarTonalidad([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71].map((m, k) => n(m, k * 0.3)))).toBeNull();
  });
  it('una línea limpia no genera sugerencias', () => {
    expect(revisar(sol())).toEqual([]);
  });
  it('propone bajar una octava la nota aislada que salta de más', () => {
    const l = sol();
    l[4] = n(86, 4 * 0.3); // 74 + 12
    const s = revisar(l);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ tipo: 'octava', indice: 4, midi: 74 });
  });
  it('un salto de octava que se mantiene no se toca', () => {
    const l = [67, 69, 71, 72, 84, 86, 88, 84, 86, 88].map((m, k) => n(m, k * 0.3));
    expect(revisar(l).filter((x) => x.tipo === 'octava')).toEqual([]);
  });
  it('propone quitar la nota cortísima y floja', () => {
    const l = sol();
    l.splice(3, 0, n(70, 0.85, 0.03, 0.2));
    const s = revisar(l);
    expect(s.map((x) => x.tipo)).toEqual(['ruido']);
    expect(aplicar(l, s)).toHaveLength(sol().length);
  });
  it('propone unir la misma nota repetida con un huequito', () => {
    const l = [n(67, 0, 0.2), n(67, 0.23, 0.2), ...sol().slice(1).map((x) => ({ ...x, start: x.start + 0.5, end: x.end + 0.5 }))];
    const s = revisar(l);
    expect(s.map((x) => x.tipo)).toEqual(['union']);
    const r = aplicar(l, s);
    expect(r).toHaveLength(l.length - 1);
    expect(r[0].end).toBeCloseTo(0.43);
  });
  it('una nota corta y floja fuera de la escala se acerca a la más cercana de la escala', () => {
    const l = sol();
    l[2] = n(70, 0.6, 0.15, 0.4); // La♯ entre La y Si en Sol mayor
    const s = revisar(l).filter((x) => x.tipo === 'escala');
    expect(s).toHaveLength(1);
    expect([69, 71]).toContain(s[0].midi);
  });
  it('una nota fuera de la escala pero larga y fuerte (intencional) no se toca', () => {
    const l = sol();
    l[2] = n(70, 0.6, 0.4, 0.9);
    expect(revisar(l).filter((x) => x.tipo === 'escala')).toEqual([]);
  });
  it('aplicar una sola sugerencia deja el resto igual', () => {
    const l = sol();
    l[4] = n(86, 4 * 0.3);
    const r = aplicar(l, revisar(l));
    expect(r.map((x) => x.midi)).toEqual(sol().map((x) => x.midi));
  });
});
