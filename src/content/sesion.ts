import type { Item, LargoSesion } from './meta';
import { PASOS } from './repertorio';

/** La sesión de hoy recorrida de punta a punta. Los ítems quedan fijos al empezar: lo que se logra en el camino no la cambia. */
export interface SesionGuiada {
  dia: number;
  /** Última vez que se movió (ms): una sesión que cruza la medianoche sigue. */
  t: number;
  items: Item[];
  /** Por cuál va (igual a la cantidad: terminada). */
  i: number;
  largo: LargoSesion;
  pausa?: boolean;
}
export const MAX_ITEMS_SESION = 20;
const TRES_HORAS = 3 * 3600_000;

export const nuevaSesion = (items: Item[], largo: LargoSesion, dia: number, t: number): SesionGuiada => ({ dia, t, items: items.slice(0, MAX_ITEMS_SESION), i: 0, largo });
/** La sesión, si es la de hoy (o la de anoche, sin cortar). */
export const vigente = (s: SesionGuiada | undefined, hoy: number, ahora: number): SesionGuiada | null =>
  s && s.items.length && (s.dia === hoy || (ahora >= s.t && ahora - s.t < TRES_HORAS)) ? s : null;
export const terminada = (s: SesionGuiada) => s.i >= s.items.length;
export const irA = (s: SesionGuiada, i: number, t: number): SesionGuiada => ({ ...s, i: Math.min(s.items.length, Math.max(0, i)), t, pausa: false });

const clave = (i: Item) => `${i.tipo}:${i.tema ?? ''}:${i.paso ?? ''}`;
/** Después de cargar el tema que faltaba, lo que sigue se arma de nuevo, sin repetir lo que ya pasó. */
export function rearmar(s: SesionGuiada, nuevos: readonly Item[]): SesionGuiada {
  const pasados = s.items.slice(0, s.i + 1);
  const hechos = new Set(pasados.map(clave));
  return { ...s, items: [...pasados, ...nuevos.filter((x) => x.tipo !== 'cargar' && !hechos.has(clave(x)))].slice(0, MAX_ITEMS_SESION) };
}

/** Dirección de un paso. El número va en la dirección: al pasar de uno a otro del mismo tema, la pantalla arranca de cero. */
export const direccion = (s: SesionGuiada, i = s.i): string => {
  const h = s.items[i]?.href ?? '#/hoy';
  return `${h}${h.includes('?') ? '&' : '?'}paso=${i}`;
};

/** Partes del Play-along que se pueden dejar a la vista. El reproductor, la grilla y el atril están siempre. */
export type ParteApp = 'melodia' | 'mic' | 'memoria' | 'tramos' | 'camino' | 'partes' | 'silencios' | 'motivo' | 'frases' | 'retos' | 'guia' | 'toma';
const POR_PASO: Record<string, ParteApp[]> = {
  melodia: ['melodia', 'tramos', 'camino'],
  forma: ['memoria', 'tramos'],
  raices: ['mic', 'memoria'],
  guide: ['mic', 'memoria', 'guia'],
  improvisar: ['mic', 'motivo', 'frases'],
  memoria: ['memoria', 'partes'],
  grabado: ['toma'],
};
const POR_TIPO: Partial<Record<Item['tipo'], ParteApp[]>> = {
  primera: ['toma'], grabar: ['toma'], flojos: ['tramos'], solo: ['mic', 'retos'], forma: ['silencios'], frio: [], mental: ['memoria'],
};
/** Lo que pide un ítem en el Play-along. */
export const enfoque = (i: Item): ReadonlySet<ParteApp> => new Set(i.tipo === 'paso' && i.paso !== undefined ? POR_PASO[PASOS[i.paso]?.id] ?? [] : POR_TIPO[i.tipo] ?? []);
