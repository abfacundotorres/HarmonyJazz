/** Pistas que separa el modelo (HTDemucs de 4 pistas) y la mezcla que el usuario arma con ellas. */
export const PISTAS = [
  { id: 'drums', label: 'Batería', ayuda: 'Platillos, bombo y caja.' },
  { id: 'bass', label: 'Bajo', ayuda: 'Contrabajo o bajo eléctrico.' },
  { id: 'other', label: 'Otros', ayuda: 'Piano, guitarra y, en la mayoría de los discos de jazz, también los vientos (trompeta, saxo).' },
  { id: 'vocals', label: 'Voz', ayuda: 'Voz. Un viento muy cantado a veces cae acá en vez de en «Otros».' },
] as const;

export type PistaId = (typeof PISTAS)[number]['id'];
export const PISTA_IDS: PistaId[] = PISTAS.map((p) => p.id);

/** Sólo con el modelo de 6 pistas: «Otros» queda sin el piano y la guitarra. */
export const PISTAS_EXTRA = [
  { id: 'guitar', label: 'Guitarra', ayuda: 'Guitarra (sólo con el modelo de 6 pistas).' },
  { id: 'piano', label: 'Piano', ayuda: 'Piano (sólo con el modelo de 6 pistas).' },
] as const;
export type ExtraId = (typeof PISTAS_EXTRA)[number]['id'];
export const EXTRA_IDS: ExtraId[] = PISTAS_EXTRA.map((p) => p.id);
/** Todas las pistas que tiene una separación (las cuatro de siempre y, si las hay, guitarra y piano). */
export const idsDe = (p: Partial<Record<PistaId | ExtraId, unknown>>): (PistaId | ExtraId)[] => [...PISTA_IDS, ...EXTRA_IDS.filter((e) => p[e])];

/** Una pista estéreo en 16 bits (mitad de memoria que en coma flotante). */
export interface Pista16 {
  left: Int16Array;
  right: Int16Array;
}

export type Calidad = 'normal' | 'alta' | 'maxima';

/** Cómo salió la separación (se guarda con las pistas): sirve para entender la calidad y la velocidad en cada aparato. */
export interface InfoSeparacion {
  /** Motor de cálculo del modelo: «webgpu» o «wasm» (CPU). */
  motor: string;
  /** Hilos de cálculo del motor en CPU (1 si la página no está aislada) y si la página estaba aislada (SharedArrayBuffer). */
  hilos?: number;
  aislado?: boolean;
  /** Segundos que tardó todo, y segundos de audio separados. */
  segundos: number;
  audio: number;
  calidad: Calidad;
  /** Si el audio se escaló como hace Demucs (media y desvío) o se dio crudo, y el error de reconstrucción de cada variante (dB; más negativo = mejor). */
  entrada: 'normalizada' | 'cruda';
  reconstruccion?: { normalizada: number; cruda: number };
  /** Nivel de cada pista (dBFS, valor eficaz). */
  niveles: Record<PistaId, number> & Partial<Record<ExtraId, number>>;
  /** Qué modelo se usó: «4» (HTDemucs), «6» (con guitarra y piano) o «ft» (cuatro especialistas). */
  modelo?: '4' | '6' | 'ft';
}

export interface Separado {
  sampleRate: number;
  /** Largo del audio completo, en muestras: la parte no separada queda en silencio. */
  total: number;
  /** Primera muestra separada. */
  desde: number;
  pistas: Record<PistaId, Pista16> & Partial<Record<ExtraId, Pista16>>;
  info?: InfoSeparacion;
  /** El solista sacado de «Otros» (mono, 16 bits, mismo largo que cada pista): ver `solistaDeOtros.ts`. «Otros» sigue entera; al mezclar, si hay solista, «Otros» suena sin él. */
  solista?: { datos: Int16Array; instrumento: string };
}

export type Ganancias = Record<PistaId, number> & Partial<Record<ExtraId, number>> & {
  /** Volumen del solista (sólo si se lo sacó de «Otros»; si no se dice, suena a 1). */
  solista?: number;
};

export function a16(x: Float32Array): Int16Array {
  const o = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    o[i] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
  }
  return o;
}

/**
 * Suma las pistas con su volumen (0 = no suena). Si la suma pasa de 1 se baja todo junto en vez de recortar, para no
 * distorsionar: así encender todas las pistas con volumen 1 devuelve el disco original.
 */
export function mezclar(s: Separado, g: Ganancias): { left: Float32Array; right: Float32Array; ganancia: number } {
  const left = new Float32Array(s.total);
  const right = new Float32Array(s.total);
  for (const id of idsDe(s.pistas)) {
    const k = Math.max(0, g[id] ?? (id === 'guitar' || id === 'piano' ? 1 : 0)) / 32768;
    if (k === 0) continue;
    const p = s.pistas[id]!;
    const sol = id === 'other' ? s.solista?.datos : undefined;
    for (let i = 0; i < p.left.length; i++) {
      // con el solista sacado, «Otros» es lo que queda sin él: la suma de todo sigue dando el disco original
      const q = sol ? sol[i] : 0;
      left[s.desde + i] += (p.left[i] - q) * k;
      right[s.desde + i] += (p.right[i] - q) * k;
    }
  }
  if (s.solista) {
    const k = Math.max(0, g.solista ?? 1) / 32768;
    if (k > 0) {
      const d = s.solista.datos;
      for (let i = 0; i < d.length; i++) {
        left[s.desde + i] += d[i] * k;
        right[s.desde + i] += d[i] * k;
      }
    }
  }
  let pico = 0;
  for (let i = 0; i < left.length; i++) pico = Math.max(pico, Math.abs(left[i]), Math.abs(right[i]));
  const ganancia = pico > 1 ? 1 / pico : 1;
  if (ganancia < 1) {
    for (let i = 0; i < left.length; i++) {
      left[i] *= ganancia;
      right[i] *= ganancia;
    }
  }
  return { left, right, ganancia };
}

/** WAV estéreo de 16 bits. */
export function aWav(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const n = left.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const txt = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF');
  v.setUint32(4, 36 + n * 4, true);
  txt(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  txt(36, 'data');
  v.setUint32(40, n * 4, true);
  const c = (x: number) => (x >= 1 ? 32767 : x <= -1 ? -32768 : Math.round(x * 32767));
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, c(left[i]), true);
    v.setInt16(46 + i * 4, c(right[i]), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

const aFloat = (x: Int16Array) => {
  const o = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) o[i] = x[i] / 32768;
  return o;
};

/** Una pista sola como WAV (sólo el tramo que se separó): para llevarla a otro aparato, por ejemplo del compu al celular. */
export function pistaAWav(s: Separado, id: PistaId | ExtraId | 'solista'): Blob | null {
  if (id === 'solista') return s.solista ? aWav(aFloat(s.solista.datos), aFloat(s.solista.datos), s.sampleRate) : null;
  const p = s.pistas[id];
  if (!p) return null;
  if (id === 'other' && s.solista) {
    // con el solista sacado, «Otros» suena sin él
    const q = s.solista.datos;
    const l = new Float32Array(p.left.length);
    const r = new Float32Array(p.right.length);
    for (let i = 0; i < l.length; i++) {
      l[i] = (p.left[i] - q[i]) / 32768;
      r[i] = (p.right[i] - q[i]) / 32768;
    }
    return aWav(l, r, s.sampleRate);
  }
  return aWav(aFloat(p.left), aFloat(p.right), s.sampleRate);
}

/** La mezcla que suena ahora como WAV, sin el silencio de antes del tramo separado ni de después. */
export function mezclaAWav(s: Separado, g: Ganancias): Blob {
  const m = mezclar(s, g);
  const largo = s.pistas.bass.left.length;
  return aWav(m.left.subarray(s.desde, s.desde + largo), m.right.subarray(s.desde, s.desde + largo), s.sampleRate);
}

export const TODAS: Ganancias = { drums: 1, bass: 1, other: 1, vocals: 1 };
