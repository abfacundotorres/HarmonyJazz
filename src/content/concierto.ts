import { armarFinal, duracionFinal, tramoIntro } from '../audio/arreglo';
import type { Style } from '../audio/patterns';
import { beatsPerBar, type Chart, CONCERT_KEYS } from '../theory/chart';
import { anotarFrio, idDeTitulo, type Meta } from './meta';

/**
 * Modo concierto: varios temas de corrido, de memoria, con unos segundos entre uno y otro para respirar y presentar el que sigue.
 * Funciones puras; la pantalla es `ui/pages/Concierto.tsx`.
 */
export interface TemaConcierto {
  id: string;
  /** Vueltas enteras a la forma: la primera y la última son la melodía. */
  vueltas: number;
  /** Tempo, si se cambió el del tema. */
  bpm?: number;
}
export interface Concierto {
  temas: TemaConcierto[];
  /** Segundos entre un tema y el siguiente. */
  pausa: number;
  grabar: boolean;
  /** Intro y final en cada tema (sí, si falta). */
  arreglo?: boolean;
  /** En los solos, la banda se calla por sorpresa. */
  silencios?: boolean;
  /** El simulacro de jam también cambia la tonalidad. */
  otroTono?: boolean;
  /** El último que se cerró: día, cuántos temas y cuántos se cayeron. */
  ultimo?: { d: number; n: number; c: number };
}

export const PAUSAS = [5, 10, 20, 30] as const;
export const VUELTAS_TEMA = { min: 1, max: 12 };
export const VUELTAS_INICIAL = 3;
export const MAX_TEMAS_CONCIERTO = 12;
export const CONCIERTO_VACIO: Concierto = { temas: [], pausa: 10, grabar: true };

/** Una lista a partir de ids: conserva las vueltas y el tempo de los que ya estaban y descarta los repetidos. */
export function listaDe(ids: readonly string[], antes: readonly TemaConcierto[] = []): TemaConcierto[] {
  return [...new Set(ids)].slice(0, MAX_TEMAS_CONCIERTO).map((id) => antes.find((t) => t.id === id) ?? { id, vueltas: VUELTAS_INICIAL });
}

/** Sube (−1) o baja (+1) un tema un lugar. */
export function mover(temas: readonly TemaConcierto[], i: number, hacia: -1 | 1): TemaConcierto[] {
  const j = i + hacia;
  const out = [...temas];
  if (j < 0 || j >= out.length || !out[i]) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Cuánto dura un tema (segundos), con el compás de cuenta previa y, si los lleva, la intro y el final. */
export function duracionTema(chart: Chart, bpm: number, vueltas: number, arreglo?: { style: Style; tono?: string | null; menor?: boolean }): number {
  const compas = (beatsPerBar(chart) * 60) / bpm;
  const forma = (vueltas * chart.bars + 1) * compas;
  if (!arreglo) return forma;
  return forma + (tramoIntro(chart)?.bars ?? 0) * compas + duracionFinal(armarFinal(chart, arreglo.style, arreglo.tono, arreglo.menor), bpm);
}

// ---------- simulacro de jam ----------

/** Segundos para prepararse cuando te dicen el tema. */
export const PREPARARSE = 15;
/** Te cantan un tema: uno de los que sabés (no el de recién), entre un 8 y un 20 % más lento o más rápido y, si se pide, en otra tonalidad. */
export function sortearTema(
  temas: readonly { id: string; bpm: number; key: string | null }[], anterior: string | null, otroTono: boolean, azar: () => number = Math.random,
): { id: string; bpm: number; key: string | null } | null {
  const pool = temas.length > 1 ? temas.filter((t) => t.id !== anterior) : temas;
  const t = pool[Math.floor(azar() * pool.length)];
  if (!t) return null;
  const factor = 1 + (azar() < 0.5 ? -1 : 1) * (0.08 + azar() * 0.12);
  const tonos = CONCERT_KEYS.filter((k) => k !== t.key);
  return { id: t.id, bpm: Math.min(320, Math.max(40, Math.round(t.bpm * factor))), key: otroTono && t.key ? tonos[Math.floor(azar() * tonos.length)] : t.key };
}

/** Qué se toca en cada vuelta (desde 0; negativo = cuenta previa). */
export function queToca(vuelta: number, vueltas: number): string {
  if (vuelta < 0) return 'Cuenta previa';
  return vuelta === 0 || vuelta >= vueltas - 1 ? 'Melodía' : 'Solo';
}

/**
 * Cierra el concierto en la meta: los temas que se cayeron vuelven mañana a los repasos en frío y, si se tocaron más temas
 * aprendidos que en el anterior, cuenta como miniconcierto. Devuelve también cuáles no están en la meta (no tienen repaso en frío).
 */
export function cerrarConcierto(
  m: Meta, tocados: readonly string[], caidos: readonly string[], sabidos: readonly string[], tunes: readonly { id: string; name: string }[], dia: number,
): { meta: Meta; vuelven: string[]; fuera: string[] } {
  const enMeta = new Set(m.temas.map((t) => idDeTitulo(t, tunes)));
  const vuelven = caidos.filter((id) => enMeta.has(id));
  let meta: Meta = { ...m, sesion: dia };
  for (const id of vuelven) meta = anotarFrio(meta, id, false, dia);
  const aprendidos = tocados.filter((id) => sabidos.includes(id) && enMeta.has(id)).length;
  if (aprendidos >= 2 && aprendidos > (m.concierto ?? 0)) meta = { ...meta, concierto: aprendidos };
  return { meta, vuelven, fuera: caidos.filter((id) => !enMeta.has(id)) };
}
