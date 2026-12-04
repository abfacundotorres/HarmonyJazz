import { describe, expect, it } from 'vitest';
import { PISTA_IDS, type PistaId } from './mezcla';
import { SEGMENTO, type Ort, type Sesion } from './demucs/demucs';
import { calibrar, correr, escalaDe, residuoDb, type Pedido } from './nucleo';

class Tensor {
  constructor(
    public type: string,
    public data: Float32Array,
    public dims: number[],
  ) {}
}

/** Un «modelo» con la forma de HTDemucs: cada pista es la entrada por un factor (suman 1), y `k` puede depender de la entrada. */
function modelo(k: (wf: Float32Array) => number): Sesion {
  return {
    inputNames: ['waveform', 'spec'],
    outputNames: ['time', 'freq'],
    async run(feeds) {
      const wf = (feeds.waveform as Tensor).data;
      const g = k(wf);
      const time = new Float32Array(4 * 2 * SEGMENTO);
      for (let t = 0; t < 4; t++) for (let c = 0; c < 2; c++) for (let i = 0; i < SEGMENTO; i++) time[(t * 2 + c) * SEGMENTO + i] = wf[c * SEGMENTO + i] * g * (0.1 * (t + 1));
      return { time: new Tensor('float32', time, [1, 4, 2, SEGMENTO]), freq: new Tensor('float32', new Float32Array(4 * 4 * 2048 * 336), [1, 4, 4, 2048, 336]) } as never;
    },
  };
}
const desvio = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
const lineal = modelo(() => 1);
/** Se «satura» con entradas fuertes: sólo reconstruye bien si la entrada es chica. */
const saturado = modelo((wf) => (desvio(wf) > 0.5 ? 0.6 : 1));

const ort = (ses: Sesion) =>
  ({ Tensor, env: { wasm: {} }, InferenceSession: { create: async () => ses } }) as unknown as Parameters<typeof correr>[0];

const seno = (segundos: number, amp: number) => {
  const n = 44100 * segundos;
  const l = Float32Array.from({ length: n }, (_, i) => amp * (Math.sin(i * 0.02) + 0.5 * Math.sin(i * 0.37)));
  const r = Float32Array.from({ length: n }, (_, i) => amp * (Math.sin(i * 0.031) + 0.4 * Math.cos(i * 0.21)));
  return { l, r };
};

async function separarCon(ses: Sesion, calidad: 'normal' | 'alta' | 'maxima', l: Float32Array, r: Float32Array) {
  const pistas = Object.fromEntries(PISTA_IDS.map((id) => [id, new Int16Array(l.length)])) as Record<PistaId, Int16Array>;
  const info = await correr(ort(ses), { modelo: new Blob([new Uint8Array(4)]), l, r, base: 'x/', gpu: false, calidad } as Pedido, {
    tanda: (_k, a, p) => PISTA_IDS.forEach((id) => pistas[id].set(p[id].left, a)),
    progreso: () => undefined,
  });
  return { info, pistas };
}

describe('escala de entrada (como Demucs)', () => {
  it('media y desvío de la mezcla a mono', () => {
    const l = Float32Array.from([1, 3, 1, 3]);
    const r = Float32Array.from([1, 3, 1, 3]);
    const e = escalaDe(l, r);
    expect(e.media).toBeCloseTo(2, 6);
    expect(e.desvio).toBeCloseTo(1, 6);
  });
  it('un silencio no divide por cero', () => {
    expect(escalaDe(new Float32Array(10), new Float32Array(10)).desvio).toBeGreaterThan(0);
  });
  it('el error de reconstrucción es muy bajo si las pistas suman la mezcla', () => {
    const l = Float32Array.from([0.5, -0.2, 0.1]);
    const res = Object.fromEntries(PISTA_IDS.map((id) => [id, { left: l.map((v) => v / 4), right: l.map((v) => v / 4) }])) as never;
    expect(residuoDb(l, l, res)).toBeLessThan(-100);
  });
});

describe('calibración de la entrada', () => {
  it('con un modelo que ya anda bien con cualquier entrada se queda con la normalizada', async () => {
    const { l, r } = seno(9, 0.05);
    const c = await calibrar(ort(lineal) as unknown as Ort, lineal, l, r, escalaDe(l, r));
    expect(c?.uso).toBe('normalizada');
  }, 60_000);
  it('con un modelo que sólo anda con entradas chicas elige la cruda si la música es suave', async () => {
    const { l, r } = seno(9, 0.05);
    const c = await calibrar(ort(saturado) as unknown as Ort, saturado, l, r, escalaDe(l, r));
    expect(c?.uso).toBe('cruda');
    expect(c!.cruda).toBeLessThan(c!.normalizada);
  }, 60_000);
  it('con menos de 2 s de audio no calibra', async () => {
    const { l, r } = seno(1, 0.1);
    expect(await calibrar(ort(lineal) as unknown as Ort, lineal, l, r, escalaDe(l, r))).toBeNull();
  });
});

describe('escala con componente continua', () => {
  it('las cuatro pistas siguen sumando la mezcla aunque tenga una media distinta de cero', async () => {
    const { l, r } = seno(9, 0.2);
    for (let i = 0; i < l.length; i++) {
      l[i] += 0.1;
      r[i] += 0.1;
    }
    const { pistas } = await separarCon(lineal, 'normal', l, r);
    const i = Math.floor(l.length / 2);
    const suma = PISTA_IDS.reduce((a, id) => a + pistas[id][i] / 32768, 0);
    expect(suma).toBeCloseTo(l[i], 2);
  }, 60_000);
});

describe('calidades', () => {
  it('normal, alta y máxima dan lo mismo con un modelo lineal (la escala y las pasadas se deshacen bien)', async () => {
    const { l, r } = seno(9, 0.2);
    const base = await separarCon(lineal, 'normal', l, r);
    expect(base.info.entrada).toBe('normalizada');
    for (const q of ['alta', 'maxima'] as const) {
      const o = await separarCon(lineal, q, l, r);
      for (const id of PISTA_IDS) {
        let dif = 0;
        for (let i = 0; i < l.length; i += 7) dif = Math.max(dif, Math.abs(o.pistas[id][i] - base.pistas[id][i]));
        expect(dif, `${q} ${id}`).toBeLessThan(40); // sobre 32768
      }
      expect(o.info.calidad).toBe(q);
    }
    // las pistas suman la mezcla: cada una lleva su parte (0,1 / 0,2 / 0,3 / 0,4)
    const mitad = Math.floor(l.length / 2);
    expect(base.pistas.vocals[mitad] / base.pistas.drums[mitad]).toBeCloseTo(4, 1);
    expect(base.info.niveles.vocals).toBeGreaterThan(base.info.niveles.drums);
  }, 120_000);
});
