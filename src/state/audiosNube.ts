/**
 * Audios para el otro equipo. Cada uno va en su propia rama del repositorio de datos (`audio-…`), con un solo commit sin historia: al
 * reemplazarlo o borrarlo no queda enganchado a nada y GitHub puede limpiarlo. El mensaje del commit lleva el índice (qué partes lo forman).
 */
import { ErrorSync, bytesABase64, pedir, type Pedir } from './nube';
import { type AcordesGuardados, normalizeMeta, type TrackMeta } from '../transcribe/audioStore';

const PARTE = 12 * 1024 * 1024;
/** Tope por audio (con sus pistas). */
export const MAX_SUBIDA = 200 * 1024 * 1024;

interface Trozo {
  sha: string;
  bytes: number;
}
interface Archivo {
  /** Para no volver a subir lo que ya está igual. */
  huella: string;
  partes: Trozo[];
}
interface Indice {
  v: 1;
  id: string;
  name: string;
  type: string;
  duration?: number;
  enviado: number;
  ficha: string;
  original: Archivo;
  pistas?: Archivo;
}
export interface AudioRemoto extends Indice {
  commit: string;
  bytes: number;
}
export type AvanceAudio = (texto: string, fraccion: number) => void;

const ID = /^a:[a-z0-9]{4,30}$/;
const SHA = /^[0-9a-f]{40}$/;
const rama = (id: string) => `audio-${id.slice(2)}`;
const cortado = (s?: AbortSignal) => {
  if (s?.aborted) throw new DOMException('Cancelado', 'AbortError');
};
const pesoDe = (a?: Archivo) => (a?.partes ?? []).reduce((n, p) => n + p.bytes, 0);

const archivoOk = (a: unknown): a is Archivo => {
  const x = a as Archivo | null;
  return !!x && typeof x.huella === 'string' && Array.isArray(x.partes) && x.partes.length > 0 && x.partes.every((p) => p && SHA.test(p.sha) && Number.isFinite(p.bytes) && p.bytes >= 0);
};
export function leerIndice(mensaje: string, commit: string): AudioRemoto | null {
  try {
    const i = JSON.parse(mensaje.slice(mensaje.indexOf('{'))) as Indice;
    if (i.v !== 1 || !ID.test(i.id) || typeof i.name !== 'string' || typeof i.type !== 'string' || !SHA.test(i.ficha) || !archivoOk(i.original) || (i.pistas !== undefined && !archivoOk(i.pistas))) return null;
    return { ...i, name: i.name.slice(0, 120), duration: typeof i.duration === 'number' ? i.duration : undefined, commit, bytes: pesoDe(i.original) + pesoDe(i.pistas) };
  } catch {
    return null;
  }
}

async function json<T>(f: Pedir, clave: string, ruta: string, init?: RequestInit): Promise<T> {
  const r = await pedir(f, clave, ruta, init);
  if (!r.ok) throw new ErrorSync(`GitHub respondió con un error (${r.status}). Probá más tarde.`);
  return (await r.json()) as T;
}
const mandar = <T>(f: Pedir, clave: string, ruta: string, cuerpo: unknown, method = 'POST') => json<T>(f, clave, ruta, { method, body: JSON.stringify(cuerpo) });

/** Los índices ya leídos: un commit no cambia nunca. */
const vistos = new Map<string, AudioRemoto | null>();

export async function listarAudios(f: Pedir, clave: string): Promise<AudioRemoto[]> {
  const refs: { ref: string; object: { sha: string } }[] = [];
  for (let p = 1; p <= 10; p++) {
    const l = await json<typeof refs>(f, clave, `/git/matching-refs/heads/audio-?per_page=100&page=${p}`);
    refs.push(...l);
    if (l.length < 100) break;
  }
  const out = await Promise.all(
    refs.map(async (r) => {
      const c = r.object.sha;
      if (!vistos.has(c)) vistos.set(c, leerIndice((await json<{ message: string }>(f, clave, `/git/commits/${c}`)).message, c));
      const a = vistos.get(c) ?? null;
      return a && r.ref === `refs/heads/${rama(a.id)}` ? a : null;
    }),
  );
  return out.filter((a) => a !== null).sort((a, b) => b.enviado - a.enviado);
}

const subirTrozo = async (f: Pedir, clave: string, b: Uint8Array) => (await mandar<{ sha: string }>(f, clave, '/git/blobs', { content: bytesABase64(b), encoding: 'base64' })).sha;
async function subirArchivo(f: Pedir, clave: string, b: Blob, huella: string, avance: (fr: number) => void, corte?: AbortSignal): Promise<Archivo> {
  const partes: Trozo[] = [];
  for (let i = 0; i < b.size; i += PARTE) {
    cortado(corte);
    const x = new Uint8Array(await b.slice(i, i + PARTE).arrayBuffer());
    partes.push({ sha: await subirTrozo(f, clave, x), bytes: x.length });
    avance(Math.min(1, (i + PARTE) / b.size));
  }
  return { huella, partes };
}
async function bajarTrozo(f: Pedir, clave: string, sha: string): Promise<Blob> {
  const r = await pedir(f, clave, `/git/blobs/${sha}`, {}, 'application/vnd.github.raw+json');
  if (!r.ok) throw new ErrorSync('No se pudo bajar el audio completo. Probá de nuevo.');
  return r.blob();
}
async function bajarArchivo(f: Pedir, clave: string, a: Archivo, type: string, avance: (fr: number) => void, corte?: AbortSignal): Promise<Blob> {
  const xs: Blob[] = [];
  for (const [i, p] of a.partes.entries()) {
    cortado(corte);
    const b = await bajarTrozo(f, clave, p.sha);
    if (b.size !== p.bytes) throw new ErrorSync('El audio llegó incompleto. Probá de nuevo.');
    xs.push(b);
    avance((i + 1) / a.partes.length);
  }
  return new Blob(xs, { type });
}

const union = <T>(a: T[], b: T[], clave: (x: T) => string): T[] => [...new Map([...b, ...a].map((x) => [clave(x), x])).values()];
/** Junta la ficha propia con la del otro equipo: no se pierde ningún pasaje, marcador ni apunte de ninguno; en lo demás manda `a`. */
export function juntarFichas(a: TrackMeta, b: TrackMeta): TrackMeta {
  const text = !b.text || a.text.includes(b.text) ? a.text : !a.text || b.text.includes(a.text) ? b.text : `${a.text}\n\n${b.text}`;
  const acordes: AcordesGuardados | undefined = a.acordes ?? b.acordes;
  return {
    ...a,
    loops: union(a.loops, b.loops, (l) => l.id).sort((x, y) => x.start - y.start),
    markers: union(a.markers, b.markers, (m) => `${m.t}|${m.name}`).sort((x, y) => x.t - y.t),
    grid: a.grid ?? b.grid,
    text: text.slice(0, 5000),
    ...(acordes ? { acordes } : {}),
  };
}

async function leerFicha(f: Pedir, clave: string, a: AudioRemoto): Promise<TrackMeta> {
  let m: TrackMeta;
  try {
    m = JSON.parse(await (await bajarTrozo(f, clave, a.ficha)).text()) as TrackMeta;
  } catch (e) {
    if (e instanceof ErrorSync) throw e;
    throw new ErrorSync('La ficha del audio está dañada.');
  }
  return normalizeMeta({ ...m, id: a.id, name: a.name, type: a.type, size: pesoDe(a.original) });
}

export interface PistasParaEnviar {
  huella: string;
  armar: (avance: (fr: number) => void) => Promise<Blob>;
}

/** Manda un audio (o lo actualiza). Devuelve la ficha que quedó (con lo que hubiera sumado el otro equipo) y el commit. */
export async function enviarAudio(
  f: Pedir,
  clave: string,
  o: { meta: TrackMeta; blob: Blob; pistas: PistasParaEnviar | null; remoto: AudioRemoto | null; visto: string | null; avance: AvanceAudio; corte?: AbortSignal; ahora?: number },
): Promise<{ meta: TrackMeta; commit: string }> {
  const { remoto, avance, corte } = o;
  if (!ID.test(o.meta.id)) throw new ErrorSync('Este audio no se puede enviar.');
  if (o.blob.size > MAX_SUBIDA) throw new ErrorSync(`El audio pesa ${Math.round(o.blob.size / 1048576)} MB; se pueden enviar hasta ${MAX_SUBIDA / 1048576} MB.`);
  // si el otro equipo lo cambió y acá no se bajó, se juntan las dos fichas en vez de pisar la suya
  const meta = remoto && remoto.commit !== o.visto ? juntarFichas(o.meta, await leerFicha(f, clave, remoto)) : o.meta;
  const huella = `${o.blob.size}|${o.blob.type}`;
  const original = remoto?.original.huella === huella ? remoto.original : await subirArchivo(f, clave, o.blob, huella, (x) => avance('Subiendo el audio', x), corte);
  let pistas = remoto?.pistas;
  if (o.pistas && pistas?.huella !== o.pistas.huella) {
    const b = await o.pistas.armar((x) => avance('Comprimiendo las pistas', x));
    if (o.blob.size + b.size > MAX_SUBIDA) throw new ErrorSync(`Con las pistas pesa más de ${MAX_SUBIDA / 1048576} MB: no se puede enviar.`);
    pistas = await subirArchivo(f, clave, b, o.pistas.huella, (x) => avance('Subiendo las pistas', x), corte);
  }
  cortado(corte);
  avance('Terminando', 1);
  const ficha = await subirTrozo(f, clave, new TextEncoder().encode(JSON.stringify(meta)));
  const indice: Indice = { v: 1, id: meta.id, name: meta.name, type: o.blob.type || meta.type, ...(meta.duration ? { duration: meta.duration } : {}), enviado: o.ahora ?? Date.now(), ficha, original, ...(pistas ? { pistas } : {}) };
  const entrada = (path: string, sha: string) => ({ path, mode: '100644', type: 'blob', sha });
  const tree = [entrada('ficha.json', ficha), ...original.partes.map((p, i) => entrada(`original-${i}`, p.sha)), ...(pistas?.partes ?? []).map((p, i) => entrada(`pistas-${i}`, p.sha))];
  const t = await mandar<{ sha: string }>(f, clave, '/git/trees', { tree });
  const c = await mandar<{ sha: string }>(f, clave, '/git/commits', { message: `Audio\n\n${JSON.stringify(indice)}`, tree: t.sha, parents: [] });
  if (remoto) await mandar(f, clave, `/git/refs/heads/${rama(meta.id)}`, { sha: c.sha, force: true }, 'PATCH');
  else await mandar(f, clave, '/git/refs', { ref: `refs/heads/${rama(meta.id)}`, sha: c.sha });
  return { meta, commit: c.sha };
}

/** Baja un audio. Lo que ya está igual en este equipo (`tengo`) no se vuelve a bajar. */
export async function bajarAudio(
  f: Pedir,
  clave: string,
  a: AudioRemoto,
  tengo: { meta: TrackMeta; blob: Blob; huellaPistas: string | null } | null,
  avance: AvanceAudio,
  corte?: AbortSignal,
): Promise<{ meta: TrackMeta; blob: Blob; pistas: Blob | null }> {
  const llega = await leerFicha(f, clave, a);
  const blob = tengo && a.original.huella === `${tengo.blob.size}|${tengo.blob.type}` ? tengo.blob : await bajarArchivo(f, clave, a.original, a.type, (x) => avance('Bajando el audio', x), corte);
  const pistas = a.pistas && a.pistas.huella !== tengo?.huellaPistas ? await bajarArchivo(f, clave, a.pistas, 'application/octet-stream', (x) => avance('Bajando las pistas', x), corte) : null;
  return { meta: tengo ? juntarFichas({ ...llega, opened: tengo.meta.opened }, tengo.meta) : llega, blob, pistas };
}

export async function borrarAudio(f: Pedir, clave: string, id: string): Promise<void> {
  const r = await pedir(f, clave, `/git/refs/heads/${rama(id)}`, { method: 'DELETE' });
  if (!r.ok && r.status !== 404 && r.status !== 422) throw new ErrorSync(`GitHub respondió con un error (${r.status}). Probá más tarde.`);
}
