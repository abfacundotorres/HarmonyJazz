import { useEffect } from 'react';
import { engine } from '../audio/engine';
import type { Settings } from '../state/storage';

/** Pide los instrumentos y le pasa al motor los ajustes de sonido (volumen, mezcla, instrumentos y salida). */
export function useSonido(settings: Settings) {
  // los instrumentos reales (~3 MB) se piden al abrir la pantalla, para que ▶ no espere
  useEffect(() => {
    engine.preload();
  }, []);
  useEffect(() => engine.setVolume(settings.volume), [settings.volume]);
  useEffect(() => engine.setMixer(settings.mixer), [settings.mixer]);
  useEffect(() => engine.setBassKit(settings.bass), [settings.bass]);
  useEffect(() => engine.setPianoKit(settings.piano), [settings.piano]);
  useEffect(() => engine.setDrumKit(settings.drums), [settings.drums]);
  useEffect(() => {
    const touch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const mode = settings.output === 'auto' ? (touch ? 'phone' : 'normal') : settings.output;
    engine.setOutputMode(mode);
  }, [settings.output]);
}
