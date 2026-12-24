import { idsDe, PISTA_IDS, type Separado } from './mezcla';

/**
 * Las pistas separadas de cada tema, en IndexedDB (sólo en este navegador): separar tarda minutos y no hay por qué repetirlo al volver.
 * Pesan ~0,7 MB por segundo separado, por eso hay que poder borrarlas y se revisa que haya lugar antes de guardar.
 */
const BASE = 'harmonyjazz-pistas';
const TABLA = 'pistas';

const abrir = (): Promise<IDBDatabase> =>
  new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('Este navegador no guarda archivos.'));
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABLA);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error ?? new Error('No se pudo abrir el almacenamiento.'));
  });

async function con<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  try {
    return await new Promise<T>((res, rej) => {
      const t = db.transaction(TABLA, modo);
      const q = f(t.objectStore(TABLA));
      t.oncomplete = () => res(q.result);
      t.onerror = () => rej(t.error ?? new Error('Falló el almacenamiento.'));
      t.onabort = () => rej(t.error ?? new Error('No hay lugar para guardar las pistas.'));
    });
  } finally {
    db.close();
  }
}

export const bytesPistas = (s: Separado) => idsDe(s.pistas).reduce((n, id) => n + s.pistas[id]!.left.byteLength + s.pistas[id]!.right.byteLength, 0) + (s.solista?.datos.byteLength ?? 0);

/** ¿Hay lugar? Sin la API de cuota se intenta igual (si falla, se avisa). */
export async function hayLugar(bytes: number): Promise<boolean> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (e?.quota == null || e.usage == null) return true;
    return e.quota - e.usage > bytes * 1.2;
  } catch {
    return true;
  }
}

/** `huella` identifica esta versión de las pistas en todos los equipos: así no se vuelven a mandar ni a bajar si son las mismas. */
export const guardarPistas = (id: string, s: Separado, huella = nuevaHuella()) => con('readwrite', (t) => t.put({ ...s, guardado: Date.now(), huella }, id));
const nuevaHuella = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/** Las guardadas antes de que existiera la huella usan la hora en que se guardaron. */
export const huellaDe = (s: Separado): string => {
  const x = s as { huella?: unknown; guardado?: unknown };
  return typeof x.huella === 'string' ? x.huella : `g${String(x.guardado ?? 0)}`;
};
export const borrarPistas = (id: string) => con('readwrite', (t) => t.delete(id)).catch(() => undefined);

export async function leerPistas(id: string): Promise<Separado | null> {
  try {
    const r = (await con('readonly', (t) => t.get(id))) as Partial<Separado> | undefined;
    if (!r || typeof r.sampleRate !== 'number' || typeof r.total !== 'number' || typeof r.desde !== 'number' || !r.pistas) return null;
    for (const p of PISTA_IDS) {
      const x = r.pistas[p];
      if (!x || !(x.left instanceof Int16Array) || !(x.right instanceof Int16Array)) return null;
    }
    const sol = (r as Separado).solista;
    if (sol && !(sol.datos instanceof Int16Array)) delete (r as Partial<Separado>).solista;
    return r as Separado;
  } catch {
    return null;
  }
}
