import { useCallback, useEffect, useState } from 'react';
import type { ThemeId } from '../ui/themes';
import { defaultMixer, type Mixer } from '../audio/mixer';
import type { BassKit, DrumKitId, PianoKit } from '../audio/kits';
import { sanitizeKey } from './sanitize';
import { VOLUME } from './volume';

const PREFIX = 'harmonyjazz:';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    // lo guardado se valida: datos dañados o de otra versión no deben romper la app
    const clean = sanitizeKey(key, JSON.parse(raw));
    return clean && typeof clean === 'object' && !Array.isArray(clean) ? { ...fallback, ...(clean as object) } : fallback;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // almacenamiento lleno o bloqueado: la app sigue funcionando, pero se avisa que lo último no quedó guardado
    window.dispatchEvent(new Event('hj-save-failed'));
  }
}

const subs = new Map<string, Set<() => void>>();

/** Los datos cambiaron por fuera de `usePersistent` (sincronización): las pantallas abiertas los vuelven a leer. */
export const avisarCambios = (claves: string[]) => claves.forEach((k) => subs.get(k)?.forEach((f) => f()));

/** Estado persistido en localStorage y compartido entre componentes. */
export function usePersistent<T extends object>(key: string, fallback: T): [T, (u: Partial<T> | ((t: T) => T)) => void] {
  const [v, setV] = useState<T>(() => load(key, fallback));
  useEffect(() => {
    const f = () => setV(load(key, fallback));
    if (!subs.has(key)) subs.set(key, new Set());
    subs.get(key)!.add(f);
    return () => {
      subs.get(key)!.delete(f);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = useCallback(
    (u: Partial<T> | ((t: T) => T)) => {
      const cur = load(key, fallback);
      const next = typeof u === 'function' ? (u as (t: T) => T)(cur) : { ...cur, ...u };
      save(key, next);
      subs.get(key)?.forEach((f) => f());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [v, update];
}

// ---------- modelos ----------

export type View = 'Bb' | 'C';
export type Register = 'pedal' | 'grave' | 'medio' | 'agudo';

import type { Sordina } from '../pitch/timbres';

export interface Settings {
  view: View;
  register: Register;
  swing: number;
  focusLesson: string;
  /** Volumen general en dB respecto del nivel base (−14…+2). */
  volume: number;
  /** Volumen y ecualizador de cada instrumento y de la mezcla general. */
  mixer: Mixer;
  /** Salida: 'auto' = altavoz del celular si la pantalla es táctil. */
  output: 'auto' | 'phone' | 'normal';
  /** Contrabajo del acompañamiento: 'fluid' = el de siempre; 'vsco' y 'vscoc' = pizzicato de VSCO 2 CE. */
  bass: BassKit;
  /** Piano del acompañamiento: 'salamander' = el de cola de siempre. */
  piano: PianoKit;
  /** Carácter de la batería. */
  drums: DrumKitId;
  /** Audioperceptiva: quién toca las melodías y notas sueltas (los acordes son siempre del piano de alta calidad). */
  earVoz: 'piano' | 'trompeta' | 'contrabajo';
  /** Cifrado en la grilla: estilo iReal Pro (Δ7, -7, ø7) o completo (maj7, m7, m7♭5). */
  chordStyle: 'ireal' | 'full';
  /** Tema visual ('auto' = claro u oscuro según el celular). */
  theme: ThemeId;
  /** Afinación del La (Hz): 440 o 442, para el afinador y el bordón. */
  a4: number;
  /** Mantener la pantalla encendida mientras la app esté abierta (además de cuando suena algo). */
  keepAwake: boolean;
  /** Sordina con la que se toca: ajusta lo que el micrófono considera «hay sonido». */
  sordina: Sordina;
  /** Al dar play en el Play-along, abrir el modo atril solo. */
  autoAtril: boolean;
}

export const DEFAULT_SETTINGS: Settings = { view: 'Bb', register: 'medio', swing: 0.64, focusLesson: '', volume: VOLUME.default, mixer: defaultMixer(), output: 'auto', bass: 'rubner', piano: 'salamander', drums: 'natural', earVoz: 'piano', chordStyle: 'ireal', theme: 'auto', a4: 440, keepAwake: false, sordina: 'ninguna', autoAtril: true };

/** Rango escrito para trompeta (MIDI) según el registro elegido. */
export const WRITTEN_RANGE: Record<Register, [number, number]> = {
  pedal: [42, 66], // F#2 – F#4: pedales y contrapedales altos, y el registro grave
  grave: [54, 74], // F#3 – D5
  medio: [57, 79], // A3 – G5
  agudo: [62, 84], // D4 – C6
};

export function concertRange(r: Register) {
  const [lo, hi] = WRITTEN_RANGE[r];
  return { low: lo - 2, high: hi - 2 };
}

export interface DayLog {
  done: string[];
  minutes: number;
}
export type PracticeLog = Record<string, DayLog>;

/** Mejor tempo logrado por ejercicio y tonalidad. clave: "lesson:idx" → { C: 140, F: 120 } */
export type Mastery = Record<string, Record<string, number>>;
