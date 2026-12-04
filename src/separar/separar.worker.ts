/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web';
import type { InfoSeparacion } from './mezcla';
import { correr, type Pedido } from './nucleo';

/** Web Worker de la separación: así la pantalla no se traba durante los minutos que tarda. Mensajes: ver `separar.ts`. */
export type AlWorker = { tipo: 'hola' } | { tipo: 'correr'; pedido: Pedido };
export type DelWorker =
  | { tipo: 'listo' }
  | { tipo: 'progreso'; fraccion: number; texto: string }
  | { tipo: 'tanda'; k: number; a: number; pistas: Record<string, { left: Int16Array; right: Int16Array }> }
  | { tipo: 'fin'; info: InfoSeparacion }
  | { tipo: 'error'; mensaje: string };

const post = (m: DelWorker, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = (e: MessageEvent<AlWorker>) => {
  if (e.data.tipo === 'hola') return post({ tipo: 'listo' });
  if (e.data.tipo !== 'correr') return;
  correr(ort as never, e.data.pedido, {
    tanda: (k, a, pistas) => post({ tipo: 'tanda', k, a, pistas }, Object.values(pistas).flatMap((p) => [p.left.buffer, p.right.buffer])),
    progreso: (fraccion, texto) => post({ tipo: 'progreso', fraccion, texto }),
  })
    .then((info) => post({ tipo: 'fin', info }))
    .catch((err) => post({ tipo: 'error', mensaje: (err as Error).message || 'No se pudo separar.' }));
};
