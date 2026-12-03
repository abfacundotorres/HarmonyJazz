import { describe, expect, it } from 'vitest';
import { aFrecuenciaDelModelo, MODELO_SR } from './modelo';

describe('audio para el modelo', () => {
  it('lleva 11 025 Hz a 22 050 Hz y conserva la duración', () => {
    const sr = 11025;
    const x = new Float32Array(sr * 2).map((_, i) => Math.sin((2 * Math.PI * 440 * i) / sr));
    const y = aFrecuenciaDelModelo(x, sr, 0, 2);
    expect(y.length).toBe(MODELO_SR * 2);
    // la senoide de 440 Hz sigue siendo la misma señal: cruces por cero en los mismos instantes
    const cruces = (v: Float32Array) => v.reduce((c, a, i) => (i > 0 && v[i - 1] < 0 && a >= 0 ? c + 1 : c), 0);
    expect(Math.abs(cruces(y) - cruces(x))).toBeLessThanOrEqual(2);
  });

  it('recorta el tramo pedido', () => {
    const sr = 11025;
    const y = aFrecuenciaDelModelo(new Float32Array(sr * 10), sr, 3, 5);
    expect(y.length).toBe(MODELO_SR * 2);
    expect(aFrecuenciaDelModelo(new Float32Array(100), sr, 5, 6)).toHaveLength(0);
  });
});
