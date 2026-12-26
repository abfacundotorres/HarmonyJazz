/**
 * Dónde empieza cada nota. A diferencia de `NoteTracker` (que avisa cuando cambia la altura), ve también la misma nota repetida: el volumen
 * cae y vuelve a subir con la lengua. El instante es el del comienzo del sonido, no el momento en que la altura quedó confirmada.
 */
export interface Tocada {
  /** Concierto, entero. */
  midi: number;
  /** Comienzo y fin, en ms. `fin` es null mientras suena. */
  t: number;
  fin: number | null;
  /** Desvío medio en cents de la nota entera, y cuadros medidos (sin el ataque). */
  cents: number;
  n: number;
}

/** Cuánto tiene que caer el volumen, y cuánto volver a subir, para contar un ataque nuevo. */
const CAIDA = 0.55;
const SUBIDA = 1.5;

export class Ataques {
  readonly notas: Tocada[] = [];
  private pico = 0;
  private valle = Infinity;
  private desde: number | null = null;
  private candidata: number | null = null;
  private desdeCandidata = 0;
  private silencio: number | null = null;
  private quieta = 0;

  constructor(private establesMs = 45, private cortaMs = 110) {}

  /** La nota que está sonando, si hay. */
  get actual(): Tocada | null {
    const u = this.notas[this.notas.length - 1];
    return u && u.fin === null ? u : null;
  }

  private cerrar(t: number) {
    if (this.actual) this.actual.fin = t;
  }

  /** Suma un cuadro; devuelve la nota si acaba de empezar una. */
  push(midi: number | null, corto: number, t: number): Tocada | null {
    // el pico se olvida de a poco: una nota que se apaga sola no es un ataque
    this.pico = Math.max(corto, this.pico * 0.985);
    const cayo = this.actual !== null && corto < this.pico * CAIDA;
    if (cayo) this.valle = Math.min(this.valle, corto);

    if (midi === null) {
      this.silencio ??= t;
      this.candidata = null;
      if (this.actual && t - this.silencio > this.cortaMs) {
        this.cerrar(this.silencio);
        this.pico = 0;
        this.valle = Infinity;
      }
      return null;
    }
    const hueco = this.silencio;
    this.silencio = null;
    const r = Math.round(midi);
    const repite = this.actual?.midi === r && this.valle < Infinity && corto > this.valle * SUBIDA && corto > this.pico * CAIDA;
    if (repite) {
      this.valle = Infinity;
      this.pico = corto;
      this.cerrar(hueco ?? t);
      return this.nueva(r, midi, t);
    }
    if (this.actual?.midi === r) {
      this.candidata = null;
      // un vibrato que cruza al semitono vecino y vuelve no corta la nota
      const a = this.actual;
      if (++this.quieta > 3) {
        a.cents += ((midi - r) * 100 - a.cents) / ++a.n;
      }
      return null;
    }
    if (r !== this.candidata) {
      this.candidata = r;
      this.desdeCandidata = t;
      this.desde = t;
      return null;
    }
    if (t - this.desdeCandidata < this.establesMs) return null;
    const inicio = this.desde ?? t;
    this.cerrar(inicio);
    this.valle = Infinity;
    this.pico = corto;
    return this.nueva(r, midi, inicio);
  }

  private nueva(r: number, midi: number, t: number): Tocada {
    const n: Tocada = { midi: r, t, fin: null, cents: (midi - r) * 100, n: 0 };
    this.quieta = 0;
    this.candidata = null;
    this.notas.push(n);
    return n;
  }

  /** Milisegundos sin sonido. */
  callado(t: number): number {
    if (this.actual) return this.silencio === null ? 0 : t - this.silencio;
    const u = this.notas[this.notas.length - 1];
    return u ? t - u.fin! : 0;
  }

  borrar() {
    this.notas.length = 0;
    this.pico = 0;
    this.valle = Infinity;
    this.candidata = null;
    this.silencio = null;
  }
}
