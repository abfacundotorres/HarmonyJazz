import type { NotaPoli } from './melodia';

/**
 * Transcripción polifónica con Basic Pitch (Spotify, Apache-2.0): un modelo chico (~0,9 MB) que corre en el navegador
 * con TensorFlow.js. Se carga recién al usarlo (import dinámico): nada de esto pesa hasta que se pide. Devuelve TODAS las
 * notas que oye; elegir al solista es trabajo de `melodia.ts`.
 */
export const MODELO_SR = 22050;

/** Audio mono de [t0, t1] llevado a 22 050 Hz (lo que pide el modelo) por interpolación lineal. */
export function aFrecuenciaDelModelo(mono: Float32Array, sr: number, t0: number, t1: number): Float32Array {
  const a = Math.max(0, Math.floor(t0 * sr));
  const b = Math.min(mono.length, Math.ceil(t1 * sr));
  const n = Math.max(0, Math.floor(((b - a) / sr) * MODELO_SR));
  const out = new Float32Array(n);
  const k = sr / MODELO_SR;
  for (let i = 0; i < n; i++) {
    const p = a + i * k;
    const j = Math.floor(p);
    const f = p - j;
    out[i] = (mono[j] ?? 0) * (1 - f) + (mono[j + 1] ?? mono[j] ?? 0) * f;
  }
  return out;
}

type DelWorker = import('./modelo.worker').DelWorker;
type Cargado = import('./modelo.nucleo').Cargado;

let enHilo: Promise<Cargado> | null = null;
let trabajador: Worker | null = null;
let reposo: ReturnType<typeof setTimeout> | undefined;
/** Si el navegador no puede con el worker, se recuerda para no volver a probar. */
let sinWorker = false;

const urlModelo = (base: string) => new URL('models/basic-pitch/model.json', base).href;

/** El worker se cierra a los 2 minutos sin uso (el modelo y TensorFlow.js ocupan memoria). */
function dejarEnReposo() {
  clearTimeout(reposo);
  reposo = setTimeout(() => {
    trabajador?.terminate();
    trabajador = null;
  }, 120_000);
}

async function crearWorker(): Promise<Worker | null> {
  if (trabajador) return trabajador;
  if (sinWorker || typeof Worker === 'undefined') return null;
  try {
    const { default: ModeloWorker } = await import('./modelo.worker?worker');
    const w = new ModeloWorker();
    const ok = await new Promise<boolean>((res) => {
      const t = setTimeout(() => res(false), 15_000);
      w.onmessage = (e: MessageEvent<DelWorker>) => {
        if (e.data.tipo === 'listo') {
          clearTimeout(t);
          res(true);
        }
      };
      w.onerror = () => {
        clearTimeout(t);
        res(false);
      };
      w.postMessage({ tipo: 'hola' });
    });
    if (!ok) {
      w.terminate();
      sinWorker = true;
      return null;
    }
    trabajador = w;
    return w;
  } catch {
    sinWorker = true;
    return null;
  }
}

/**
 * Todas las notas del tramo (tiempos relativos al comienzo de `x`; sumales `desde` para el audio completo). Corre en un Web Worker
 * (si el navegador no lo admite, en el hilo principal) y se puede cortar con `cancelar`.
 */
export async function notasConModelo(
  x: Float32Array,
  base: string,
  desde = 0,
  progreso?: (p: number) => void,
  cancelar?: AbortSignal,
  motor?: (nombre: string) => void,
): Promise<NotaPoli[]> {
  const w = await crearWorker();
  if (cancelar?.aborted) throw new Error('Cancelado.');
  if (w) {
    clearTimeout(reposo);
    return new Promise<NotaPoli[]>((res, rej) => {
      const fin = () => {
        cancelar?.removeEventListener('abort', alCancelar);
        w.onmessage = null;
        w.onerror = null;
      };
      const alCancelar = () => {
        fin();
        w.terminate();
        trabajador = null;
        rej(new Error('Cancelado.'));
      };
      cancelar?.addEventListener('abort', alCancelar);
      w.onerror = () => {
        fin();
        w.terminate();
        trabajador = null;
        rej(new Error('El proceso de análisis se cortó.'));
      };
      w.onmessage = (e: MessageEvent<DelWorker>) => {
        const m = e.data;
        if (m.tipo === 'progreso') progreso?.(m.fraccion);
        else if (m.tipo === 'fin') {
          fin();
          dejarEnReposo();
          motor?.(m.motor);
          res(m.notas);
        } else if (m.tipo === 'error') {
          fin();
          dejarEnReposo();
          rej(new Error(m.mensaje));
        }
      };
      w.postMessage({ tipo: 'correr', url: urlModelo(base), x, desde }, [x.buffer]);
    });
  }
  // respaldo: en el hilo principal (como antes)
  const { prepararModelo, calcularNotas } = await import('./modelo.nucleo');
  if (!enHilo) {
    enHilo = import('@spotify/basic-pitch').then((bp) => prepararModelo(bp, urlModelo(base)));
    enHilo.catch(() => (enHilo = null));
  }
  return calcularNotas(await enHilo, x, desde, progreso);
}
