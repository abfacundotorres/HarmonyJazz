/** Cambio de frecuencia de muestreo por filtro sinc con ventana, por tramos (Opus trabaja a 48 kHz y las pistas están a 44,1). Función pura. */
const MEDIO = 16;
const mcd = (a: number, b: number): number => (b ? mcd(b, a % b) : a);

export interface Remuestreo {
  /** Muestras de salida para `n` de entrada. */
  largo: (n: number) => number;
  /** Escribe en `out` las muestras de salida desde `desde`; fuera de la entrada hay silencio. */
  tramo: (x: ArrayLike<number>, desde: number, out: Float32Array, escala?: number) => void;
}

export function remuestreo(de: number, a: number): Remuestreo {
  const largo = (n: number) => Math.round((n * a) / de);
  if (de === a) {
    return { largo, tramo: (x, desde, out, escala = 1) => { for (let i = 0; i < out.length; i++) out[i] = (x[desde + i] ?? 0) * escala; } };
  }
  const g = mcd(de, a);
  const [fases, paso] = [a / g, de / g];
  const corte = Math.min(1, a / de) * 0.96;
  const n = MEDIO * 2;
  const tabla = new Float32Array(fases * n);
  for (let f = 0; f < fases; f++) {
    let suma = 0;
    for (let k = 0; k < n; k++) {
      const t = k - MEDIO + 1 - f / fases;
      const v = (t === 0 ? 1 : Math.sin(Math.PI * t * corte) / (Math.PI * t * corte)) * (Math.abs(t) >= MEDIO ? 0 : 0.42 + 0.5 * Math.cos((Math.PI * t) / MEDIO) + 0.08 * Math.cos((2 * Math.PI * t) / MEDIO));
      tabla[f * n + k] = v;
      suma += v;
    }
    for (let k = 0; k < n; k++) tabla[f * n + k] /= suma;
  }
  return {
    largo,
    tramo: (x, desde, out, escala = 1) => {
      for (let i = 0; i < out.length; i++) {
        const p = (desde + i) * paso;
        const f = p % fases;
        const base = (p - f) / fases - MEDIO + 1;
        let s = 0;
        const lo = Math.max(0, -base);
        const hi = Math.min(n, x.length - base);
        for (let k = lo; k < hi; k++) s += x[base + k] * tabla[f * n + k];
        out[i] = s * escala;
      }
    },
  };
}
