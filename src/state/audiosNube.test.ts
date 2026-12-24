import { describe, expect, it } from 'vitest';
import { normalizeMeta, type TrackMeta } from '../transcribe/audioStore';
import { bajarAudio, borrarAudio, enviarAudio, juntarFichas, leerIndice, listarAudios, type PistasParaEnviar } from './audiosNube';
import type { Pedir } from './nube';

const CLAVE = 'github_pat_x';
const meta = (o: Partial<TrackMeta> = {}) => normalizeMeta({ id: 'a:abc123', name: 'Tema ñ', size: 3, type: 'audio/mpeg', added: 1, opened: 1, ...o } as TrackMeta);
/** Git de mentira: blobs, commits y ramas. */
function git() {
  const g = { blobs: new Map<string, Buffer>(), commits: new Map<string, string>(), refs: new Map<string, string>(), n: 0, subidas: 0 };
  const sha = () => (++g.n).toString(16).padStart(40, '0');
  const f: Pedir = async (url, init) => {
    const ruta = url.replace(/^.*harmonyjazz-datos/, '');
    const j = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
    const b = init?.body ? JSON.parse(String(init.body)) : {};
    const m = init?.method ?? 'GET';
    if (m === 'POST' && ruta === '/git/blobs') {
      const s = sha();
      g.blobs.set(s, Buffer.from(b.content, 'base64'));
      g.subidas++;
      return j({ sha: s }, 201);
    }
    if (m === 'POST' && ruta === '/git/trees') return b.tree.every((t: { sha: string }) => g.blobs.has(t.sha)) ? j({ sha: sha() }, 201) : j({}, 422);
    if (m === 'POST' && ruta === '/git/commits') {
      const s = sha();
      g.commits.set(s, b.message);
      return j({ sha: s }, 201);
    }
    if (m === 'POST' && ruta === '/git/refs') return g.refs.has(b.ref) ? j({}, 422) : (g.refs.set(b.ref, b.sha), j({}, 201));
    if (ruta.startsWith('/git/refs/')) {
      const r = ruta.slice(5);
      if (!g.refs.has(r)) return j({}, 422);
      if (m === 'DELETE') return g.refs.delete(r), new Response(null, { status: 204 });
      return g.refs.set(r, b.sha), j({});
    }
    if (ruta.startsWith('/git/matching-refs/')) return j([...g.refs].map(([ref, s]) => ({ ref, object: { sha: s } })));
    if (ruta.startsWith('/git/commits/')) return j({ message: g.commits.get(ruta.slice(13)) });
    if (ruta.startsWith('/git/blobs/')) return new Response(new Uint8Array(g.blobs.get(ruta.slice(11))!));
    return j({}, 404);
  };
  return { g, f };
}
const audio = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' });
const pistas = (h: string): PistasParaEnviar => ({ huella: h, armar: async () => new Blob([h]) });
const nada = () => undefined;

describe('audios entre equipos', () => {
  it('manda y baja un audio con su ficha y sus pistas', async () => {
    const { f } = git();
    const m = meta({ loops: [{ id: 'l1', name: 'Puente', start: 1, end: 2 }] });
    const r = await enviarAudio(f, CLAVE, { meta: m, blob: audio, pistas: pistas('h1'), remoto: null, visto: null, avance: nada });
    const [a] = await listarAudios(f, CLAVE);
    expect(a).toMatchObject({ id: m.id, name: 'Tema ñ', commit: r.commit, bytes: 5 });
    const b = await bajarAudio(f, CLAVE, a, null, nada);
    expect([...new Uint8Array(await b.blob.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(b.blob.type).toBe('audio/mpeg');
    expect(await b.pistas!.text()).toBe('h1');
    expect(b.meta.loops).toEqual(m.loops);
  });
  it('al reenviar sólo sube lo que cambió, y al bajar no repite lo que ya está', async () => {
    const { f, g } = git();
    await enviarAudio(f, CLAVE, { meta: meta(), blob: audio, pistas: pistas('h1'), remoto: null, visto: null, avance: nada });
    let [a] = await listarAudios(f, CLAVE);
    const antes = g.subidas;
    await enviarAudio(f, CLAVE, { meta: meta({ text: 'nota' }), blob: audio, pistas: { huella: 'h1', armar: () => Promise.reject(new Error('no')) }, remoto: a, visto: a.commit, avance: nada });
    expect(g.subidas - antes).toBe(1);
    expect(g.refs.size).toBe(1);
    [a] = await listarAudios(f, CLAVE);
    const b = await bajarAudio(f, CLAVE, a, { meta: meta(), blob: audio, huellaPistas: 'h1' }, nada);
    expect(b.blob).toBe(audio);
    expect(b.pistas).toBeNull();
    expect(b.meta.text).toBe('nota');
  });
  it('si el otro equipo lo cambió y no se bajó, junta los pasajes en vez de pisarlos', async () => {
    const { f } = git();
    const l = (id: string, start: number) => ({ id, name: id, start, end: start + 1 });
    await enviarAudio(f, CLAVE, { meta: meta({ loops: [l('compu', 5)], text: 'uno' }), blob: audio, pistas: null, remoto: null, visto: null, avance: nada });
    const [a] = await listarAudios(f, CLAVE);
    const r = await enviarAudio(f, CLAVE, { meta: meta({ loops: [l('celu', 2)], text: 'dos' }), blob: audio, pistas: null, remoto: a, visto: 'otro', avance: nada });
    expect(r.meta.loops.map((x) => x.id)).toEqual(['celu', 'compu']);
    expect(r.meta.text).toBe('dos\n\nuno');
    // si ya lo había visto, lo borrado acá queda borrado
    const r2 = await enviarAudio(f, CLAVE, { meta: meta(), blob: audio, pistas: null, remoto: (await listarAudios(f, CLAVE))[0], visto: r.commit, avance: nada });
    expect(r2.meta.loops).toEqual([]);
  });
  it('cancelar no deja nada publicado', async () => {
    const { f, g } = git();
    const c = new AbortController();
    c.abort();
    await expect(enviarAudio(f, CLAVE, { meta: meta(), blob: audio, pistas: null, remoto: null, visto: null, avance: nada, corte: c.signal })).rejects.toThrow('Cancelado');
    expect(g.refs.size).toBe(0);
  });
  it('sacarlo de GitHub lo quita de la lista', async () => {
    const { f } = git();
    await enviarAudio(f, CLAVE, { meta: meta(), blob: audio, pistas: null, remoto: null, visto: null, avance: nada });
    await borrarAudio(f, CLAVE, 'a:abc123');
    expect(await listarAudios(f, CLAVE)).toEqual([]);
    await borrarAudio(f, CLAVE, 'a:abc123');
  });
  it('un índice raro se ignora', () => {
    expect(leerIndice('Initial commit', 'c')).toBeNull();
    expect(leerIndice('Audio\n\n{"v":1,"id":"../x"}', 'c')).toBeNull();
  });
  it('juntar una ficha consigo misma no duplica nada', () => {
    const m = meta({ text: 'a', loops: [{ id: 'l', name: 'l', start: 0, end: 1 }], markers: [{ t: 1, name: 'x' } as TrackMeta['markers'][number]] });
    expect(juntarFichas(m, m)).toEqual(m);
  });
});
