import { describe, expect, it } from 'vitest';
import type { Grid } from './grid';
import { analizar, dividirFrases, nombreValor } from './ideas';
import type { DetectedNote } from './pitch';

const nota = (midi: number, start: number, dur = 0.2): DetectedNote => ({ midi, start, end: start + dur, cents: 0, strength: 0.8 });
const G: Grid = { bpm: 120, offset: 0, beats: 4 }; // negra = 0,5 s

/** Notas con un ataque cada `paso` segundos. */
const linea = (midis: number[], t0 = 0, paso = 0.25) => midis.map((m, i) => nota(m, t0 + i * paso));

describe('ideas del solo', () => {
  it('con menos de dos notas no hay análisis', () => {
    expect(analizar([nota(60, 0)])).toBeNull();
  });

  it('separa las frases por los silencios', () => {
    const f = dividirFrases([...linea([60, 62, 64]), ...linea([67, 65, 64], 3)]);
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({ desde: 0, hasta: 2, contorno: 'asciende' });
    expect(f[1].contorno).toBe('desciende');
  });

  it('reconoce el contorno de arco y de valle', () => {
    expect(dividirFrases(linea([60, 64, 67, 62]))[0].contorno).toBe('arco');
    expect(dividirFrases(linea([67, 62, 60, 66]))[0].contorno).toBe('valle');
  });

  it('encuentra un motivo repetido aunque esté transpuesto', () => {
    // Do Mi Sol La (+4 +3 +2) dos veces, la segunda una cuarta arriba, separadas por silencio
    const a = analizar([...linea([60, 64, 67, 69]), ...linea([65, 69, 72, 74], 3)])!;
    expect(a.motivos).toHaveLength(1);
    expect(a.motivos[0].intervalos).toEqual([4, 3, 2]);
    expect(a.motivos[0].apariciones.map((x) => x.midi)).toEqual([60, 65]);
  });

  it('no toma por motivo una nota repetida ni una escala de pasos parejos', () => {
    expect(analizar(linea([60, 60, 60, 60, 60, 60, 60, 60]))!.motivos).toEqual([]);
    expect(analizar(linea([60, 62, 64, 66, 68, 70, 72, 74]))!.motivos).toEqual([]);
  });

  it('el motivo largo explica a los cortos que contiene', () => {
    const m = [60, 64, 62, 67, 65, 69, 66];
    const a = analizar([...linea(m), ...linea(m, 3), ...linea(m, 6)])!;
    expect(a.motivos[0].intervalos).toHaveLength(6);
    expect(a.motivos).toHaveLength(1);
  });

  it('mide los intervalos: pasos, terceras y saltos', () => {
    const a = analizar(linea([60, 62, 60, 63, 60, 67, 60]))!;
    expect(a.pasos.conjuntos + a.pasos.terceras + a.pasos.saltos).toBeCloseTo(1);
    expect(a.pasos.saltos).toBeCloseTo(2 / 6);
  });

  it('con grilla distingue ataques en el tiempo y a contratiempo', () => {
    const enTiempo = [0, 1, 2, 3].map((k) => nota(60 + k, k * 0.5));
    const contra = [0, 1, 2, 3].map((k) => nota(64 + k, k * 0.5 + 0.25));
    const a = analizar([...enTiempo, ...contra], G)!;
    expect(a.ritmo!.enTiempo).toBeCloseTo(0.5);
    expect(a.ritmo!.contratiempo).toBeCloseTo(0.5);
    expect(analizar(linea([60, 62, 64]))!.ritmo).toBeNull();
  });

  it('mide el swing: corcheas 2:1 dan razón ≈ 2 y parejas ≈ 1', () => {
    const tern: DetectedNote[] = [];
    const par: DetectedNote[] = [];
    for (let k = 0; k < 8; k++) {
      tern.push(nota(60, k * 0.5), nota(62, k * 0.5 + (0.5 * 2) / 3));
      par.push(nota(60, k * 0.5), nota(62, k * 0.5 + 0.25));
    }
    expect(analizar(tern, G)!.swing!.razon).toBeCloseTo(2, 1);
    expect(analizar(par, G)!.swing!.razon).toBeCloseTo(1, 1);
  });

  it('encuentra una célula rítmica repetida (negra, corchea, corchea)', () => {
    const notas: DetectedNote[] = [];
    // cuatro frases: negra, corchea, corchea, negra (el último ataque cierra la célula)
    for (let f = 0; f < 4; f++) {
      const t = f * 4;
      notas.push(nota(60, t), nota(62, t + 0.5), nota(64, t + 0.75), nota(65, t + 1));
    }
    const a = analizar(notas, G)!;
    expect(a.celulas.length).toBeGreaterThanOrEqual(1);
    expect(a.celulas[0].texto).toBe('negra · corchea · corchea');
    expect(a.celulas[0].apariciones).toHaveLength(4);
  });

  it('la densidad sube donde hay más notas', () => {
    const poca = [0, 1].map((k) => nota(60, k * 2));
    const mucha = linea([60, 62, 64, 65, 67, 65, 64, 62], 4, 0.25);
    const a = analizar([...poca, ...mucha], G)!;
    expect(a.densidad.length).toBeGreaterThan(1);
    expect(Math.max(...a.densidad.map((d) => d.porSegundo))).toBeGreaterThan(Math.min(...a.densidad.map((d) => d.porSegundo)));
  });

  it('da nombre a las figuras', () => {
    expect(nombreValor(0.5)).toBe('corchea');
    expect(nombreValor(1)).toBe('negra');
    expect(nombreValor(1.5)).toBe('negra con puntillo');
  });
});
