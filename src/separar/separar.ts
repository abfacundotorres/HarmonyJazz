import { PISTA_IDS, type ExtraId, type PistaId, type Pista16, type Calidad, type InfoSeparacion, type Separado } from './mezcla';
import { maxSegundos, SR } from './limites';
import type { DelWorker } from './separar.worker';
import { correr, type Pedido } from './nucleo';

export { maxSegundos } from './limites';

export interface Solicitud {
  audio: Blob;
  /** El modelo de 4 o de 6 pistas. */
  modelo?: Blob;
  /** HTDemucs ft: los cuatro especialistas (uno por pista). */
  especialistas?: { pista: PistaId; blob: Blob }[];
  calidad?: Calidad;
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

/**
 * Separa el audio en cuatro pistas. El trabajo pesado corre en un Web Worker (la pantalla sigue respondiendo y «Cancelar» corta
 * de verdad); si el navegador no lo admite, se hace en el hilo principal como antes.
 */
export async function separar(p: Solicitud): Promise<Separado> {
  const aviso = p.progreso ?? (() => undefined);
  aviso({ fraccion: 0, texto: 'Decodificando el audio…' });
  const { l, r } = await decodificar(p.audio);
  if (p.cancelar?.aborted) throw new Error('Cancelado.');
  const desde = Math.max(0, Math.round((p.desde ?? 0) * SR));
  const hasta = Math.min(l.length, Math.round((p.hasta ?? l.length / SR) * SR));
  const largo = hasta - desde;
  if (largo < SR) throw new Error('El tramo a separar es muy corto.');
  const tope = maxSegundos((navigator as unknown as { deviceMemory?: number }).deviceMemory);
  if (largo > tope * SR) {
    throw new Error(`Se pueden separar hasta ${Math.round(tope / 60)} minutos de una vez en este aparato. Marcá un pasaje (tramo) más corto y volvé a probar.`);
  }
  const total = l.length;
  const pedido: Pedido = {
    modelo: p.modelo,
    especialistas: p.especialistas,
    l: l.slice(desde, hasta),
    r: r.slice(desde, hasta),
    base: new URL('ort/', document.baseURI).href,
    gpu: typeof navigator !== 'undefined' && 'gpu' in navigator,
    calidad: p.calidad ?? 'normal',
  };
  const pistas = Object.fromEntries(
    PISTA_IDS.map((id) => [id, { left: new Int16Array(largo), right: new Int16Array(largo) }]),
  ) as unknown as Separado['pistas'];
  const guardar = (a: number, t: Record<string, { left: Int16Array; right: Int16Array } | undefined>) => {
    for (const [id, x] of Object.entries(t)) {
      if (!x) continue;
      // guitarra y piano sólo existen con el modelo de 6 pistas: se crean al llegar la primera tanda
      const dest = (pistas[id as PistaId | ExtraId] ??= { left: new Int16Array(largo), right: new Int16Array(largo) } as Pista16);
      dest.left.set(x.left, a);
      dest.right.set(x.right, a);
    }
  };

  let info = await probarWorker(pedido, p, aviso, guardar);
  if (!info) {
    aviso({ fraccion: 0, texto: 'Cargando el motor de IA…' });
    const ort = await import('onnxruntime-web');
    info = await correr(ort as never, pedido, {
      tanda: (_k, a, t) => guardar(a, t),
      progreso: (fraccion, texto) => aviso({ fraccion, texto }),
      cancelado: () => !!p.cancelar?.aborted,
    });
  }
  return { sampleRate: SR, total, desde, pistas, info: info ?? undefined };
}

/** Intenta con el Web Worker. Devuelve null si no se pudo crear (y entonces se usa el hilo principal). */
async function probarWorker(
  pedido: Pedido,
  p: Solicitud,
  aviso: (i: { fraccion: number; texto: string }) => void,
  guardar: (a: number, t: Record<string, { left: Int16Array; right: Int16Array } | undefined>) => void,
): Promise<InfoSeparacion | null> {
  if (typeof Worker === 'undefined') return null;
  let w: Worker;
  try {
    const { default: SeparadorWorker } = await import('./separar.worker?worker');
    w = new SeparadorWorker();
  } catch {
    return null;
  }
  return new Promise<InfoSeparacion | null>((res, rej) => {
    let vivo = false; // ya contestó algo: si falla después, es un error de verdad
    const cerrar = () => {
      clearTimeout(espera);
      w.terminate();
      p.cancelar?.removeEventListener('abort', alCancelar);
    };
    const alCancelar = () => {
      cerrar();
      rej(new Error('Cancelado.'));
    };
    p.cancelar?.addEventListener('abort', alCancelar);
    w.onerror = () => {
      cerrar();
      if (vivo) rej(new Error('El proceso de separación se cortó.'));
      else res(null);
    };
    // primero se confirma que el worker arrancó: recién ahí se le pasa el audio (al pasarlo se pierde acá, y si no arrancó hace falta)
    const espera = setTimeout(() => {
      if (!vivo) {
        cerrar();
        res(null);
      }
    }, 15_000);
    w.onmessage = (e: MessageEvent<DelWorker>) => {
      const m = e.data;
      if (m.tipo === 'listo') {
        vivo = true;
        clearTimeout(espera);
        w.postMessage({ tipo: 'correr', pedido }, [pedido.l.buffer, pedido.r.buffer]);
      } else if (m.tipo === 'progreso') aviso({ fraccion: m.fraccion, texto: m.texto });
      else if (m.tipo === 'tanda') guardar(m.a, m.pistas);
      else if (m.tipo === 'fin') {
        cerrar();
        res(m.info);
      } else if (m.tipo === 'error') {
        cerrar();
        rej(new Error(m.mensaje));
      }
    };
    if (p.cancelar?.aborted) return alCancelar();
    w.postMessage({ tipo: 'hola' });
  });
}
