import { a16, PISTA_IDS, type PistaId, type Separado } from './mezcla';

const SR = 44100;
/** Se separa en tandas de un minuto (con 2 s de margen a cada lado) para no tener cuatro pistas en coma flotante de todo el disco. */
const TANDA = 60 * SR;
const MARGEN = 2 * SR;

/** Lo máximo que se separa de una vez: las pistas se guardan en 16 bits (~0,7 MB por segundo). */
export function maxSegundos(deviceMemory?: number): number {
  return deviceMemory && deviceMemory <= 4 ? 4 * 60 : 8 * 60;
}

export interface Pedido {
  audio: Blob;
  modelo: Blob;
  /** Tramo a separar, en segundos (sin tramo, todo el audio). */
  desde?: number;
  hasta?: number;
  progreso?: (info: { fraccion: number; texto: string }) => void;
  cancelar?: AbortSignal;
}

async function decodificar(blob: Blob): Promise<{ l: Float32Array; r: Float32Array }> {
  const ctx = new OfflineAudioContext(2, 1, SR);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const l = buf.getChannelData(0);
  return { l, r: buf.numberOfChannels > 1 ? buf.getChannelData(1) : l };
}

export async function separar(p: Pedido): Promise<Separado> {
  const aviso = p.progreso ?? (() => undefined);
  aviso({ fraccion: 0, texto: 'Decodificando el audio…' });
  const { l, r } = await decodificar(p.audio);
  const desde = Math.max(0, Math.round((p.desde ?? 0) * SR));
  const hasta = Math.min(l.length, Math.round((p.hasta ?? l.length / SR) * SR));
  const largo = hasta - desde;
  if (largo < SR) throw new Error('El tramo a separar es muy corto.');
  const tope = maxSegundos((navigator as unknown as { deviceMemory?: number }).deviceMemory);
  if (largo > tope * SR) {
    throw new Error(`Se pueden separar hasta ${Math.round(tope / 60)} minutos de una vez en este aparato. Marcá un pasaje (tramo) más corto y volvé a probar.`);
  }

  aviso({ fraccion: 0, texto: 'Cargando el motor de IA…' });
  const ort = await import('onnxruntime-web');
  const base = new URL('ort/', document.baseURI).href;
  ort.env.wasm.wasmPaths = { mjs: `${base}ort-wasm-simd-threaded.jsep.mjs`, wasm: `${base}ort-wasm-simd-threaded.jsep.wasm` };
  const { DemucsProcessor } = await import('demucs-web');
  const gpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const proc = new DemucsProcessor({ ort, sessionOptions: { executionProviders: gpu ? ['webgpu', 'wasm'] : ['wasm'] } });
  aviso({ fraccion: 0, texto: 'Preparando el modelo (la primera vez tarda)…' });
  await proc.loadModel(await p.modelo.arrayBuffer());

  const pistas = Object.fromEntries(
    PISTA_IDS.map((id) => [id, { left: new Int16Array(largo), right: new Int16Array(largo) }]),
  ) as unknown as Separado['pistas'];
  const tandas = Math.ceil(largo / TANDA);
  for (let k = 0; k < tandas; k++) {
    if (p.cancelar?.aborted) throw new Error('Cancelado.');
    const a = k * TANDA;
    const b = Math.min(largo, a + TANDA);
    const ia = Math.max(0, a - MARGEN);
    const ib = Math.min(largo, b + MARGEN);
    const res = await proc.separate(l.slice(desde + ia, desde + ib), r.slice(desde + ia, desde + ib));
    for (const id of PISTA_IDS as PistaId[]) {
      pistas[id].left.set(a16(res[id].left.subarray(a - ia, b - ia)), a);
      pistas[id].right.set(a16(res[id].right.subarray(a - ia, b - ia)), a);
    }
    aviso({ fraccion: (k + 1) / tandas, texto: `Separando… ${k + 1} de ${tandas}` });
    await new Promise((res2) => setTimeout(res2, 0));
  }
  return { sampleRate: SR, total: l.length, desde, pistas };
}
