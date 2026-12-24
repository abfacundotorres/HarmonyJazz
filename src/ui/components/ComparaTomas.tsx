import { useEffect, useState } from 'react';
import { CUALES, type Cual } from '../../content/tomas';
import { blobToWav } from '../../pitch/wav';
import { almacenToma } from '../../state/blobStore';
import { dayNum } from '../../state/progress';
import { useTomas } from '../hooks';

const NOMBRE: Record<Cual, string> = { primera: 'Primera toma', ahora: 'Toma de ahora' };
const fecha = (dia: number) => new Date(dia * 86400000).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** En «Tu toma» de un tema propio: guardarla como la primera o como la de ahora, para compararlas en Temas. */
export function GuardarParaComparar({ id, blob }: { id: string; blob: Blob }) {
  const [tomas, setTomas] = useTomas();
  const [msg, setMsg] = useState('');
  const hay = tomas[id] ?? {};
  const guardar = async (cual: Cual) => {
    if (cual === 'primera' && hay.primera !== undefined && !window.confirm(`Ya hay una primera toma del ${fecha(hay.primera)}. ¿Reemplazarla?`)) return;
    try {
      await almacenToma(id, cual).guardar({ name: cual, type: blob.type, blob });
      setTomas((t) => ({ ...t, [id]: { ...t[id], [cual]: dayNum() } }));
      setMsg(`Guardada como «${NOMBRE[cual].toLowerCase()}». Las comparás en Temas, en la tarjeta de este tema.`);
    } catch (e) {
      setMsg(`No se pudo guardar: ${(e as Error).message}`);
    }
  };
  return (
    <>
      <button onClick={() => void guardar('primera')}>{hay.primera === undefined ? 'Guardar como primera toma' : 'Reemplazar la primera toma'}</button>
      <button onClick={() => void guardar('ahora')}>Guardar como toma de ahora</button>
      {msg && <p role="status" className="small">{msg}</p>}
    </>
  );
}

/** En la tarjeta del tema: la primera toma y la de ahora, una al lado de la otra. Se cargan recién al abrir. */
export function ComparaTomas({ id, name }: { id: string; name: string }) {
  const [tomas, setTomas] = useTomas();
  const [abierto, setAbierto] = useState(false);
  const hay = tomas[id];
  if (!hay) return null;
  const borrar = (cual: Cual) => {
    if (!window.confirm(`¿Borrar la ${NOMBRE[cual].toLowerCase()} de ${name}?`)) return;
    void almacenToma(id, cual).borrar().catch(() => undefined);
    setTomas((t) => {
      const { [cual]: _fuera, ...queda } = t[id] ?? {};
      const { [id]: _tema, ...resto } = t;
      return Object.keys(queda).length ? { ...resto, [id]: queda } : resto;
    });
  };
  return (
    <details className="retos-tema" onToggle={(e) => setAbierto((e.target as HTMLDetailsElement).open)}>
      <summary>Antes y ahora</summary>
      {abierto && CUALES.map((c) => (
        <div key={c} className="toma-comparada">
          <b>{NOMBRE[c]}</b> {hay[c] !== undefined && <span className="muted small">{fecha(hay[c])}</span>}
          {hay[c] === undefined
            ? <p className="muted small">Todavía no hay. Grabala en el Play-along y guardala desde «Tu toma».</p>
            : (
              <>
                <Audio key={hay[c]} id={id} cual={c} label={`${NOMBRE[c]} de ${name}`} />
                <button onClick={() => borrar(c)} aria-label={`Borrar la ${NOMBRE[c].toLowerCase()} de ${name}`}>Borrar</button>
              </>
            )}
        </div>
      ))}
      {abierto && <p className="muted small">El audio queda sólo en este navegador y no entra en la copia de seguridad. Para conservarlo, guardá la toma también en Transcribir.</p>}
    </details>
  );
}

function Audio({ id, cual, label }: { id: string; cual: Cual; label: string }) {
  const [url, setUrl] = useState<string | null>('');
  useEffect(() => {
    let vivo = true;
    let u = '';
    almacenToma(id, cual).leer().then(async (a) => {
      // en WAV, para que el reproductor sepa la duración y se pueda adelantar
      const wav = a && (await blobToWav(a.blob));
      if (!vivo) return;
      u = wav ? URL.createObjectURL(wav) : '';
      setUrl(u || null);
    }).catch(() => vivo && setUrl(null));
    return () => { vivo = false; if (u) URL.revokeObjectURL(u); };
  }, [id, cual]);
  if (url === null) return <p className="muted small">El audio no está en este navegador.</p>;
  return url ? <audio src={url} controls aria-label={label} style={{ width: '100%' }} /> : <p className="muted small">Cargando…</p>;
}
