import { PISTA_IDS, a16, type Pista16, type PistaId } from './mezcla';
import { SAMPLE_RATE, separarTrozo, type Ort, type Sesion } from './demucs/demucs';

/** Se separa en tandas de un minuto (con 2 s de margen a cada lado) para no tener cuatro pistas en coma flotante de todo el disco. */
export const TANDA = 60 * SAMPLE_RATE;
export const MARGEN = 2 * SAMPLE_RATE;

export interface Pedido {
  /** El modelo (.onnx). */
  modelo: Blob;
  /** El audio a separar (44,1 kHz). */
  l: Float32Array;
  r: Float32Array;
  /** Dónde están los archivos del motor (ruta absoluta, termina en «/»). */
  base: string;
  /** ¿Probar WebGPU antes que wasm? */
  gpu: boolean;
}

export interface Salida {
  /** Una tanda lista: muestras [a, a + largo) del trozo. */
  tanda(k: number, a: number, pistas: Record<PistaId, Pista16>): void;
  progreso(fraccion: number, texto: string): void;
  cancelado?(): boolean;
}

interface OrtCompleto extends Ort {
  env: { wasm: { wasmPaths?: unknown; numThreads?: number } };
  InferenceSession: { create(buf: ArrayBuffer, opt: Record<string, unknown>): Promise<Sesion> };
}

/** Todo el trabajo pesado: cargar el modelo y separar por tandas. Corre en un Web Worker (o en el hilo principal si no hay). */
export async function correr(ort: OrtCompleto, p: Pedido, s: Salida): Promise<{ proveedor: string; segundos: number }> {
  const t0 = Date.now();
  ort.env.wasm.wasmPaths = { mjs: `${p.base}ort-wasm-simd-threaded.jsep.mjs`, wasm: `${p.base}ort-wasm-simd-threaded.jsep.wasm` };
  s.progreso(0, 'Preparando el modelo (la primera vez tarda)…');
  const buf = await p.modelo.arrayBuffer();
  const sesion = await ort.InferenceSession.create(buf, { executionProviders: p.gpu ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'basic' });
  const largo = p.l.length;
  const tandas = Math.ceil(largo / TANDA);
  for (let k = 0; k < tandas; k++) {
    if (s.cancelado?.()) throw new Error('Cancelado.');
    const a = k * TANDA;
    const b = Math.min(largo, a + TANDA);
    const ia = Math.max(0, a - MARGEN);
    const ib = Math.min(largo, b + MARGEN);
    const res = await separarTrozo(ort, sesion, p.l.subarray(ia, ib), p.r.subarray(ia, ib), {
      ventana: (h, n) => s.progreso((k + h / n) / tandas, `Separando… tanda ${k + 1} de ${tandas}`),
    });
    const pistas = {} as Record<PistaId, Pista16>;
    for (const id of PISTA_IDS) {
      pistas[id] = { left: a16(res[id].left.subarray(a - ia, b - ia)), right: a16(res[id].right.subarray(a - ia, b - ia)) };
    }
    s.tanda(k, a, pistas);
    // en el hilo principal esto deja respirar a la pantalla entre tandas
    await new Promise((r) => setTimeout(r, 0));
  }
  return { proveedor: p.gpu ? 'webgpu o wasm' : 'wasm', segundos: (Date.now() - t0) / 1000 };
}
