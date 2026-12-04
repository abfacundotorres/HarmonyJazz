import { DemucsProcessor } from 'demucs-web';
import { describe, expect, it } from 'vitest';
import { PISTAS_MODELO, SEGMENTO, separarTrozo, type Ort, type Sesion } from './demucs';

class Tensor {
  constructor(
    public type: string,
    public data: Float32Array,
    public dims: number[],
  ) {}
}
const ort = { Tensor } as unknown as Ort;

/** Un «modelo» determinista con la forma de HTDemucs: cada pista es la entrada por un factor, más algo del espectrograma. */
const falso: Sesion = {
  inputNames: ['waveform', 'spec'],
  outputNames: ['time', 'freq'],
  async run(feeds) {
    const wf = (feeds.waveform as Tensor).data;
    const sp = (feeds.spec as Tensor).data;
    const time = new Float32Array(4 * 2 * SEGMENTO);
    for (let t = 0; t < 4; t++) for (let c = 0; c < 2; c++) for (let i = 0; i < SEGMENTO; i++) time[(t * 2 + c) * SEGMENTO + i] = wf[c * SEGMENTO + i] * (0.1 * (t + 1));
    const n = 2048 * 336;
    const freq = new Float32Array(4 * 4 * n);
    for (let t = 0; t < 4; t++) for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) freq[(t * 4 + c) * n + i] = sp[c * n + i] * 0.05 * (t + 1);
    return { time: new Tensor('float32', time, [1, 4, 2, SEGMENTO]), freq: new Tensor('float32', freq, [1, 4, 4, 2048, 336]) } as never;
  },
};

describe('HTDemucs propio', () => {
  it('da lo mismo que la librería de la que se adaptó', async () => {
    const n = 44100 * 14; // dos ventanas y pico
    const l = Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin(i * 0.02) + 0.1 * Math.sin(i * 0.37));
    const r = Float32Array.from({ length: n }, (_, i) => 0.25 * Math.sin(i * 0.031) + 0.1 * Math.cos(i * 0.21));
    const mio = await separarTrozo(ort, falso, l, r);
    const ref = new DemucsProcessor({ ort });
    (ref as unknown as { session: Sesion }).session = falso;
    const orig = await ref.separate(l, r);
    for (const id of PISTAS_MODELO) {
      let dif = 0;
      let pico = 0;
      for (let i = 0; i < n; i += 13) {
        dif = Math.max(dif, Math.abs(mio[id].left[i] - orig[id].left[i]), Math.abs(mio[id].right[i] - orig[id].right[i]));
        pico = Math.max(pico, Math.abs(orig[id].left[i]));
      }
      expect(pico, id).toBeGreaterThan(0.001);
      expect(dif, id).toBeLessThan(1e-4);
    }
  }, 120_000);
});
