/** Sincronizar: trae lo del otro equipo, lo junta con lo de este, guarda el resultado acá y lo sube. */
import { applyLocal, collectLocal } from './backup';
import { AJUSTES_DEL_EQUIPO, cambiadas, type Datos, fusionar, viajeros } from './fusion';
import { Choque, comprobar, ErrorSync, escribir, leer, type Pedir } from './nube';
import { sanitizeKey } from './sanitize';

/** Fuera del prefijo de la app a propósito: ni la clave ni la base entran en las copias ni en lo que se sincroniza. */
const CLAVE = 'hj:sync-clave';
const BASE = 'hj:sync-base';
type Guardado = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

interface Base {
  rev: number;
  cuando: number;
  datos: Datos;
}

const leerTexto = (s: Pick<Storage, 'getItem'>, k: string) => {
  try {
    return s.getItem(k);
  } catch {
    return null;
  }
};
export const claveGuardada = (s: Pick<Storage, 'getItem'>) => leerTexto(s, CLAVE);
function baseGuardada(s: Pick<Storage, 'getItem'>): Base | null {
  try {
    const b = JSON.parse(leerTexto(s, BASE) ?? 'null') as Base | null;
    return b && typeof b.rev === 'number' && typeof b.datos === 'object' && b.datos ? b : null;
  } catch {
    return null;
  }
}
export const ultimaSync = (s: Pick<Storage, 'getItem'>): number | null => baseGuardada(s)?.cuando ?? null;
/** Después de restaurar una copia: lo que falte en ella no debe tomarse como borrado. */
export const olvidarBase = (s: Pick<Storage, 'removeItem'>) => s.removeItem(BASE);
export function desconectar(s: Pick<Storage, 'removeItem'>) {
  s.removeItem(CLAVE);
  s.removeItem(BASE);
}
export async function conectar(s: Pick<Storage, 'setItem'>, f: Pedir, clave: string) {
  await comprobar(f, clave);
  s.setItem(CLAVE, clave);
}

function locales(s: Guardado): Datos {
  const out: Datos = {};
  for (const [k, v] of Object.entries(collectLocal(s))) {
    const limpio = sanitizeKey(k, v);
    if (limpio !== null) out[k] = limpio;
  }
  return viajeros(out);
}

/** Escribe sólo lo que cambió, sin tocar los ajustes propios del equipo. */
function guardar(s: Guardado, antes: Datos, ahora: Datos): string[] {
  const claves = cambiadas(antes, ahora);
  const nuevo: Datos = {};
  for (const k of claves) {
    if (k !== 'settings') nuevo[k] = ahora[k];
    else {
      const actual = (collectLocal(s).settings ?? {}) as Datos;
      nuevo[k] = { ...(ahora[k] as Datos), ...Object.fromEntries(AJUSTES_DEL_EQUIPO.filter((c) => actual[c] !== undefined).map((c) => [c, actual[c]])) };
    }
  }
  try {
    applyLocal(s, nuevo);
  } catch {
    throw new ErrorSync('No hay lugar en este navegador para guardar lo que llegó.');
  }
  return claves;
}

export interface ResultadoSync {
  /** Claves que cambiaron en este equipo. */
  llego: string[];
  /** Claves que se subieron. */
  salio: string[];
}

export async function sincronizar(s: Guardado, f: Pedir, ahora = Date.now()): Promise<ResultadoSync> {
  const clave = claveGuardada(s);
  if (!clave) throw new ErrorSync('Este equipo no está conectado.');
  await comprobar(f, clave);
  for (let intento = 0; intento < 4; intento++) {
    const nube = await leer(f, clave);
    const base = baseGuardada(s);
    if (base && nube.sha && nube.rev < base.rev) {
      // GitHub puede tardar unos segundos en mostrar lo último: juntar con una versión vieja desharía cambios
      throw new ErrorSync('GitHub todavía muestra una versión anterior de tus datos. Esperá un minuto y probá de nuevo.');
    }
    const antes = locales(s);
    const mezcla = fusionar(nube.sha ? (base?.datos ?? null) : null, antes, nube.datos);
    const junto: Datos = {};
    for (const [k, v] of Object.entries(mezcla)) {
      const limpio = sanitizeKey(k, v);
      if (limpio !== null) junto[k] = limpio;
    }
    const salio = cambiadas(nube.datos, junto);
    const rev = salio.length || !nube.sha ? Math.max(nube.rev, base?.rev ?? 0) + 1 : nube.rev;
    if (rev !== nube.rev) {
      try {
        await escribir(f, clave, { rev, datos: junto }, nube.sha);
      } catch (e) {
        if (e instanceof Choque) continue;
        throw e;
      }
    }
    // si algo cambió acá mientras se subía, se suma y viaja la próxima vez
    const recien = locales(s);
    const llego = guardar(s, recien, fusionar(antes, recien, junto));
    try {
      s.setItem(BASE, JSON.stringify({ rev, cuando: ahora, datos: junto } satisfies Base));
    } catch {
      // sin lugar para la base: la próxima se juntan las dos partes, sin borrar nada
      olvidarBase(s);
    }
    return { llego, salio };
  }
  throw new ErrorSync('El otro equipo está sincronizando al mismo tiempo. Probá de nuevo en un rato.');
}

const NOMBRES: Record<string, string> = {
  library: 'temas', phrases: 'frases', frasestema: 'frases', mastery: 'progreso', seen: 'progreso', log: 'progreso', longnotes: 'progreso', registro: 'registro', repertorio: 'repertorio',
  flojos: 'repertorio', caidas: 'repertorio', temaestudio: 'tema en estudio', solos: 'solos', retossolo: 'solos', meta: 'meta', concierto: 'concierto', sesionhoy: 'sesión de hoy', month: 'plan del mes',
  camino: 'plan del mes', curricula: 'currícula', ear: 'oído',
};
/** «temas, repertorio y ajustes»; vacío si no cambió nada. */
export function enPalabras(claves: string[]): string {
  const l = [...new Set(claves.map((k) => NOMBRES[k] ?? 'ajustes'))];
  return l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`;
}
