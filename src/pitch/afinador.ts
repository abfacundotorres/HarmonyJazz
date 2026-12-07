import { midiName } from '../theory/notes';

export interface Lectura {
  /** Nota más cercana (en la lectura elegida, escrita o concierto) y su desvío en cents. */
  nombre: string;
  cents: number;
  /** Con el desvío grande, la nota vecina que también podría ser: "C♯ +62 cents" cuando marca D −38. */
  vecina: { nombre: string; cents: number } | null;
}

/** Desde la altura detectada (MIDI fraccional de concierto) a lo que muestra el afinador. */
export function lectura(midi: number, offset: number): Lectura {
  const n = Math.round(midi);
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
  push(midi: number | null): number | null {
    if (midi === null) {
      this.v = null;
      return null;
    }
    this.v = this.v === null || Math.abs(midi - this.v) > this.salto ? midi : this.v + this.alfa * (midi - this.v);
    return this.v;
  }
}
