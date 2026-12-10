import { midiName } from '../theory/notes';

export interface Lectura {
  /** Nota más cercana (en la lectura elegida, escrita o concierto) y su desvío en cents. */
  nombre: string;
  cents: number;
  /** Con el desvío grande, la nota vecina que también podría ser: "C♯ +62 cents" cuando marca D −38. */
  vecina: { nombre: string; cents: number } | null;
}

/** Desde la altura detectada (MIDI fraccional de concierto) a lo que muestra el afinador. */
/** Nota entera que se muestra: la más cercana, salvo que la anterior siga a menos de 65 cents (histéresis). */
export function notaMostrada(midi: number, previa: number | null): number {
  return previa !== null && Math.abs(midi - previa) < 0.65 ? previa : Math.round(midi);
}

export function lectura(midi: number, offset: number, previa: number | null = null): Lectura {
  // histéresis: cerca del límite entre dos notas (±50 cents) se queda en la que ya mostraba hasta pasarse 15 cents, así el nombre no parpadea
  const n = notaMostrada(midi, previa);
  const cents = Math.round((midi - n) * 100);
  const nombre = midiName(n + offset, false);
  if (Math.abs(cents) < 30) return { nombre, cents, vecina: null };
  const v = cents > 0 ? n + 1 : n - 1;
  return { nombre, cents, vecina: { nombre: midiName(v + offset, false), cents: Math.round((midi - v) * 100) } };
}

export type Estado = 'idle' | 'perfect' | 'good' | 'ok' | 'bad';

/** Qué tan afinado está: perfecta ≤ 5 cents, buena ≤ 10, pasable ≤ 15, fuera de eso mal. */
export function estado(cents: number | null): Estado {
  if (cents === null) return 'idle';
  const a = Math.abs(cents);
  return a <= 5 ? 'perfect' : a <= 10 ? 'good' : a <= 15 ? 'ok' : 'bad';
}

/** Ángulo de la aguja en grados: −50 cents = −70°, 0 = vertical, +50 cents = +70° (más allá se queda en el tope). */
export function anguloAguja(cents: number | null): number {
  return (Math.max(-50, Math.min(50, cents ?? 0)) * 70) / 50;
}

/**
 * Suaviza la altura detectada para que la aguja no tiemble con el vibrato ni con el ataque: promedio exponencial (≈130 ms a 60
 * cuadros por segundo; un vibrato de 5 Hz baja a menos de un cuarto de su amplitud). Si la altura salta más de 0,8 semitonos (otra
 * nota) o se corta el sonido, arranca de nuevo en el valor medido.
 */
export class Suavizador {
  private v: number | null = null;
  constructor(private alfa = 0.12, private salto = 0.8) {}
  private t: number | null = null;
  /** `ahora` (ms) hace que el suavizado dependa del tiempo y no de cuántos cuadros llegan por segundo. */
  push(midi: number | null, ahora?: number): number | null {
    if (midi === null) {
      this.v = null;
      this.t = null;
      return null;
    }
    // alfa equivale a ≈130 ms a 60 cuadros/s; con la hora real se ajusta si el detector entrega más o menos cuadros
    const dt = ahora !== undefined && this.t !== null ? Math.max(1, Math.min(200, ahora - this.t)) : null;
    const a = dt === null ? this.alfa : 1 - Math.pow(1 - this.alfa, dt / (1000 / 60));
    if (ahora !== undefined) this.t = ahora;
    this.v = this.v === null || Math.abs(midi - this.v) > this.salto ? midi : this.v + a * (midi - this.v);
    return this.v;
  }
}
