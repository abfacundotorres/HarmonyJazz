/**
 * El archivo compartido entre equipos: `datos.json` en un repositorio privado de GitHub, leído y escrito con una clave que el usuario crea
 * con permiso sólo para ese repositorio. Cada sincronización que cambia algo es un commit, así que GitHub guarda el historial.
 */
import type { Datos } from './fusion';
import { sanitizeKey } from './sanitize';

export const REPO_DATOS = 'abfacundotorres/harmonyjazz-datos';
export const ARCHIVO = 'datos.json';
/** Subirlo cuando los datos sumen campos: un equipo con la app vieja los borraría al sincronizar, así que se le pide actualizar. */
export const FORMATO = 1;

export interface Nube {
  rev: number;
  datos: Datos;
}
export interface Leido extends Nube {
  /** Identificador de la versión leída (null si el archivo todavía no existe). */
  sha: string | null;
}
export type Pedir = (url: string, init?: RequestInit) => Promise<Response>;

/** Error con un mensaje para mostrar tal cual. */
export class ErrorSync extends Error {}
/** Otro equipo escribió en el medio: hay que volver a leer y juntar. */
export class Choque extends Error {}

const API = `https://api.github.com/repos/${REPO_DATOS}`;

export const claveValida = (s: string) => /^github_pat_[A-Za-z0-9_]{20,300}$/.test(s);

/** Un pedido al repositorio de datos; los errores comunes salen ya en palabras. */
export async function pedir(f: Pedir, clave: string, ruta: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
  let r: Response;
  try {
    r = await f(API + ruta, { ...init, cache: 'no-store', headers: { Accept: accept, Authorization: `Bearer ${clave}` } });
  } catch {
    throw new ErrorSync('No se pudo llegar a GitHub. Fijate si hay conexión y probá de nuevo.');
  }
  if (r.status === 401) throw new ErrorSync('GitHub no acepta la clave: venció o está mal copiada. Desconectá y pegá una nueva.');
  if (r.status === 403 || r.status === 429) {
    throw new ErrorSync(r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429 ? 'GitHub pide esperar un rato. Probá en unos minutos.' : 'La clave no tiene permiso para escribir. Tiene que tener «Contents: Read and write».');
  }
  return r;
}

/** La clave llega al repositorio y éste sigue siendo privado. */
export async function comprobar(f: Pedir, clave: string): Promise<void> {
  const r = await pedir(f, clave, '');
  if (r.status === 404) throw new ErrorSync('La clave no llega al repositorio de datos. Al crearla, elegí «Only select repositories» y ahí harmonyjazz-datos.');
  if (!r.ok) throw new ErrorSync(`GitHub respondió con un error (${r.status}). Probá más tarde.`);
  const j = (await r.json()) as { private?: boolean };
  if (j.private !== true) throw new ErrorSync('El repositorio de datos es público: cualquiera podría ver tus datos. Volvelo privado en GitHub antes de sincronizar.');
}

export const bytesABase64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const aBase64 = (texto: string) => bytesABase64(new TextEncoder().encode(texto));
const deBase64 = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

export function interpretar(texto: string): Nube {
  let j: unknown;
  try {
    j = JSON.parse(texto);
  } catch {
    throw new ErrorSync('El archivo compartido está dañado. No se cambió nada; en GitHub podés volver a una versión anterior.');
  }
  const x = j as { app?: unknown; formato?: unknown; rev?: unknown; datos?: unknown } | null;
  if (!x || x.app !== 'harmonyjazz' || typeof x.datos !== 'object' || !x.datos || Array.isArray(x.datos)) throw new ErrorSync('El archivo compartido no es de HarmonyJazz. No se cambió nada.');
  if (typeof x.formato !== 'number' || x.formato > FORMATO) throw new ErrorSync('El otro equipo tiene una versión más nueva de la app. Actualizá la de este (Más → Buscar actualización) y probá de nuevo.');
  const datos: Datos = {};
  for (const [k, v] of Object.entries(x.datos)) {
    if (!/^[a-z][a-z0-9_-]{0,40}$/i.test(k)) continue;
    const limpio = sanitizeKey(k, v);
    if (limpio !== null) datos[k] = limpio;
  }
  return { rev: typeof x.rev === 'number' ? x.rev : 0, datos };
}

export async function leer(f: Pedir, clave: string): Promise<Leido> {
  const r = await pedir(f, clave, `/contents/${ARCHIVO}`);
  if (r.status === 404) return { rev: 0, datos: {}, sha: null };
  if (!r.ok) throw new ErrorSync(`GitHub respondió con un error (${r.status}). Probá más tarde.`);
  const j = (await r.json()) as { sha: string; content?: string; encoding?: string };
  // los archivos de más de 1 MB no traen el contenido: se piden aparte
  if (j.encoding === 'base64' && j.content) return { ...interpretar(deBase64(j.content)), sha: j.sha };
  const g = await pedir(f, clave, `/git/blobs/${j.sha}`, {}, 'application/vnd.github.raw+json');
  if (!g.ok) throw new ErrorSync(`GitHub respondió con un error (${g.status}). Probá más tarde.`);
  return { ...interpretar(await g.text()), sha: j.sha };
}

export async function escribir(f: Pedir, clave: string, n: Nube, sha: string | null): Promise<void> {
  const texto = JSON.stringify({ app: 'harmonyjazz', formato: FORMATO, rev: n.rev, datos: n.datos }, null, 1);
  const r = await pedir(f, clave, `/contents/${ARCHIVO}`, { method: 'PUT', body: JSON.stringify({ message: `Sincronización ${n.rev}`, content: aBase64(texto), ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) throw new Choque();
  if (r.status === 404) throw new ErrorSync('La clave no tiene permiso para escribir. Tiene que tener «Contents: Read and write».');
  if (!r.ok) throw new ErrorSync(`GitHub respondió con un error (${r.status}). Probá más tarde.`);
}
