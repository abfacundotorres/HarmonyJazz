import { describe, expect, it } from 'vitest';
import { a16, aWav, mezclaAWav, mezclar, pistaAWav, PISTA_IDS, Separado, TODAS } from './mezcla';

const sep = (): Separado => {
  const mk = (v: number) => ({ left: a16(new Float32Array([v, v, v])), right: a16(new Float32Array([v, v, v])) });
  return { sampleRate: 44100, total: 5, desde: 1, pistas: { drums: mk(0.1), bass: mk(0.2), other: mk(0.3), vocals: mk(0.4) } };
};

describe('mezcla de pistas', () => {
  it('todas encendidas suman el original', () => {
    const m = mezclar(sep(), TODAS);
    expect(m.left[1]).toBeCloseTo(1, 3);
  });
  it('apagar una pista la quita; la parte no separada queda en silencio', () => {
    const m = mezclar(sep(), { ...TODAS, vocals: 0 });
    expect(m.left[1]).toBeCloseTo(0.6, 3);
    expect(m.left[0]).toBe(0);
    expect(m.left[4]).toBe(0);
  });
  it('si la suma pasa de 1 baja todo junto en vez de recortar', () => {
    const m = mezclar(sep(), { drums: 2, bass: 2, other: 2, vocals: 2 });
    expect(m.ganancia).toBeLessThan(1);
    expect(Math.max(...m.left)).toBeLessThanOrEqual(1);
  });
  it('con solista: todo encendido sigue sumando el original y «otros» pierde al solista', () => {
    const c = { ...sep(), solista: { datos: a16(new Float32Array([0.1, 0.1, 0.1])), instrumento: 'trompeta' } };
    expect(mezclar(c, TODAS).left[1]).toBeCloseTo(1, 3);
    const sinSol = mezclar(c, { ...TODAS, solista: 0 });
    expect(sinSol.left[1]).toBeCloseTo(0.9, 3);
    const soloSol = mezclar(c, { drums: 0, bass: 0, other: 0, vocals: 0, solista: 1 });
    expect(soloSol.left[1]).toBeCloseTo(0.1, 3);
  });
  it('todas apagadas dan silencio', () => {
    const m = mezclar(sep(), { drums: 0, bass: 0, other: 0, vocals: 0 });
    expect(Math.max(...m.left)).toBe(0);
    expect(PISTA_IDS).toHaveLength(4);
  });
  it('el WAV tiene el largo y el encabezado correctos', async () => {
    const b = aWav(new Float32Array([0, 0.5]), new Float32Array([0, -0.5]), 44100);
    expect(b.size).toBe(44 + 8);
    const v = new DataView(await b.arrayBuffer());
    expect(v.getInt16(48, true)).toBe(16384);
    expect(v.getInt16(50, true)).toBe(-16383);
  });
});

describe('WAV para llevar a otro aparato', () => {
  it('una pista sola o la mezcla salen sin el silencio de afuera del tramo', () => {
    expect(pistaAWav(sep(), 'bass')!.size).toBe(44 + 3 * 4);
    expect(mezclaAWav(sep(), TODAS).size).toBe(44 + 3 * 4);
  });
  it('sin solista o sin esa pista no hay archivo', () => {
    expect(pistaAWav(sep(), 'solista')).toBeNull();
    expect(pistaAWav(sep(), 'piano')).toBeNull();
  });
  it('«Otros» sale sin el solista si se lo sacó', () => {
    const c = { ...sep(), solista: { datos: a16(new Float32Array([0.1, 0.1, 0.1])), instrumento: 'trompeta' } };
    expect(pistaAWav(c, 'solista')!.size).toBe(44 + 3 * 4);
    expect(pistaAWav(c, 'other')!.size).toBe(44 + 3 * 4);
  });
});
