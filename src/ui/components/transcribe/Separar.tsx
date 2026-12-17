import { useEffect, useRef, useState } from 'react';
import { almacenEspecialista, almacenSeparador, revisarArchivoModelo } from '../../../separar/modelo';
import { idsDe, mezclaAWav, mezclar, pistaAWav, PISTAS, PISTAS_EXTRA, TODAS, type Calidad, type Ganancias, type PistaId, type Separado } from '../../../separar/mezcla';
import { bytesPistas, borrarPistas, guardarPistas, hayLugar, leerPistas } from '../../../separar/pistas';
import { SOLISTA_IDS, SOLISTAS, type SolistaId } from '../../../transcribe/solista';
import { fmtTime } from '../../../transcribe/regions';

const MB = (n: number) => `${Math.round(n / 1048576)} MB`;
const CALIDADES: { id: Calidad; label: string }[] = [
  { id: 'normal', label: 'Normal (la más rápida)' },
  { id: 'alta', label: 'Alta (~2 veces más lenta: menos empalmes audibles)' },
  { id: 'maxima', label: 'Máxima (~4 veces más lenta: promedia dos pasadas)' },
];
/** Baja un Blob como archivo (para llevarlo al celular). */
function bajar(b: Blob, nombre: string) {
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const nombreBase = (n: string) => n.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'tema';
const db = (v: number) => `${v.toFixed(1).replace('.', ',')} dB`;

/** «Separar instrumentos»: el modelo de IA (que elige el usuario) separa el audio en pistas y se arma la mezcla que suena. */
/** Presets para elegir qué suena de un toque. */
const PRESETS: { label: string; g: Ganancias }[] = [
  { label: 'Todas', g: TODAS },
  { label: 'Sin bajo ni batería (para sacar notas)', g: { drums: 0, bass: 0, other: 1, vocals: 1 } },
  { label: 'Sólo bajo y batería', g: { drums: 1, bass: 1, other: 0, vocals: 0, guitar: 0, piano: 0 } },
];
const TODAS_LAS = [...PISTAS, ...PISTAS_EXTRA];
const esTodas = (g: Ganancias) => TODAS_LAS.every((p) => (g[p.id] ?? 1) === 1) && (g.solista ?? 1) === 1;
/** Qué suena, en palabras; identifica la mezcla (si coincide con lo que ya suena, no se vuelve a calcular). */
const etiquetaDe = (g: Ganancias, ids: string[]) => {
  const a = TODAS_LAS.filter((p) => ids.includes(p.id) && (g[p.id] ?? 1) > 0).map((p) => `${p.label}${(g[p.id] ?? 1) === 1 ? '' : ` ${Math.round((g[p.id] ?? 1) * 100)} %`}`);
  if (g.solista !== undefined && g.solista > 0) a.push(`Solista${g.solista === 1 ? '' : ` ${Math.round(g.solista * 100)} %`}`);
  return a.length ? `Suenan: ${a.join(', ')}` : 'Silencio';
};

export function Separar({
  pistaId,
  original,
  nombre,
  tramo,
  usando,
  aplicar,
  sep,
  setSep,
  g,
  setG,
}: {
  /** Identifica al tema: ahí se guardan las pistas separadas. */
  pistaId: string;
  /** Pone a sonar la mezcla (o el audio original con null). Devuelve si pudo. */
  aplicar: (m: ReturnType<typeof mezclar> & { sampleRate: number } | null, etiqueta: string) => Promise<boolean>;
  /** Las pistas viven fuera: al cambiar el audio se vuelve a armar el reproductor y esta pantalla se crea de nuevo. */
  sep: Separado | null;
  setSep: (s: Separado | null) => void;
  g: Ganancias;
  setG: (g: Ganancias) => void;
  original: Blob;
  /** Nombre del tema (para nombrar los WAV que se bajan). */
  nombre: string;
  tramo: { start: number; end: number } | null;
  usando: string | null;
}) {
  const [modelo, setModelo] = useState<{ name: string; blob: Blob } | null>(null);
  const [tipo, setTipo] = useState<'uno' | 'ft'>('uno');
  const [espec, setEspec] = useState<Partial<Record<PistaId, { name: string; blob: Blob }>>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState<{ fraccion: number; texto: string } | null>(null);
  const cancel = useRef<AbortController | null>(null);
  const [guardadas, setGuardadas] = useState<number | null>(null);
  const [calidad, setCalidad] = useState<Calidad>('normal');
  const [inst, setInst] = useState<SolistaId>('trompeta');

  // las pistas de la vez anterior (si el tema ya se separó)
  useEffect(() => {
    if (sep) return;
    let vivo = true;
    void leerPistas(pistaId).then((r) => {
      if (!vivo || !r) return;
      setSep(r);
      setGuardadas(bytesPistas(r));
    });
    return () => {
      vivo = false;
    };
    // sólo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pistaId]);

  // lo que suena sigue a las casillas y a los volúmenes (con una pausita para no recalcular en cada paso del control)
  const ticket = useRef(0);
  const usandoAhora = useRef(usando);
  usandoAhora.current = usando;
  const [error2, setError2] = useState<string | null>(null);
  useEffect(() => {
    if (!sep) return;
    if (esTodas(g) ? !usando : etiquetaDe(g, idsDe(sep?.pistas ?? {})) === usando) return;
    const mio = ++ticket.current;
    const t = setTimeout(() => {
      // ya suena así (por ejemplo lo puso «Aislar solista»): nada que hacer
      if (esTodas(g) ? !usandoAhora.current : etiquetaDe(g, idsDe(sep?.pistas ?? {})) === usandoAhora.current) return;
      void (async () => {
        try {
          if (esTodas(g)) await aplicar(null, '');
          else {
            const m = mezclar(sep, g);
            await aplicar({ ...m, sampleRate: sep.sampleRate }, etiquetaDe(g, idsDe(sep.pistas)));
          }
          if (mio === ticket.current) setError2(null);
        } catch (e) {
          if (mio === ticket.current) setError2((e as Error).message || 'No se pudo cambiar la mezcla.');
        }
      })();
    }, 250);
    return () => clearTimeout(t);
    // `usando` y `aplicar` cambian como consecuencia de aplicar: no deben volver a dispararlo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, sep]);

  useEffect(() => {
    let vivo = true;
    void almacenSeparador.leer().then((a) => vivo && a && setModelo({ name: a.name, blob: a.blob }));
    for (const x of PISTAS) {
      void almacenEspecialista(x.id).leer().then((a) => {
        if (vivo && a) setEspec((e) => ({ ...e, [x.id]: { name: a.name, blob: a.blob } }));
      }).catch(() => undefined);
    }
    return () => {
      vivo = false;
      cancel.current?.abort();
    };
  }, []);

  /** Saca al solista de «Otros» (ver `solistaDeOtros.ts`) y lo guarda junto a las pistas. */
  const sacarSolista = async () => {
    if (!sep) return;
    const c = new AbortController();
    cancel.current = c;
    setError(null);
    setAviso(null);
    setTrabajando({ fraccion: 0, texto: 'Buscando el tono del solista…' });
    try {
      const { solistaDePista } = await import('../../../separar/solistaDeOtros');
      const o = sep.pistas.other;
      const r = await solistaDePista(o.left, o.right, sep.sampleRate, SOLISTAS[inst], (f) => setTrabajando({ fraccion: f, texto: `Sacando al solista… ${Math.round(f * 100)} %` }), () => c.signal.aborted);
      const nuevo: Separado = { ...sep, solista: { datos: r.datos, instrumento: inst } };
      setSep(nuevo);
      setG({ ...g, solista: 1 });
      setAviso(
        r.presencia < 0.15
          ? 'Casi no se encontró al solista: ¿es otro instrumento, o hay un tramo largo sin solo? Probá con otro instrumento o elegí un tramo con solo.'
          : `Listo: se encontró al solista en el ${Math.round(r.presencia * 100)} % del audio.`,
      );
      void guardarPistas(pistaId, nuevo).then(() => setGuardadas(bytesPistas(nuevo))).catch(() => undefined);
    } catch (e) {
      const m = (e as Error).message;
      if (m === 'Cancelado.') setAviso('Cancelado.');
      else setError(m || 'No se pudo sacar al solista.');
    } finally {
      setTrabajando(null);
    }
  };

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

  const elegirEspecialista = async (id: PistaId, f: File | undefined) => {
    if (!f) return;
    const mal = revisarArchivoModelo(f);
    if (mal) return setError(mal);
    setError(null);
    setEspec((e) => ({ ...e, [id]: { name: f.name, blob: f } }));
    try {
      await almacenEspecialista(id).guardar({ name: f.name, type: 'application/octet-stream', blob: f });
    } catch {
      setAviso('El navegador no dejó guardar ese modelo (poco espacio): se usa esta vez y tendrás que elegirlo de nuevo.');
    }
  };
  const especialistas = PISTAS.map((x) => (espec[x.id] ? { pista: x.id, blob: espec[x.id]!.blob } : null));
  const ftListo = especialistas.every(Boolean);
  const listo = tipo === 'ft' ? ftListo : !!modelo;

  const separarYa = async () => {
    if (!listo) return;
    setError(null);
    setAviso(null);
    const c = new AbortController();
    cancel.current = c;
    setTrabajando({ fraccion: 0, texto: 'Empezando…' });
    try {
      const { separar } = await import('../../../separar/separar');
      const r = await separar({ audio: original, modelo: tipo === 'uno' ? modelo?.blob : undefined, especialistas: tipo === 'ft' ? (especialistas as { pista: PistaId; blob: Blob }[]) : undefined, desde: tramo?.start, hasta: tramo?.end, calidad, progreso: setTrabajando, cancelar: c.signal });
      setSep(r);
      setG(TODAS);
      void (async () => {
        const n = bytesPistas(r);
        if (!(await hayLugar(n))) return setAviso(`No hay lugar para guardar las pistas (${MB(n)}): se pueden usar ahora, pero habrá que separar de nuevo otro día.`);
        try {
          await guardarPistas(pistaId, r);
          setGuardadas(n);
        } catch {
          setAviso('El navegador no dejó guardar las pistas: se pueden usar ahora, pero habrá que separar de nuevo otro día.');
        }
      })();
    } catch (e) {
      const m = (e as Error).message;
      if (m === 'Cancelado.') setAviso('Separación cancelada.');
      else setError(m || 'No se pudo separar.');
    } finally {
      setTrabajando(null);
    }
  };

  return (
    <>
      <p className="muted small">
        Un modelo de IA (HTDemucs) separa el audio en pistas (cuatro, o seis con el modelo de 6) y vos elegís cuáles suenan; después todo lo demás (onda, loops, notas) trabaja sobre esa mezcla. Corre en
        este aparato y no sube nada. <b>No separa piano de trompeta:</b> en el jazz ambos caen en «Otros». Es lento: en un teléfono puede tardar muchos minutos; mejor en
        la compu y con un pasaje marcado.
      </p>

      <label>
        Tipo de modelo
        <select value={tipo} onChange={(e) => setTipo(e.target.value as 'uno' | 'ft')} disabled={!!trabajando}>
          <option value="uno">Un solo archivo (4 pistas, o 6 con guitarra y piano)</option>
          <option value="ft">HTDemucs «ft»: 4 archivos, uno por pista (más fiel, ~4 veces más lento)</option>
        </select>
      </label>
      {tipo === 'ft' && (
        <div>
          {PISTAS.map((x) => (
            <div key={x.id} className="row">
              <label className="button filebtn">
                {espec[x.id] ? `Cambiar ${x.label}` : `Elegir ${x.label}`} (.onnx)
                <input type="file" accept=".onnx" hidden onChange={(e) => { void elegirEspecialista(x.id, e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              <small className="muted" role="status">{espec[x.id] ? `${espec[x.id]!.name} (${MB(espec[x.id]!.blob.size)})` : 'sin elegir'}</small>
            </div>
          ))}
          <p className="muted small">Cada pista usa su propio modelo, uno por vez. Hace falta tener los cuatro.</p>
          {PISTAS.some((x) => espec[x.id]) && (
            <button
              onClick={() => {
                for (const x of PISTAS) void almacenEspecialista(x.id).borrar();
                setEspec({});
                setAviso('Modelos «ft» borrados de este navegador.');
              }}
            >
              Borrar los modelos «ft» ({MB(PISTAS.reduce((n, x) => n + (espec[x.id]?.blob.size ?? 0), 0))})
            </button>
          )}
        </div>
      )}
      <div className="row" hidden={tipo === 'ft'}>
        <label className="button filebtn">
          {modelo ? 'Cambiar el modelo (.onnx)' : 'Elegir el modelo (.onnx)'}
          <input type="file" accept=".onnx" hidden onChange={(e) => { void elegirModelo(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {modelo && (
          <button onClick={() => { void almacenSeparador.borrar(); setModelo(null); setAviso('Modelo borrado de este navegador.'); }}>Borrar el modelo</button>
        )}
      </div>
      <p className="muted small" role="status" hidden={tipo === 'ft'}>{modelo ? `Modelo: ${modelo.name} (${MB(modelo.blob.size)})` : 'Todavía no elegiste el modelo. Mirá abajo de dónde bajarlo.'}</p>

      <label>
        Calidad
        <select value={calidad} onChange={(e) => setCalidad(e.target.value as Calidad)} disabled={!!trabajando}>
          {CALIDADES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <button className="primary" onClick={() => void separarYa()} disabled={!listo || !!trabajando}>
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
          {[...PISTAS, ...PISTAS_EXTRA.filter((x) => sep.pistas[x.id])].map((p) => (
            <div key={p.id} className="row">
              <label className="check">
                <input type="checkbox" checked={(g[p.id] ?? 1) > 0} onChange={(e) => setG({ ...g, [p.id]: e.target.checked ? 1 : 0 })} /> <b>{p.label}</b>
              </label>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={g[p.id] ?? 1}
                aria-label={`Volumen de ${p.label}`}
                onChange={(e) => setG({ ...g, [p.id]: Number(e.target.value) })}
              />
              <small className="muted">{p.ayuda}</small>
            </div>
          ))}
          {sep.solista && (
            <div className="row">
              <label className="check">
                <input type="checkbox" checked={(g.solista ?? 1) > 0} onChange={(e) => setG({ ...g, solista: e.target.checked ? 1 : 0 })} /> <b>Solista ({SOLISTAS[sep.solista.instrumento as SolistaId]?.label ?? sep.solista.instrumento})</b>
              </label>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={g.solista ?? 1}
                aria-label="Volumen del solista"
                onChange={(e) => setG({ ...g, solista: Number(e.target.value) })}
              />
              <small className="muted">Sacado de «Otros»: con él encendido y «Otros» también, suena todo como antes; «Otros» solo queda sin el solista.</small>
            </div>
          )}
          <div className="row">
            {sep.solista && (
              <>
                <button onClick={() => setG({ drums: 0, bass: 0, other: 0, vocals: 0, guitar: 0, piano: 0, solista: 1 })}>Sólo el solista</button>
                <button onClick={() => setG({ ...TODAS, solista: 0 })}>Todo menos el solista (para tocar encima)</button>
              </>
            )}
            {PRESETS.map((p) => (
              <button key={p.label} onClick={() => setG(p.g)}>{p.label}</button>
            ))}
          </div>
          <div className="row">
            <label>
              Instrumento solista{' '}
              <select aria-label="Instrumento del solista" value={inst} onChange={(e) => setInst(e.target.value as SolistaId)}>
                {SOLISTA_IDS.map((id) => <option key={id} value={id}>{SOLISTAS[id].label}</option>)}
              </select>
            </label>
            <button onClick={() => void sacarSolista()} disabled={!!trabajando}>{sep.solista ? 'Volver a sacar al solista' : 'Sacar al solista de «Otros»'}</button>
          </div>
          <p className="muted small">
            «Otros» junta piano, guitarra y vientos. Esto sigue el tono del solista (una nota a la vez) y se queda sólo con sus armónicos: no separa donde el piano toca la
            misma nota ni los ruidos sin altura. Corre en este aparato; tarda unos segundos por minuto de audio.
          </p>
          <div className="row">
            <button onClick={() => bajar(mezclaAWav(sep, g), `${nombreBase(nombre)} - mezcla.wav`)}>Bajar lo que suena (WAV)</button>
            <button
              onClick={() => {
                for (const id of [...idsDe(sep.pistas), ...(sep.solista ? (['solista'] as const) : [])]) {
                  const b = pistaAWav(sep, id);
                  if (b) bajar(b, `${nombreBase(nombre)} - ${id}.wav`);
                }
              }}
            >
              Bajar cada pista (WAV)
            </button>
          </div>
          <p className="muted small">
            Para el celular: separá en la compu, bajá la mezcla o las pistas y abrilas en «Transcribir» con «+ Cargar audio». Así el celular no corre el modelo.
          </p>
          <p className="muted small">Lo que suena cambia al tocar una casilla o un volumen, sin parar la reproducción ni perder el loop.</p>
          {error2 && <p role="alert" style={{ color: 'var(--bad)' }}>{error2}</p>}
          {guardadas != null && (
            <p className="muted small">
              Pistas guardadas en este navegador ({MB(guardadas)}): la próxima vez no hace falta separar.{' '}
              <button onClick={() => { void borrarPistas(pistaId); setGuardadas(null); setAviso('Pistas borradas de este navegador.'); }}>Borrar las pistas guardadas</button>
            </p>
          )}
          {sep.info && (
            <details>
              <summary>Diagnóstico de la separación</summary>
              <ul className="muted small">
                <li>
                  Motor: {sep.info.motor === 'webgpu' ? 'WebGPU (placa de video)' : 'CPU (wasm)'}. Tardó {Math.round(sep.info.segundos)} s para {Math.round(sep.info.audio)} s de audio (
                  {(sep.info.segundos / Math.max(1, sep.info.audio / 60)).toFixed(1).replace('.', ',')} s por cada minuto). Calidad: {CALIDADES.find((c) => c.id === sep.info?.calidad)?.label.split(' (')[0]}.
                  {sep.info.motor !== 'webgpu' && sep.info.hilos !== undefined && ` Hilos de cálculo: ${sep.info.hilos}${sep.info.aislado ? '' : ' (la página no estaba en modo multihilo; se activa solo desde la segunda visita)'}.`}
                </li>
                <li>
                  Entrada del modelo: {sep.info.entrada === 'normalizada' ? 'normalizada (como se entrena Demucs)' : 'cruda'}.
                  {sep.info.reconstruccion && ` Error de reconstrucción de una ventana de prueba: ${db(sep.info.reconstruccion.normalizada)} normalizada, ${db(sep.info.reconstruccion.cruda)} cruda (más negativo es mejor; se eligió la mejor). Es un indicador, no una medida de qué tan bien suena cada pista.`}
                </li>
                <li>Nivel de cada pista: {[...PISTAS, ...PISTAS_EXTRA.filter((x) => sep.info!.niveles[x.id] !== undefined)].map((p) => `${p.label} ${db(sep.info!.niveles[p.id] ?? -120)}`).join(' · ')}. Una pista muy por debajo de las demás (−50 dB o menos) probablemente no tiene ese instrumento.</li>
              </ul>
            </details>
          )}
          {sep.desde > 0 || sep.pistas.bass.left.length < sep.total ? (
            <p className="muted small">Sólo se separó el tramo elegido: fuera de él la mezcla queda en silencio.</p>
          ) : null}
        </fieldset>
      )}
      {usando && (
        <p role="status">
          Ahora suena: <b>{usando}</b>. <button onClick={() => setG(TODAS)}>Volver al audio original</button>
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
        <p className="muted small">
          Otros modelos (MIT, del proyecto «demucs-onnx» de StemSplit, en <a href="https://huggingface.co/StemSplitio" target="_blank" rel="noopener noreferrer">huggingface.co/StemSplitio</a>):{' '}
          <b>htdemucs_6s</b> (136 MB con «fp16weights»; separa además <b>guitarra y piano</b>: elegilo en «Un solo archivo») y <b>htdemucs_ft</b> (cuatro archivos de 166 MB,
          «htdemucs_ft_drums», «_bass», «_other» y «_vocals»; el más fiel, pero ~4 veces más lento: elegí «HTDemucs ft» y cargá los cuatro). Es lo que dice la documentación
          del proyecto: no están verificados acá.
        </p>
      </details>
    </>
  );
}
