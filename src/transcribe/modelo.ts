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

type BasicPitchModulo = typeof import('@spotify/basic-pitch');
let cargado: Promise<{ bp: BasicPitchModulo; modelo: InstanceType<BasicPitchModulo['BasicPitch']> }> | null = null;

/** Baja TensorFlow.js y el modelo una sola vez. Si falla, se puede volver a intentar. */
function cargar(base: string) {
  if (!cargado) {
    cargado = import('@spotify/basic-pitch')
      .then((bp) => ({ bp, modelo: new bp.BasicPitch(new URL('models/basic-pitch/model.json', base).href) }))
      .then(async (m) => {
        await m.modelo.model; // falla acá si el modelo no baja
        return m;
      });
    cargado.catch(() => (cargado = null));
  }
  return cargado;
}

/** Todas las notas del tramo (tiempos relativos al comienzo de `x`; sumales `desde` para el audio completo). */
export async function notasConModelo(x: Float32Array, base: string, desde = 0, progreso?: (p: number) => void): Promise<NotaPoli[]> {
  const { bp, modelo } = await cargar(base);
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];
  await modelo.evaluateModel(
    x,
    (f, o, c) => {
      for (const v of f) frames.push(v);
      for (const v of o) onsets.push(v);
      for (const v of c) contours.push(v);
    },
    (p) => progreso?.(p),
  );
  const notas = bp.noteFramesToTime(bp.addPitchBendsToNoteEvents(contours, bp.outputToNotesPoly(frames, onsets, 0.25, 0.25, 5)));
  return notas.map((n) => ({ start: desde + n.startTimeSeconds, end: desde + n.startTimeSeconds + n.durationSeconds, midi: n.pitchMidi, amp: n.amplitude }));
}
