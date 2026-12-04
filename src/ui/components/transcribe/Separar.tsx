import { useEffect, useRef, useState } from 'react';
import { almacenSeparador, revisarArchivoModelo } from '../../../separar/modelo';
import { aWav, mezclar, PISTAS, TODAS, type Ganancias, type PistaId, type Separado } from '../../../separar/mezcla';
import { fmtTime } from '../../../transcribe/regions';

const MB = (n: number) => `${Math.round(n / 1048576)} MB`;

/** «Separar instrumentos»: el modelo de IA (que elige el usuario) separa el audio en pistas y se arma la mezcla que suena. */
export function Separar({
  original,
  tramo,
  usando,
  onUsar,
  sep,
  setSep,
  g,
  setG,
}: {
  /** Las pistas viven fuera: al cambiar el audio se vuelve a armar el reproductor y esta pantalla se crea de nuevo. */
  sep: Separado | null;
  setSep: (s: Separado | null) => void;
  g: Ganancias;
  setG: (g: Ganancias) => void;
  original: Blob;
  tramo: { start: number; end: number } | null;
  usando: string | null;
  onUsar: (b: Blob | null, etiqueta: string) => void;
}) {
  const [modelo, setModelo] = useState<{ name: string; blob: Blob } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState<{ fraccion: number; texto: string } | null>(null);
  const cancel = useRef<AbortController | null>(null);

  useEffect(() => {
    let vivo = true;
    void almacenSeparador.leer().then((a) => vivo && a && setModelo({ name: a.name, blob: a.blob }));
    return () => {
      vivo = false;
      cancel.current?.abort();
    };
  }, []);

  const elegirModelo = async (f: File | undefined) => {
    if (!f) return;
    const mal = revisarArchivoModelo(f);
    if (mal) return setError(mal);
    setError(null);
    setAviso(null);
    setModelo({ name: f.name, blob: f });
    try {
      await almacenSeparador.guardar({ name: f.name, type: 'application/octet-stream', blob: f });
      setAviso('Modelo guardado en este navegador: no hace falta volver a elegirlo.');
    } catch {
      setAviso('El navegador no dejó guardar el modelo (poco espacio): se usa esta vez y tendrás que elegirlo de nuevo.');
    }
  };

  const separarYa = async () => {
    if (!modelo) return;
    setError(null);
    setAviso(null);
    const c = new AbortController();
    cancel.current = c;
    setTrabajando({ fraccion: 0, texto: 'Empezando…' });
    try {
      const { separar } = await import('../../../separar/separar');
      const r = await separar({ audio: original, modelo: modelo.blob, desde: tramo?.start, hasta: tramo?.end, progreso: setTrabajando, cancelar: c.signal });
      setSep(r);
      setG(TODAS);
    } catch (e) {
      setError((e as Error).message || 'No se pudo separar.');
    } finally {
      setTrabajando(null);
    }
  };

  const aplicar = () => {
    if (!sep) return;
    const m = mezclar(sep, g);
    const activas = PISTAS.filter((p) => g[p.id] > 0).map((p) => p.label);
    onUsar(aWav(m.left, m.right, sep.sampleRate), activas.length ? `Suenan: ${activas.join(', ')}` : 'Silencio');
  };

  return (
    <>
      <p className="muted small">
        Un modelo de IA (HTDemucs) separa el audio en cuatro pistas y vos elegís cuáles suenan; después todo lo demás (onda, loops, notas) trabaja sobre esa mezcla. Corre en
        este aparato y no sube nada. <b>No separa piano de trompeta:</b> en el jazz ambos caen en «Otros». Es lento: en un teléfono puede tardar muchos minutos; mejor en
        la compu y con un pasaje marcado.
      </p>

      <div className="row">
        <label className="button filebtn">
          {modelo ? 'Cambiar el modelo (.onnx)' : 'Elegir el modelo (.onnx)'}
          <input type="file" accept=".onnx" hidden onChange={(e) => { void elegirModelo(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {modelo && (
          <button onClick={() => { void almacenSeparador.borrar(); setModelo(null); setAviso('Modelo borrado de este navegador.'); }}>Borrar el modelo</button>
        )}
      </div>
      <p className="muted small" role="status">{modelo ? `Modelo: ${modelo.name} (${MB(modelo.blob.size)})` : 'Todavía no elegiste el modelo. Mirá abajo de dónde bajarlo.'}</p>

      <div className="row">
        <button className="primary" onClick={() => void separarYa()} disabled={!modelo || !!trabajando}>
          {trabajando ? 'Separando…' : tramo ? `Separar la selección (${fmtTime(tramo.end - tramo.start, 0)})` : 'Separar todo el audio'}
        </button>
        {trabajando && <button onClick={() => cancel.current?.abort()}>Cancelar</button>}
      </div>
      {trabajando && (
        <p role="status">
          <progress value={trabajando.fraccion} max={1} /> {trabajando.texto}
        </p>
      )}
      {error && <p role="alert" style={{ color: 'var(--bad)' }}>{error}</p>}
      {aviso && <p className="muted small" role="status">{aviso}</p>}

      {sep && (
        <fieldset className="mezcla">
          <legend>Qué suena</legend>
          {PISTAS.map((p) => (
            <div key={p.id} className="row">
              <label className="check">
                <input type="checkbox" checked={g[p.id] > 0} onChange={(e) => setG({ ...g, [p.id]: e.target.checked ? 1 : 0 })} /> <b>{p.label}</b>
              </label>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={g[p.id]}
                aria-label={`Volumen de ${p.label}`}
                onChange={(e) => setG({ ...g, [p.id as PistaId]: Number(e.target.value) })}
              />
              <small className="muted">{p.ayuda}</small>
            </div>
          ))}
          <div className="row">
            <button className="primary" onClick={aplicar}>Escuchar esta mezcla</button>
            <button onClick={() => setG(TODAS)}>Todas</button>
          </div>
          {sep.desde > 0 || sep.pistas.bass.left.length < sep.total ? (
            <p className="muted small">Sólo se separó el tramo elegido: fuera de él la mezcla queda en silencio.</p>
          ) : null}
        </fieldset>
      )}
      {usando && (
        <p role="status">
          Ahora suena: <b>{usando}</b>. <button onClick={() => onUsar(null, '')}>Volver al audio original</button>
        </p>
      )}

      <details>
        <summary>¿De dónde bajo el modelo?</summary>
        <p className="muted small">
          Hace falta un HTDemucs en formato ONNX («htdemucs_embedded.onnx», ~172 MB, licencia MIT del modelo original de Meta). Lo publicó el autor de la librería
          «demucs-web» (MIT) en Hugging Face:{' '}
          <a href="https://huggingface.co/timcsy/demucs-web-onnx/tree/main" target="_blank" rel="noopener noreferrer">huggingface.co/timcsy/demucs-web-onnx</a>. La app no
          lo baja sola: lo bajás vos desde ahí y lo elegís con el botón de arriba. Es una conversión de terceros: la app no puede comprobar que sea idéntica al original.
        </p>
      </details>
    </>
  );
}
