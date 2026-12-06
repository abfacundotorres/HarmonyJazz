/** Resultado de «Buscar actualización». */
export type Busqueda = 'al-dia' | 'nueva' | 'sin-instalar' | 'sin-conexion' | 'fallo';

interface Trabajador {
  state: string;
  addEventListener: (t: 'statechange', f: () => void) => void;
  removeEventListener: (t: 'statechange', f: () => void) => void;
}
export interface Registro {
  update: () => Promise<unknown>;
  installing: Trabajador | null;
  waiting: Trabajador | null;
}

/** Espera a que el service worker nuevo termine de instalarse: 'activated'/'installed' = hay versión nueva; 'redundant' = falló. */
function instalar(w: Trabajador, esperaMs: number): Promise<boolean> {
  return new Promise((res) => {
    const listo = (ok: boolean) => {
      clearTimeout(t);
      w.removeEventListener('statechange', f);
      res(ok);
    };
    const f = () => {
      if (w.state === 'activated' || w.state === 'installed') listo(true);
      else if (w.state === 'redundant') listo(false);
    };
    const t = setTimeout(() => listo(false), esperaMs);
    w.addEventListener('statechange', f);
    f();
  });
}

/**
 * Le pide al navegador que vuelva a bajar sw.js (saltando el caché HTTP) y, si cambió, espera a que la versión nueva
 * quede instalada. El service worker nuevo hace skipWaiting, así que al terminar la app ya está sirviendo lo nuevo:
 * sólo falta recargar la pantalla.
 */
export async function buscarActualizacion(reg: Registro | null | undefined, enLinea: boolean, esperaMs = 60_000): Promise<Busqueda> {
  if (!reg) return 'sin-instalar';
  if (!enLinea) return 'sin-conexion';
  try {
    await reg.update();
  } catch {
    return enLinea ? 'fallo' : 'sin-conexion';
  }
  const w = reg.installing ?? reg.waiting;
  if (!w) return 'al-dia';
  return (await instalar(w, esperaMs)) ? 'nueva' : 'fallo';
}

export const MENSAJE: Record<Busqueda, string> = {
  'al-dia': 'Ya tenés la última versión.',
  nueva: 'Hay una versión nueva, ya descargada. Recargá para usarla.',
  'sin-instalar': 'Esta copia no tiene modo sin conexión instalado (por ejemplo, abierta en desarrollo o la primera vez): recargá la página para traer lo último.',
  'sin-conexion': 'Sin conexión: no se pudo buscar.',
  fallo: 'No se pudo bajar la versión nueva. Probá de nuevo en un rato.',
};
