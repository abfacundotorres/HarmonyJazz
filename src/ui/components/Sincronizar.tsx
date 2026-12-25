import { useState } from 'react';
import { claveValida, ErrorSync } from '../../state/nube';
import { avisarCambios } from '../../state/storage';
import { claveGuardada, conectar, desconectar, enPalabras, sincronizar, ultimaSync } from '../../state/sync';

const CREAR = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'HarmonyJazz', description: 'Sincronizar HarmonyJazz', expires_in: '366', contents: 'write' })}`;
const pedir = (u: string, i?: RequestInit) => fetch(u, i);

function cuando(t: number | null): string {
  if (t === null) return 'Todavía no sincronizaste este equipo.';
  const min = Math.floor((Date.now() - t) / 60000);
  if (min < 1) return 'Sincronizado recién.';
  if (min < 60) return `Última vez: hace ${min} min.`;
  const h = Math.floor(min / 60);
  return h < 24 ? `Última vez: hace ${h} h.` : `Última vez: hace ${Math.floor(h / 24)} ${h < 48 ? 'día' : 'días'}.`;
}

function useSync() {
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');
  const correr = async (antes?: () => Promise<void>) => {
    setOcupado(true);
    setMsg('');
    try {
      await antes?.();
      const r = await sincronizar(localStorage, pedir);
      avisarCambios(r.llego);
      const partes = [r.llego.length ? `Llegó: ${enPalabras(r.llego)}.` : '', r.salio.length ? `Se subió: ${enPalabras(r.salio)}.` : ''].filter(Boolean);
      setMsg(partes.join(' ') || 'Ya estaba todo igual.');
      return true;
    } catch (e) {
      setMsg(e instanceof ErrorSync ? e.message : 'No se pudo sincronizar. No se borró nada; probá de nuevo.');
      return false;
    } finally {
      setOcupado(false);
    }
  };
  return { ocupado, msg, setMsg, correr };
}

/** En Hoy: el botón, sólo si este equipo ya está conectado. */
export function SincronizarHoy() {
  const [conectado] = useState(() => !!claveGuardada(localStorage));
  const { ocupado, msg, correr } = useSync();
  if (!conectado) return null;
  return (
    <div className="syncfila">
      <button onClick={() => void correr()} disabled={ocupado}>{ocupado ? 'Sincronizando…' : 'Sincronizar'}</button>
      <span className="muted small" role="status">{msg || cuando(ultimaSync(localStorage))}</span>
    </div>
  );
}

/** En Más: conectar el equipo con la clave, sincronizar y desconectar. */
export function SincronizarCard() {
  const [conectado, setConectado] = useState(() => !!claveGuardada(localStorage));
  const [clave, setClave] = useState('');
  const { ocupado, msg, setMsg, correr } = useSync();
  const alConectar = async () => {
    const c = clave.trim();
    if (!claveValida(c)) return setMsg('Eso no parece la clave: empieza con github_pat_. Copiala entera.');
    await correr(async () => {
      await conectar(localStorage, pedir, c);
      setConectado(true);
      setClave('');
    });
  };
  const alDesconectar = () => {
    if (!window.confirm('Se borra la clave de este equipo. Tus datos quedan acá y en GitHub. ¿Desconectar?')) return;
    desconectar(localStorage);
    setConectado(false);
    setMsg('Equipo desconectado.');
  };
  return (
    <section className="card" id="sincronizar">
      <h2 className="h3like">Sincronizar compu y celular</h2>
      {conectado ? (
        <>
          <p className="muted small">Trae lo que hiciste en el otro equipo, lo junta con lo de este y sube el resultado. Tocalo al terminar en uno y al empezar en el otro.</p>
          <div className="row">
            <button className="primary" onClick={() => void correr()} disabled={ocupado}>{ocupado ? 'Sincronizando…' : 'Sincronizar'}</button>
            <button onClick={alDesconectar} disabled={ocupado}>Desconectar</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small">Tus datos se guardan en tu repositorio privado de GitHub. Hacé esto una vez en cada equipo:</p>
          <ol className="small">
            <li><a href={CREAR} target="_blank" rel="noopener noreferrer">Crear la clave en GitHub</a> (se abre en otra pestaña).</li>
            <li>En «Repository access» elegí <b>Only select repositories</b> y marcá <b>harmonyjazz-datos</b>.</li>
            <li>En «Permissions», <b>Contents</b> tiene que decir <b>Read and write</b>.</li>
            <li>Tocá «Generate token», copiá la clave y pegala acá.</li>
          </ol>
          <label>
            Clave de GitHub
            <input type="password" autoComplete="off" spellCheck={false} value={clave} onChange={(e) => setClave(e.target.value)} placeholder="github_pat_…" />
          </label>
          <p className="muted small">La clave queda sólo en este navegador. No la pegues en ningún otro lado.</p>
          <div className="row">
            <button className="primary" onClick={() => void alConectar()} disabled={ocupado || !clave.trim()}>{ocupado ? 'Conectando…' : 'Conectar y sincronizar'}</button>
          </div>
        </>
      )}
      <p className="muted small" role="status">{msg || (conectado ? cuando(ultimaSync(localStorage)) : '')}</p>
      <p className="muted small">Los audios se mandan uno por uno desde <a href="#/transcribir">Transcribir</a>, con sus pasajes y pistas separadas. Las tomas grabadas no viajan, y cada equipo conserva su volumen, su mezcla y su tamaño de atril. Si editás el mismo tema en los dos, quedan las dos versiones.</p>
    </section>
  );
}
