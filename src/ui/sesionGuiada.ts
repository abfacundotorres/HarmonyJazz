import { useMemo } from 'react';
import { accionesSonando } from '../audio/sonando';
import type { Flojos } from '../content/flojos';
import { diagnosticar } from '../content/diagnostico';
import { anotarFrio, armarSesion, empezar, escuchado, type Item, type LargoSesion, type Meta } from '../content/meta';
import { logrado, tocado } from '../content/repertorio';
import { RETOS } from '../content/retosSolo';
import { direccion, irA, type SesionGuiada, terminada, vigente } from '../content/sesion';
import { dayNum } from '../state/progress';
import { usePersistent } from '../state/storage';
import { navigate, useMeta, usePersistentLibrary, useRepertorio, useRoute, useSolos, useTemaEstudio, useTomas } from './hooks';
import { userTunes } from './repertorioTemas';

export const useSesion = () => usePersistent<{ sesion?: SesionGuiada }>('sesionhoy', {});

/** El paso en curso, si la pantalla abierta es la suya. */
export function usePasoActual(): Item | null {
  const [{ sesion }] = useSesion();
  const { query } = useRoute();
  const s = vigente(sesion, dayNum(), Date.now());
  return s && !s.pausa && !terminada(s) && query.get('paso') === String(s.i) ? s.items[s.i] : null;
}

/** Mueve la sesión a un paso y abre su pantalla; al terminar o dejarla, vuelve a Hoy. Corta lo que esté sonando. */
export function useMoverSesion() {
  const [, set] = useSesion();
  return {
    ir: (s: SesionGuiada, i: number) => {
      accionesSonando()?.stop();
      const n = irA(s, i, Date.now());
      set({ sesion: n });
      navigate(terminada(n) ? '#/hoy' : direccion(n));
    },
    dejar: (s: SesionGuiada) => {
      accionesSonando()?.stop();
      set({ sesion: { ...s, pausa: true, t: Date.now() } });
      navigate('#/hoy');
    },
  };
}

/** Los ítems que tocan hoy, según lo guardado. */
export function useItemsSesion(meta: Meta | undefined, largo: LargoSesion, sinTrompeta: boolean, hoy: number): Item[] {
  const [lib] = usePersistentLibrary();
  const [rep] = useRepertorio();
  const [flojos] = usePersistent<Flojos>('flojos', {});
  const [tomas] = useTomas();
  const [solos] = useSolos();
  const retoFlojo = useMemo(() => diagnosticar(solos)?.prioridades.find((f) => f.aspecto.reto)?.aspecto.reto, [solos]);
  const tunes = useMemo(() => userTunes(lib), [lib]);
  return useMemo(() => (meta ? armarSesion(meta, { rep, tunes, flojos, hoy, largo, retos: RETOS, tomas, sinTrompeta, retoFlojo }) : []), [meta, rep, tunes, flojos, hoy, largo, tomas, sinTrompeta, retoFlojo]);
}

/** Lo que se anota al hacer un ítem: igual desde la lista de Hoy y desde la sesión guiada. */
export function useAnotar(hoy: number) {
  const [{ meta }, setGuardada] = useMeta();
  const [, setRep] = useRepertorio();
  const [, setEstudio] = useTemaEstudio();
  const setMeta = (f: (m: Meta) => Meta) => setGuardada((g) => (g.meta ? { meta: f(g.meta) } : g));
  return {
    abrir: (i: Item) => {
      setMeta((m) => ({ ...(i.actual ? empezar(m, i.actual, hoy) : m), sesion: hoy }));
      if (i.actual && i.tema) setEstudio((t) => ({ ...t, id: i.tema }));
    },
    /** Devuelve en cuántos días vuelve. */
    frio: (i: Item, salio: boolean): number | null => {
      if (!i.tema || !meta) return null;
      const n = anotarFrio(meta, i.tema, salio, hoy);
      setMeta(() => n);
      setRep((r) => tocado(r, i.tema!, hoy));
      return n.frio[i.tema].i;
    },
    pasoListo: (i: Item) => {
      if (!i.tema || i.paso === undefined) return;
      setRep((r) => logrado(r, i.tema!, i.paso!, hoy));
      setMeta((m) => ({ ...(i.actual ? empezar(m, i.actual, hoy) : m), sesion: hoy }));
    },
    escuche: (i: Item) => { if (i.actual) setMeta((m) => escuchado(m, i.actual!, hoy)); },
  };
}
