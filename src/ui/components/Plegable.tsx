import { createContext, type ReactNode, useContext, useState } from 'react';
import { CerrarVentana } from './CerrarVentana';

const ANCHA = '(min-width: 720px)';

/** ¿Pantalla ancha? En el celular las secciones largas arrancan cerradas; en la compu, abiertas. */
export function esAncha(): boolean {
  try {
    return window.matchMedia(ANCHA).matches;
  } catch {
    return true;
  }
}

/** Adentro de esto las tarjetas arrancan abiertas (la sesión guiada muestra sólo la que se usa). */
export const PlegablesAbiertos = createContext(false);

/**
 * Tarjeta con título que se pliega. En pantalla ancha arranca abierta (se ve todo como siempre); en el celular, cerrada, salvo `abierta`,
 * para que las pantallas largas no obliguen a desplazarse tanto. El título sigue siendo un encabezado.
 */
export function Plegable({ id, titulo, nivel = 3, abierta = false, children }: { id?: string; titulo: string; nivel?: 2 | 3; abierta?: boolean; children: ReactNode }) {
  const deEntrada = useContext(PlegablesAbiertos);
  const [open, setOpen] = useState(() => abierta || deEntrada || esAncha());
  const H = nivel === 2 ? 'h2' : 'h3';
  return (
    <section className="card plegable" id={id}>
      <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary>
          <H className={nivel === 3 ? '' : 'h3like'}>{titulo}</H>
        </summary>
        {children}
        <CerrarVentana titulo={titulo} />
      </details>
    </section>
  );
}
