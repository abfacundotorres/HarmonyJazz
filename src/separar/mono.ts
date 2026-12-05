import { mezclar, type Separado } from './mezcla';

/**
 * Lo que sirve para ver la armonía de un tema ya separado: «Otros» (piano, guitarra, vientos) y «Bajo», sin batería ni voz,
 * en mono y a baja frecuencia (promediando grupos de muestras; para acordes alcanza con lo que está por debajo de ~2 kHz).
 */
export function monoDeArmonia(sep: Separado, objetivoHz = 11025): { mono: Float32Array; sampleRate: number } {
  const { left, right } = mezclar(sep, { drums: 0, bass: 1, other: 1, vocals: 0 });
  const f = Math.max(1, Math.round(sep.sampleRate / objetivoHz));
  const n = Math.floor(left.length / f);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < f; k++) s += left[i * f + k] + right[i * f + k];
    mono[i] = s / (2 * f);
  }
  return { mono, sampleRate: sep.sampleRate / f };
}
