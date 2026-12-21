import type { MouseEvent } from 'react';

/** Botón para cerrar la ventana plegable (details) en la que está y volver a su título. */
export function CerrarVentana({ titulo }: { titulo: string }) {
  const cerrar = (e: MouseEvent<HTMLButtonElement>) => {
    const d = e.currentTarget.closest('details');
    if (!d) return;
    d.open = false;
    const s = d.querySelector(':scope > summary') as HTMLElement | null;
    s?.focus();
    s?.scrollIntoView?.({ block: 'nearest' });
  };
  return (
    <div className="cerrar-ventana">
      <button type="button" onClick={cerrar} aria-label={`Cerrar la ventana ${titulo}`}>✕ Cerrar</button>
    </div>
  );
}
