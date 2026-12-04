/// <reference lib="webworker" />
import './modelo.global';
import * as bp from '@spotify/basic-pitch';
import * as tf from '@tensorflow/tfjs';
import type { NotaPoli } from './melodia';
import { calcularNotas, prepararModelo, type Cargado } from './modelo.nucleo';

/** Web Worker del modelo de notas (Basic Pitch): TensorFlow.js trabaja acá y la pantalla no se traba. Mensajes: ver `modelo.ts`. */
export type AlWorker = { tipo: 'hola' } | { tipo: 'correr'; url: string; x: Float32Array; desde: number };
export type DelWorker =
  | { tipo: 'listo' }
  | { tipo: 'progreso'; fraccion: number }
  | { tipo: 'fin'; notas: NotaPoli[]; motor: string }
  | { tipo: 'error'; mensaje: string };

const post = (m: DelWorker) => (self as unknown as Worker).postMessage(m);
let cargado: Promise<Cargado> | null = null;

self.onmessage = (e: MessageEvent<AlWorker>) => {
  const m = e.data;
  if (m.tipo === 'hola') return post({ tipo: 'listo' });
  if (m.tipo !== 'correr') return;
  cargado ??= prepararModelo(bp as never, m.url);
  cargado
    .then((c) => calcularNotas(c, m.x, m.desde, (fraccion) => post({ tipo: 'progreso', fraccion })))
    .then((notas) => post({ tipo: 'fin', notas, motor: tf.getBackend() }))
    .catch((err) => {
      cargado = null;
      post({ tipo: 'error', mensaje: (err as Error).message || 'No se pudo analizar con el modelo.' });
    });
};
