import { freqToMidi } from '../theory/notes';
import { crearGrabadora } from './grabar';
import { detectPitchAmplio, MUESTRAS_AMPLIO, NoteTracker } from './yin';

export interface PitchFrame {
  /** Altura en concierto (MIDI fraccional) o null. */
  midi: number | null;
  freq: number | null;
  clarity: number;
  rms: number;
  /** Volumen de los últimos milisegundos (512 muestras): deja ver dónde empieza cada nota, aunque se repita la altura. */
  corto: number;
  time: number;
}

export interface MicListener {
  stop: () => void;
  /** Empieza a guardar el audio del micrófono (para volver a escuchar la toma). */
  startRecording: () => void;
  /** Termina y devuelve el audio grabado (null si no se estaba grabando o no hubo nada). */
  stopRecording: () => Promise<Blob | null>;
}

const CORTO = 512;
/**
 * Volumen de las últimas muestras. Los ceros exactos no cuentan: un micrófono siempre trae algo de ruido, así que son audio que se perdió (el
 * equipo no llegó a tiempo), y tomarlos por silencio partiría en dos una nota tenida. Si se perdió todo, vale lo de antes.
 */
export function volumen(buf: Float32Array, antes: number): number {
  let s = 0;
  let n = 0;
  for (let i = Math.max(0, buf.length - CORTO); i < buf.length; i++) if (buf[i] !== 0) {
    s += buf[i] * buf[i];
    n++;
  }
  return n < CORTO / 8 ? antes : Math.sqrt(s / n);
}

/**
 * Escucha el micrófono y llama a onFrame ~60 veces por segundo y a onNote en cada nota nueva.
 * Se desactivan cancelación de eco/ruido/AGC: deforman el timbre y la detección.
 */
export async function listen(
  onFrame: (f: PitchFrame) => void,
  /** midi = null cuando la nota termina. */
  onNote?: (midi: number | null, time: number) => void,
  opciones: {
    /** Volumen mínimo para considerar que hay sonido (se consulta en cada cuadro: puede cambiar con la sordina sin apagar el micrófono). */
    minRms?: () => number;
  } = {},
): Promise<MicListener> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = MUESTRAS_AMPLIO;
  src.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const tracker = new NoteTracker();
  let raf = 0;
  let stopped = false;
  let corto = 0;

  const tick = () => {
    if (stopped) return;
    analyser.getFloatTimeDomainData(buf);
    const r = detectPitchAmplio(buf, ctx.sampleRate, { minRms: opciones.minRms?.() });
    const now = performance.now();
    corto = volumen(buf, corto);
    const m = r && r.clarity > 0.85 ? freqToMidi(r.freq) : null;
    onFrame({ midi: m, freq: r?.freq ?? null, clarity: r?.clarity ?? 0, rms: r?.rms ?? 0, corto, time: now });
    const ev = tracker.push(m, now);
    if (ev.on !== undefined) onNote?.(ev.on, now);
    else if (ev.off) onNote?.(null, now);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  // grabación de audio: independiente de la detección de notas
  const grabadora = crearGrabadora(stream);

  return {
    startRecording: grabadora.empezar,
    stopRecording: grabadora.terminar,
    stop: () => {
      void grabadora.terminar();
      stopped = true;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
    },
  };
}
