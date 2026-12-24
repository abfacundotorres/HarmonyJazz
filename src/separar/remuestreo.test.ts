import { describe, expect, it } from 'vitest';
import { remuestreo } from './remuestreo';

const seno = (hz: number, sr: number, n: number) => Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * hz * i) / sr));
describe('remuestreo', () => {
  it('44,1 → 48 → 44,1 kHz devuelve lo mismo, sin correrse', () => {
    for (const hz of [60, 1000, 9000]) {
      const x = seno(hz, 44100, 44100);
      const ida = remuestreo(44100, 48000);
      const y = new Float32Array(ida.largo(x.length));
      ida.tramo(x, 0, y);
      expect(y.length).toBe(48000);
      const z = new Float32Array(x.length);
      remuestreo(48000, 44100).tramo(y, 0, z);
      let peor = 0;
      for (let i = 200; i < x.length - 200; i++) peor = Math.max(peor, Math.abs(z[i] - x[i]));
      expect(peor, `${hz} Hz`).toBeLessThan(0.002);
    }
  });
  it('por tramos da lo mismo que de una vez', () => {
    const x = seno(440, 44100, 9000);
    const r = remuestreo(44100, 48000);
    const todo = new Float32Array(r.largo(9000));
    r.tramo(x, 0, todo);
    const parte = new Float32Array(1000);
    r.tramo(x, 5000, parte);
    expect([...parte]).toEqual([...todo.subarray(5000, 6000)]);
  });
  it('a la misma frecuencia no cambia nada', () => {
    const y = new Float32Array(3);
    remuestreo(48000, 48000).tramo([1, 2, 3, 4], 2, y);
    expect([...y]).toEqual([3, 4, 0]);
  });
});
