import { useCallback, useEffect, useRef, useState } from 'react';
import { desempaquetar, empaquetar, puedeComprimir } from '../../../separar/compacto';
import { bytesPistas, guardarPistas, hayLugar, huellaDe, leerPistas } from '../../../separar/pistas';
import { type AudioRemoto, bajarAudio, borrarAudio, enviarAudio, listarAudios } from '../../../state/audiosNube';
import { comprobar, ErrorSync } from '../../../state/nube';
import { claveGuardada } from '../../../state/sync';
import { getBlob, ponerTrack, saveMeta, type TrackMeta } from '../../../transcribe/audioStore';

const pedir = (u: string, i?: RequestInit) => fetch(u, i);
const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} MB`;

/** Qué versión de cada audio se mandó o se bajó por última vez acá (fuera de los datos: es de este equipo). */
const VISTOS = 'hj:audios-vistos';
const leerVistos = (): Record<string, string> => {
  try {
    const v = JSON.parse(localStorage.getItem(VISTOS) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
};
const anotarVisto = (id: string, commit: string) => {
  try {
    localStorage.setItem(VISTOS, JSON.stringify({ ...leerVistos(), [id]: commit }));
  } catch {
    /* sin lugar: a lo sumo se juntan las fichas de más */
  }
};

/** Mandar audios (con pasajes y pistas separadas) al otro equipo y bajar los que llegaron. */
export function AudiosCompartidos({ tracks, abierto, alCambiar }: { tracks: TrackMeta[] | null; abierto: string | null; alCambiar: () => Promise<void> }) {
  const [clave] = useState(() => claveGuardada(localStorage));
  const [remotos, setRemotos] = useState<AudioRemoto[] | null>(null);
  const [msg, setMsg] = useState('');
  const [trabajo, setTrabajo] = useState<{ id: string; texto: string; fraccion: number } | null>(null);
  const corte = useRef<AbortController | null>(null);

  const mirar = useCallback(async () => {
    if (!clave) return;
    try {
      setRemotos(await listarAudios(pedir, clave));
    } catch (e) {
      setMsg(e instanceof ErrorSync ? e.message : 'No se pudo ver qué hay en GitHub.');
    }
  }, [clave]);
  useEffect(() => {
    void mirar();
    return () => corte.current?.abort();
  }, [mirar]);

  if (!clave) {
    return (
      <section className="card" id="audios-compartidos">
        <h2 className="h3like">Pasar audios al otro equipo</h2>
        <p className="muted small">Con los dos equipos conectados podés mandar un audio con sus pasajes y sus pistas ya separadas.</p>
        <p><a className="button" href="#/mas">Conectar en Más</a></p>
      </section>
    );
  }

  const hacer = async (id: string, f: (avance: (texto: string, fraccion: number) => void, s: AbortSignal) => Promise<string>) => {
    const c = new AbortController();
    corte.current = c;
    setMsg('');
    setTrabajo({ id, texto: 'Preparando', fraccion: 0 });
    try {
      await comprobar(pedir, clave);
      setMsg(await f((texto, fraccion) => !c.signal.aborted && setTrabajo({ id, texto, fraccion }), c.signal));
    } catch (e) {
      setMsg((e as Error).name === 'AbortError' ? 'Cancelado.' : ((e as Error).message || 'No se pudo completar. Probá de nuevo.'));
    } finally {
      corte.current = null;
      setTrabajo(null);
      await alCambiar();
      await mirar();
    }
  };

  const enviar = (t: TrackMeta) =>
    hacer(t.id, async (avance, s) => {
      const blob = await getBlob(t.id);
      if (!blob) throw new Error('No se encontró el archivo de este audio.');
      const sep = await leerPistas(t.id);
      if (sep && !puedeComprimir()) throw new Error('Este navegador no puede comprimir las pistas. Probá con Chrome actualizado.');
      // se vuelve a mirar: el otro equipo pudo mandarlo recién
      const remoto = (await listarAudios(pedir, clave)).find((r) => r.id === t.id) ?? null;
      const r = await enviarAudio(pedir, clave, {
        meta: t, blob, remoto, visto: leerVistos()[t.id] ?? null, avance, corte: s,
        pistas: sep ? { huella: huellaDe(sep), armar: (a) => empaquetar(sep, a, s) } : null,
      });
      if (r.meta !== t && abierto !== t.id) await saveMeta(r.meta);
      anotarVisto(t.id, r.commit);
      return `«${t.name}» ya está para el otro equipo${sep ? ', con sus pistas' : ''}.`;
    });

  const bajar = (a: AudioRemoto) =>
    hacer(a.id, async (avance, s) => {
      const mio = tracks?.find((t) => t.id === a.id);
      const blob = mio ? await getBlob(a.id) : null;
      const sep = mio ? await leerPistas(a.id) : null;
      const r = await bajarAudio(pedir, clave, a, mio && blob ? { meta: mio, blob, huellaPistas: sep ? huellaDe(sep) : null } : null, avance, s);
      let aviso = '';
      let nuevas = null;
      if (r.pistas) {
        avance('Abriendo las pistas', 0);
        nuevas = await desempaquetar(r.pistas, (x) => avance('Abriendo las pistas', x));
        if (s.aborted) throw new DOMException('Cancelado', 'AbortError');
        if (!(await hayLugar(bytesPistas(nuevas) + r.blob.size))) throw new Error(`No hay lugar: hacen falta unos ${mb(bytesPistas(nuevas) + r.blob.size)}. Borrá algún audio y probá de nuevo.`);
      }
      await ponerTrack(r.meta, r.blob);
      if (nuevas) await guardarPistas(a.id, nuevas, a.pistas!.huella);
      if (nuevas) aviso = ', con sus pistas separadas';
      anotarVisto(a.id, a.commit);
      return `«${a.name}» listo${aviso}. Abrilo desde la lista.`;
    });

  const borrar = (a: AudioRemoto) => {
    if (!window.confirm(`¿Sacar «${a.name}» de GitHub? En los equipos que ya lo tienen no se borra.`)) return;
    void hacer(a.id, async () => {
      await borrarAudio(pedir, clave, a.id);
      return `«${a.name}» ya no está en GitHub.`;
    });
  };

  const vistos = leerVistos();
  const deAca = new Set((tracks ?? []).map((t) => t.id));
  const enNube = new Map((remotos ?? []).map((r) => [r.id, r]));
  const llegaron = (remotos ?? []).filter((r) => !deAca.has(r.id) || vistos[r.id] !== r.commit);
  const total = (remotos ?? []).reduce((n, r) => n + r.bytes, 0);
  const ocupado = trabajo !== null;
  return (
    <section className="card" id="audios-compartidos">
      <h2 className="h3like">Pasar audios al otro equipo</h2>
      <p className="muted small">Va el audio con sus pasajes, marcadores, grilla, acordes y pistas separadas (comprimidas). Conviene usar wifi y no cerrar la pantalla hasta que termine.</p>
      {trabajo && (
        <div role="status">
          <p>{trabajo.texto}… {Math.round(trabajo.fraccion * 100)} %</p>
          <progress value={trabajo.fraccion} max={1} aria-label={trabajo.texto} style={{ width: '100%' }} />
          <p><button onClick={() => corte.current?.abort()}>Cancelar</button></p>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
      {llegaron.length > 0 && (
        <>
          <h3>Para bajar acá</h3>
          <ul className="compartidos">
            {llegaron.map((r) => (
              <li key={r.id}>
                <span><b>{r.name}</b> <small className="muted">{mb(r.bytes)}{r.pistas ? ' · con pistas' : ''}</small></span>
                <button className="primary" disabled={ocupado || abierto === r.id} onClick={() => void bajar(r)} aria-label={`${deAca.has(r.id) ? 'Actualizar' : 'Bajar'} ${r.name}`}>{deAca.has(r.id) ? 'Actualizar' : 'Bajar'}</button>
              </li>
            ))}
          </ul>
          {llegaron.some((r) => r.id === abierto) && <p className="muted small">Para actualizar el audio que tenés abierto, cerralo primero.</p>}
        </>
      )}
      {tracks && tracks.length > 0 && remotos && (
        <>
          <h3>Los de este equipo</h3>
          <ul className="compartidos">
            {tracks.map((t) => {
              const r = enNube.get(t.id);
              return (
                <li key={t.id}>
                  <span><b>{t.name}</b> <small className="muted">{r ? 'en GitHub' : 'sólo acá'}</small></span>
                  <button disabled={ocupado} onClick={() => void enviar(t)} aria-label={`${r ? 'Enviar de nuevo' : 'Enviar'} ${t.name}`}>{r ? 'Enviar de nuevo' : 'Enviar'}</button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {remotos && remotos.length > 0 && (
        <details>
          <summary>En GitHub: {remotos.length} {remotos.length === 1 ? 'audio' : 'audios'}, {mb(total)}</summary>
          <p className="muted small">GitHub recomienda no pasar de 1 GB. Sacá los que ya bajaste en los dos equipos; puede tardar en liberar el lugar.</p>
          <ul className="compartidos">
            {remotos.map((r) => (
              <li key={r.id}>
                <span>{r.name} <small className="muted">{mb(r.bytes)}</small></span>
                <button disabled={ocupado} onClick={() => borrar(r)} aria-label={`Sacar ${r.name}`}>Sacar</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
