import { useState } from 'react';
import { buscarActualizacion, MENSAJE, type Busqueda } from '../../state/actualizar';

/** «Buscar actualización»: fuerza al navegador a mirar si hay una versión nueva de la app y la baja. */
export function ActualizarCard() {
  const [estado, setEstado] = useState<'libre' | 'buscando'>('libre');
  const [res, setRes] = useState<Busqueda | null>(null);
  const buscar = async () => {
    setEstado('buscando');
    setRes(null);
    let r: Busqueda;
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
      r = await buscarActualizacion(reg, navigator.onLine);
    } catch {
      r = 'fallo';
    }
    setRes(r);
    setEstado('libre');
  };
  return (
    <section className="card" id="actualizar">
      <h2 className="h3like">Actualización</h2>
      <p className="muted small">La app busca sola versiones nuevas cada vez que se abre. Si no ves un cambio reciente, buscala acá.</p>
      <p className="row">
        <button className="primary" onClick={buscar} disabled={estado === 'buscando'}>
          {estado === 'buscando' ? 'Buscando…' : 'Buscar actualización'}
        </button>
        {(res === 'nueva' || res === 'sin-instalar') && <button onClick={() => window.location.reload()}>Recargar</button>}
      </p>
      <p role="status" aria-live="polite">{res ? MENSAJE[res] : ''}</p>
    </section>
  );
}
