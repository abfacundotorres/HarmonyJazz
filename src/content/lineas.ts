/**
 * El camino de líneas: de la tríada de cada acorde a los pares de tríadas, en el orden en que cada paso se apoya en el
 * anterior. Cada paso es una lección con ejercicios por las doce tonalidades; lo que se marca con «Salió limpio» dice
 * qué tonalidades están firmes. Es una sugerencia de orden: cualquier lección se puede abrir cuando se quiera.
 */
import { CYCLE_OF_FOURTHS } from '../theory/chart';
import { KEY_ORDER, type Mastery } from '../state/progress';
import { LESSONS } from './lessons';

export interface Paso {
  lesson: string;
  /** Qué se aprende en este paso, en una línea. */
  que: string;
  /** Por qué va en este lugar. */
  porque: string;
}

export const PASOS: Paso[] = [
  { lesson: 'triadas-lineas', que: 'La tríada de cada acorde, en las doce tonalidades.', porque: 'Es la base: tres notas que ya dicen si el acorde es mayor, menor o disminuido.' },
  { lesson: 'triada-mas-uno', que: 'La tríada más una nota de color (9.ª o 13.ª).', porque: 'Suma el color moderno sin salir de lo que ya sabés tocar.' },
  { lesson: 'celulas-1235', que: 'Las células 1-2-3-5 (mayor) y 1-♭3-4-5 (menor).', porque: 'Cuatro notas de la escala que se transportan a cualquier acorde y arman frases.' },
  { lesson: 'arpeggios', que: 'Arpegios de 7.ª y 9.ª subiendo y bajando.', porque: 'Ampliás la tríada a todo el acorde: las cuatro y cinco notas que lo definen.' },
  { lesson: 'pentatonic', que: 'La pentatónica que corresponde a cada acorde.', porque: 'Cinco notas sin notas a evitar, recortadas de la escala del acorde.' },
  { lesson: 'triad-pairs', que: 'Pares de tríadas sin notas en común.', porque: 'Combina dos tríadas para un sonido abierto: se apoya en tríadas y escalas.' },
  { lesson: 'digital', que: 'Patrones digitales 1-2-3-5 y 3-5-7-9 sobre cambios.', porque: 'Cierra el camino: células encadenadas por la progresión completa.' },
];

export type EstadoPaso = 'nuevo' | 'en-curso' | 'firme';

export interface PasoEstado extends Paso {
  titulo: string;
  numero: number;
  /** Tonalidades con al menos un ejercicio marcado. */
  claves: Record<string, boolean>;
  marcadas: number;
  /** Ejercicios que recorren las doce tonalidades y se marcaron («todas»). */
  recorridos: number;
  estado: EstadoPaso;
  /** Ejercicio y tonalidad donde seguir: el ejercicio menos marcado y la primera tonalidad que le falta. */
  siguiente: { ex: number; key: string } | null;
}

/** Con cuántas tonalidades marcadas un paso se da por firme. */
export const TONALIDADES_FIRMES = 9;

export function estadoPasos(mastery: Mastery): PasoEstado[] {
  return PASOS.flatMap((p, i) => {
    const l = LESSONS.find((x) => x.id === p.lesson);
    if (!l) return [];
    const ids = l.exercises.map((_, k) => `${l.id}:${k}`);
    const claves = Object.fromEntries(KEY_ORDER.map((k) => [k, ids.some((id) => (mastery[id]?.[k] ?? 0) > 0)]));
    const marcadas = KEY_ORDER.filter((k) => claves[k]).length;
    const recorridos = ids.filter((id) => (mastery[id]?.todas ?? 0) > 0).length;
    const estado: EstadoPaso = marcadas >= TONALIDADES_FIRMES ? 'firme' : marcadas > 0 || recorridos > 0 ? 'en-curso' : 'nuevo';
    // el ejercicio con menos tonalidades marcadas (el primero si empatan) y la primera tonalidad que le falta
    const cuenta = ids.map((id) => KEY_ORDER.filter((k) => (mastery[id]?.[k] ?? 0) > 0).length);
    const ex = cuenta.indexOf(Math.min(...cuenta));
    const key = KEY_ORDER.find((k) => !((mastery[ids[ex]]?.[k] ?? 0) > 0)) ?? null;
    return [{ ...p, titulo: l.title, numero: i + 1, claves, marcadas, recorridos, estado, siguiente: key ? { ex, key } : null }];
  });
}

/** El paso por el que seguir: el primero que todavía no está firme (o null si el camino está completo). */
export const proximoPaso = (pasos: PasoEstado[]): PasoEstado | null => pasos.find((p) => p.estado !== 'firme') ?? null;

// ---------- ejercicio por acorde ----------

/** Patrones que se pueden practicar sobre un acorde elegido (ids de generador). */
export const PATRONES_LIBRES = ['tri', 'tri1', 'cel', 'arp', 'pent', 'triads', 'digital'] as const;

export interface TipoAcorde {
  id: string;
  label: string;
  sufijo: string;
  menor: boolean;
}
export const TIPOS_ACORDE: TipoAcorde[] = [
  { id: 'maj7', label: 'Mayor (maj7)', sufijo: 'maj7', menor: false },
  { id: 'm7', label: 'Menor (m7)', sufijo: 'm7', menor: true },
  { id: '7', label: 'Dominante (7)', sufijo: '7', menor: false },
  { id: 'm7b5', label: 'Semidisminuido (m7♭5)', sufijo: 'm7b5', menor: true },
];

/**
 * La carta del ejercicio por acorde: cuatro compases del mismo acorde en una tonalidad, o un compás por cada una de las doce
 * (por el ciclo de cuartas) con el mismo tipo de acorde, para que el patrón se toque en todas.
 */
export function cartaPorAcorde(tipo: string, raiz: string | 'doce'): string {
  const t = TIPOS_ACORDE.find((x) => x.id === tipo);
  if (!t) throw new Error(`Tipo de acorde desconocido: ${tipo}`);
  if (raiz === 'doce') return CYCLE_OF_FOURTHS.map((r) => r + t.sufijo).join(' | ');
  return Array.from({ length: 4 }, () => raiz + t.sufijo).join(' | ');
}
