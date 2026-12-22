import type { PitchOptions } from './pitch';

/**
 * «Aislar solista»: qué instrumento solea. La detección de notas busca sólo dentro de su registro (en concierto) y,
 * si se pide, descarta las notas que decaen después del golpe (piano, bajo, pizzicato): un instrumento de soplo
 * sostiene el nivel. NO separa los instrumentos: es una ayuda por rango y por cómo se sostiene el sonido.
 */
export type SolistaId = 'trompeta' | 'trompetaSordina' | 'trompetaPedal' | 'saxAlto' | 'saxTenor' | 'saxBaritono';

export interface Solista {
  label: string;
  /** Rango de la fundamental en concierto (Hz). */
  fmin: number;
  fmax: number;
  /** Armónicos que suma el detector (más, para sordinas con poca fundamental). */
  armonicos?: number;
}

export const SOLISTAS: Record<SolistaId, Solista> = {
  trompeta: { label: 'Trompeta o fliscorno', fmin: 155, fmax: 1250 }, // el rango de siempre
  // sordinas (straight, cup, harmon, práctica): mismo rango, pero el detector mira más armónicos porque en el harmon la fundamental casi no suena
  trompetaSordina: { label: 'Trompeta con sordina (harmon, cup, straight, práctica)', fmin: 155, fmax: 1250, armonicos: 16 },
  // pedales (Si♭2–Mi2) y contrapedales (Si♭1 y más abajo): llega hasta ~28 Hz, así que con bajo o ruido grave en la base se confunde más
  trompetaPedal: { label: 'Trompeta con pedales y contrapedales', fmin: 28, fmax: 1250 },
  saxAlto: { label: 'Saxo alto', fmin: 135, fmax: 880 }, // escrito Si♭3–Fa6 suena Re♭3–La♭5
  saxTenor: { label: 'Saxo tenor', fmin: 100, fmax: 700 }, // suena La♭2–Mi♭5
  saxBaritono: { label: 'Saxo barítono', fmin: 65, fmax: 470 }, // suena Re♭2–La♭4
};
export const SOLISTA_IDS = Object.keys(SOLISTAS) as SolistaId[];

export interface SolistaCfg {
  inst: SolistaId;
  /** Ignorar las notas que decaen (piano, bajo). */
  decae: boolean;
}
export const DEFAULT_SOLISTA: SolistaCfg = { inst: 'trompeta', decae: false };

/** Cuánto puede caer el nivel entre el golpe y el final de una nota de soplo antes de tratarla como piano o bajo. */
export const DECAE_DB = 6;

/** Opciones del detector (sin los filtros del reproductor) para una configuración. */
export function opcionesSolista(c: SolistaCfg): PitchOptions {
  const s = SOLISTAS[c.inst] ?? SOLISTAS.trompeta;
  return { fmin: s.fmin, fmax: s.fmax, ...(s.armonicos ? { armonicos: s.armonicos } : {}), ...(c.decae ? { decayDb: DECAE_DB } : {}) };
}
