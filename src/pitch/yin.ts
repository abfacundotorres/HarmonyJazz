/**
 * Detector de altura YIN (de Cheveigné & Kawahara, 2002), suficiente para trompeta:
 * rango de trabajo ~80 Hz – 1500 Hz (concierto E3 ≈ 165 Hz, techo D6 ≈ 1175 Hz). Los pedales y contrapedales (más graves que
 * la nota más baja normal) se detectan aparte con `detectPitchAmplio`.
 */
export interface PitchResult {
  freq: number;
  /** 0..1, 1 = periodicidad perfecta. */
  clarity: number;
  rms: number;
}

export function detectPitch(
  buf: Float32Array,
  sampleRate: number,
  { minFreq = 80, maxFreq = 1500, threshold = 0.12, minRms = 0.01 } = {},
): PitchResult | null {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < minRms) return null;

  const tauMin = Math.floor(sampleRate / maxFreq);
  const tauMax = Math.min(Math.floor(sampleRate / minFreq), Math.floor(buf.length / 2));
  const W = buf.length - tauMax;
  const d = new Float32Array(tauMax + 1);

  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // diferencia normalizada acumulada
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }

  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau === -1) return null;

  // interpolación parabólica
  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const a = cmnd[tau - 1];
    const b = cmnd[tau];
    const c = cmnd[tau + 1];
    const den = a + c - 2 * b;
    if (den !== 0) better = tau + (a - c) / (2 * den);
  }
  return { freq: sampleRate / better, clarity: 1 - cmnd[tau], rms };
}

/** Promedia de a `f` muestras (baja la frecuencia de muestreo y filtra lo agudo, que a las notas graves no les sirve). */
function bajarMuestreo(buf: Float32Array, f: number): Float32Array {
  if (f <= 1) return buf;
  const out = new Float32Array(Math.floor(buf.length / f));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let k = 0; k < f; k++) s += buf[i * f + k];
    out[i] = s / f;
  }
  return out;
}

/** Nota más baja que se detecta como nota normal, y límite de lo que se busca como grave (Hz). */
const NORMAL_MIN = 140;
const GRAVE_MAX = 400;
/** Volumen mínimo para aceptar un grave, y claridad de una nota normal a partir de la cual no se la cambia por un grave. */
const RMS_GRAVE = 0.01;
const CLARIDAD_NORMAL_LIMPIA = 0.95;
/** Con el micrófono: mínimo ~28 Hz (un contrapedal de Si♭ está en 29 Hz); hace falta tener mucho audio para ver dos períodos. */
export const MUESTRAS_AMPLIO = 8192;

/**
 * Detecta la altura en todo el rango de la trompeta, pedales y contrapedales incluidos. `buf` tiene que traer al menos `MUESTRAS_AMPLIO`
 * muestras (las últimas). Primero se mira como siempre (140 Hz en adelante, con las últimas 2048 muestras); aparte se busca una nota grave
 * (28–400 Hz) con el audio más largo y a menor frecuencia de muestreo. Una nota grave sólo cuenta si la normal no encontró nada o encontró
 * un múltiplo exacto de ella (el 2.º, 3.º o 4.º armónico de un pedal: la trompeta tiene muy fuertes los armónicos de los pedales).
 * El detector grave busca de lo corto a lo largo, así que una nota normal nunca se confunde con un pedal: el primer período que cierra gana.
 */
export function detectPitchAmplio(buf: Float32Array, sampleRate: number, { threshold = 0.12, minRms = 0.01 } = {}): PitchResult | null {
  const normal = detectPitch(buf.subarray(Math.max(0, buf.length - 2048)), sampleRate, { minFreq: NORMAL_MIN, maxFreq: 1400, threshold, minRms });
  if (buf.length < MUESTRAS_AMPLIO) return normal;
  const f = Math.max(1, Math.floor(sampleRate / 12000));
  // el volumen mínimo de una nota normal puede bajarse (sordina de práctica); el de un grave no: con poco volumen el zumbido de la red (50/60 Hz) parecería un pedal
  const grave = detectPitch(bajarMuestreo(buf.subarray(buf.length - MUESTRAS_AMPLIO), f), sampleRate / f, { minFreq: 28, maxFreq: GRAVE_MAX, threshold, minRms: Math.max(minRms, RMS_GRAVE) });
  if (!grave || grave.freq >= NORMAL_MIN || grave.clarity < 0.9) return normal;
  // una nota normal muy periódica es una nota normal: en un pedal real la nota «normal» no cierra su período (o cierra mal). Con el audio largo y una sordina que
  // modula (el wah del harmon) el detector grave puede ver una octava abajo; no se le hace caso si la nota normal es limpia.
  if (normal && normal.clarity >= CLARIDAD_NORMAL_LIMPIA) return normal;
  if (!normal) return grave;
  const k = normal.freq / grave.freq;
  // la normal es un armónico de la grave (2×, 3×…) con menos de 4 % de desvío: era un pedal
  return k >= 1.8 && Math.abs(k - Math.round(k)) < 0.04 * Math.round(k) ? grave : normal;
}

/**
 * Segmentador de notas: convierte un flujo de detecciones en eventos "nota nueva"
 * cuando una altura se mantiene estable unos milisegundos.
 */
export class NoteTracker {
  private candidate: number | null = null;
  private since = 0;
  private current: number | null = null;
  private silentSince = 0;

  constructor(private stableMs = 60, private releaseMs = 90) {}

  /** midi: altura detectada (concierto, fraccional) o null si no hay sonido. */
  push(midi: number | null, now: number): { on?: number; off?: boolean } {
    if (midi === null) {
      if (this.current !== null) {
        if (!this.silentSince) this.silentSince = now;
        if (now - this.silentSince > this.releaseMs) {
          this.current = null;
          this.candidate = null;
          return { off: true };
        }
      }
      return {};
    }
    this.silentSince = 0;
    const r = Math.round(midi);
    if (r !== this.candidate) {
      this.candidate = r;
      this.since = now;
      return {};
    }
    if (r !== this.current && now - this.since >= this.stableMs) {
      this.current = r;
      return { on: r };
    }
    return {};
  }
}
