/**
 * Timbres de trompeta con sordina, sintetizados para probar el detector. NO son grabaciones: son modelos del espectro armado a partir de
 * lo que se sabe de cada sordina (straight: más brillante; cup: apaga los agudos; harmon: casi sin fundamental y con una formante nasal
 * en los agudos; practice/«shh»: mucho más bajo de volumen y apagado). Sirven para encontrar errores groseros, no para afinar con precisión.
 */
export type Sordina = 'ninguna' | 'straight' | 'cup' | 'harmon' | 'practica';

export const SORDINAS: Sordina[] = ['ninguna', 'straight', 'cup', 'harmon', 'practica'];

export interface PerfilTimbre {
  /** Amplitud relativa de cada armónico (el primero es la fundamental). */
  armonicos: (f0: number) => number[];
  /** Volumen (rms aproximado) con el que llega al micrófono. */
  rms: number;
  /** Ruido de soplido (rms). */
  ruido: number;
  /** Modulación de amplitud (el «wah-wah» del harmon), en Hz y profundidad 0..1. */
  wah?: { hz: number; prof: number };
}

const gauss = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

export const PERFILES: Record<Sordina, PerfilTimbre> = {
  ninguna: { armonicos: () => [1, 0.9, 0.7, 0.5, 0.35, 0.2, 0.1], rms: 0.1, ruido: 0.004 },
  straight: { armonicos: () => [0.8, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3], rms: 0.08, ruido: 0.004 },
  cup: { armonicos: () => [1, 0.8, 0.4, 0.2, 0.1, 0.05], rms: 0.05, ruido: 0.003 },
  harmon: {
    // fundamental y 2.º casi apagados, formante nasal alrededor de 2,5 kHz
    armonicos: (f0) => Array.from({ length: 12 }, (_, k) => (k === 0 ? 0.12 : 0.1 + 1.1 * gauss(f0 * (k + 1), 2500, 1100))),
    rms: 0.04,
    ruido: 0.004,
    wah: { hz: 3, prof: 0.35 },
  },
  practica: { armonicos: () => [1, 0.5, 0.2, 0.1, 0.05], rms: 0.006, ruido: 0.0015 },
};

/** Una nota sostenida (ya con rms y ruido del perfil) de `n` muestras. */
export function sintetizar(freq: number, sr: number, n: number, sordina: Sordina, opciones: { semilla?: number; nivel?: number } = {}): Float32Array {
  const p = PERFILES[sordina];
  const amps = p.armonicos(freq).filter((_, k) => freq * (k + 1) < sr / 2.2);
  const out = new Float32Array(n);
  let s = (opciones.semilla ?? 1) >>> 0;
  const azar = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let energia = 0;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = 0; k < amps.length; k++) v += amps[k] * Math.sin((2 * Math.PI * freq * (k + 1) * i) / sr);
    if (p.wah) v *= 1 - p.wah.prof * (0.5 + 0.5 * Math.sin((2 * Math.PI * p.wah.hz * i) / sr));
    out[i] = v;
    energia += v * v;
  }
  const g = ((p.rms * (opciones.nivel ?? 1)) / Math.sqrt(energia / n || 1)) || 0;
  for (let i = 0; i < n; i++) out[i] = out[i] * g + p.ruido * azar();
  return out;
}
