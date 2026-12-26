import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ataques, type Tocada } from '../pitch/ataques';
import { listen, type MicListener } from '../pitch/mic';
import { minRmsDe } from '../pitch/sordina';
import { useSettings } from './hooks';

/** Recibe cada cuadro mientras se escucha: las notas hasta ahora, la que acaba de empezar (si hay) y la hora. */
export type Oyente = (a: Ataques, nueva: Tocada | null, t: number) => void;
export interface Trompeta {
  on: boolean;
  error: string | null;
  encender: () => Promise<boolean>;
  apagar: () => void;
  /** Empieza a escuchar de cero. Null: no escuchar (mientras suena la app, que no se oiga a sí misma). */
  escuchar: (f: Oyente | null) => void;
}

/** Un micrófono para todos los ejercicios de Entrenar: se enciende una vez y cada uno decide cuándo escucha. */
export function useTrompeta(): Trompeta {
  const [settings] = useSettings();
  const vivo = useRef(settings);
  vivo.current = settings;
  const mic = useRef<MicListener | null>(null);
  const montado = useRef(true);
  const oyente = useRef<Oyente | null>(null);
  const ataques = useRef(new Ataques());
  const [on, setOn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apagar = useCallback(() => {
    oyente.current = null;
    mic.current?.stop();
    mic.current = null;
    setOn(false);
  }, []);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      apagar();
    };
  }, [apagar]);

  const encender = useCallback(async () => {
    if (mic.current) return true;
    setError(null);
    try {
      const m = await listen(
        (f) => {
          const g = oyente.current;
          if (!g) return;
          const midi = f.midi === null ? null : f.midi - 12 * Math.log2(vivo.current.a4 / 440);
          g(ataques.current, ataques.current.push(midi, f.corto, f.time), f.time);
        },
        undefined,
        { minRms: () => minRmsDe(vivo.current.sordina) },
      );
      // se salió de la pantalla, o ya se encendió, mientras se esperaba el permiso
      if (!montado.current || mic.current) {
        m.stop();
        return montado.current;
      }
      mic.current = m;
      setOn(true);
      return true;
    } catch {
      setError('No pude acceder al micrófono. Revisá los permisos del navegador.');
      return false;
    }
  }, []);
  const escuchar = useCallback((f: Oyente | null) => {
    ataques.current.borrar();
    oyente.current = f;
  }, []);
  return useMemo(() => ({ on, error, encender, apagar, escuchar }), [on, error, encender, apagar, escuchar]);
}
