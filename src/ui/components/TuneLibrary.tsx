import { useEffect, useRef, useState } from 'react';
import { STYLE_LABEL, Style } from '../../audio/engine';
import { ChartDoc, compileDoc, docFromChart } from '../../content/chartDoc';
import { BulkEntry, MAX_CHART_CHARS, parseBulk, UserTune, validateTune } from '../../content/library';
import { CONCERT_KEYS } from '../../theory/chart';
import { useReading } from '../hooks';
import { type Calco, CALCO_VACIO } from './Calco';
import { armarTemaLeido } from '../../omr/armar';
import type { PaginaLeida } from '../../omr/leer';
import { CalcoPartitura, type ResumenLectura } from './CalcoPartitura';
import type { Borrador } from './RevisionLectura';
import { ChartEditor } from './ChartEditor';

export interface Draft {
  /** Si está, se edita un tema existente. */
  id?: string;
  name: string;
  composer: string;
  key: string;
  mode: 'major' | 'minor';
  tempo: number;
  style: Style;
}

const docFromText = (t: string): ChartDoc => docFromChart(t);
/** Texto plano de una grilla; si tiene errores se conserva lo escrito sin desplegar. */
const unrolledText = (d: ChartDoc): string => {
  try {
    return compileDoc(d);
  } catch {
    return (d.meter ? `@${d.meter} ` : '') + d.bars.map((b) => b.chords.join(' ')).join(' | ');
  }
};

export const EMPTY_DRAFT: Draft = { name: '', composer: '', key: '', mode: 'major', tempo: 120, style: 'swing' };

/** Formulario y lista de temas propios: cargar, probar, guardar, editar, borrar, exportar e importar. */
export function TuneLibrary({
  draft,
  onDraft,
  chartText,
  onChartText,
  doc,
  onDoc,
  editorKey,
  error,
  tunes,
  onSave,
  onPlay,
  onEdit,
  onDelete,
  onExport,
  onImport,
  onBulkImport,
  message,
  abrirSenal = 0,
}: {
  draft: Draft;
  onDraft: (d: Draft) => void;
  chartText: string;
  onChartText: (t: string) => void;
  /** Grilla en edición (null = modo texto). */
  doc: ChartDoc | null;
  onDoc: (d: ChartDoc | null) => void;
  /** Cambia al cargar otro tema, para reiniciar el deshacer del editor. */
  editorKey: number;
  error: string | null;
  tunes: UserTune[];
  onSave: () => void;
  onPlay: (t: UserTune) => void;
  onEdit: (t: UserTune) => void;
  onDelete: (t: UserTune) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onBulkImport: (tunes: UserTune[]) => void;
  message: string | null;
  /** Cada vez que cambia (y es mayor que 0), abre la sección y la lleva a la vista. */
  abrirSenal?: number;
}) {
  const { keyLabel } = useReading();
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // la partitura calcada es de este borrador: al cargar otro tema se descarta
  const [calco, setCalco] = useState<Calco>(CALCO_VACIO);
  useEffect(() => setCalco(CALCO_VACIO), [editorKey]);
  // lo que leyó el lector de partituras: se guarda como tema y se abre en el editor para corregirlo
  const alLeer = (r: PaginaLeida, nombre: string): Borrador | string => {
    const t = armarTemaLeido(r, nombre);
    if (typeof t === 'string') return t;
    const e = parseBulk(t.texto)[0];
    if (!e?.tune) return e?.error ?? 'No pude armar el tema con lo que leí.';
    return { tema: e.tune, doc: t.doc ?? { bars: [{ chords: [''] }] }, zonas: t.zonas, avisos: [...t.avisos, ...e.notes], dudas: t.dudas, conMelodia: t.conMelodia };
  };
  // ya revisado: se guarda como tema (con su grilla: |: :| y 1.ª/2.ª) y se abre en el editor
  const alGuardarLectura = (b: Borrador, d: ChartDoc, soloAcordes: boolean): ResumenLectura | string => {
    const v = validateTune({ ...b.tema, doc: d, ...(soloAcordes ? { melody: undefined } : {}) });
    if (typeof v === 'string') return v;
    onBulkImport([v]);
    onEdit(v);
    return { nombre: v.name, compases: d.bars.length, avisos: [], dudas: [] };
  };
  // «＋ Cargar un tema» (arriba del Play-along): abre esta sección y la deja a la vista, sin tener que recorrer toda la pantalla
  const seccion = useRef<HTMLElement>(null);
  useEffect(() => {
    if (abrirSenal <= 0) return;
    setOpen(true);
    const t = setTimeout(() => seccion.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
    return () => clearTimeout(t);
  }, [abrirSenal]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => onDraft({ ...draft, [k]: v });

  return (
    <section className="card library" ref={seccion}>
      <details open={open || !!draft.id || !!message} // sólo el propio `toggle`: el de un plegable de adentro también llega acá y cerraba toda la sección
        onToggle={(e) => e.target === e.currentTarget && setOpen((e.target as HTMLDetailsElement).open)}>
        <summary>
          Mis temas ({tunes.length}) · cargar un cifrado propio
        </summary>
        <p className="muted small">
          Armá el tema en la <b>grilla</b> (como iReal Pro: compases, secciones, repeticiones y finales 1.º/2.º) o pegá el cifrado como <b>texto</b>
          (compases separados por <code>|</code>, <code>%</code> repite el compás anterior). Escribilos en <b>concierto</b>. Se guardan sólo en este dispositivo.
        </p>

        <p className="muted small">
          <b>Tonalidad:</b> la del cifrado que escribís (en concierto). Después lo tocás en la que quieras: se cambia en el Play-along o desde el atril.
          Si el cifrado pasa por varias tonalidades, dejala en «Sin una tonalidad fija» y transponelo de a medio tono.
        </p>
        <div className="formgrid">
          <label>
            Nombre
            <input type="text" value={draft.name} maxLength={80} onChange={(e) => set('name', e.target.value)} placeholder="Ej.: Mi tema" />
          </label>
          <label>
            Compositor (opcional)
            <input type="text" value={draft.composer} maxLength={80} onChange={(e) => set('composer', e.target.value)} />
          </label>
          <label>
            Tonalidad del cifrado
            <select value={draft.key} onChange={(e) => set('key', e.target.value)}>
              <option value="">Sin una tonalidad fija</option>
              {CONCERT_KEYS.map((k) => (
                <option key={k} value={k}>{k} (concierto){keyLabel(k) !== k ? ` · escrito ${keyLabel(k)}` : ''}</option>
              ))}
            </select>
          </label>
          <label>
            Modo
            <select value={draft.mode} onChange={(e) => set('mode', e.target.value as 'major' | 'minor')}>
              <option value="major">Mayor</option>
              <option value="minor">Menor</option>
            </select>
          </label>
          <label>
            Tempo
            <input type="number" min={40} max={320} value={draft.tempo} onChange={(e) => set('tempo', Number(e.target.value))} />
          </label>
          <label>
            Estilo
            <select value={draft.style} onChange={(e) => set('style', e.target.value as Style)}>
              {(Object.keys(STYLE_LABEL) as Style[]).map((s) => (
                <option key={s} value={s}>{STYLE_LABEL[s]}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="seg" role="group" aria-label="Forma de cargar el cifrado">
          <button className={doc ? 'on' : ''} onClick={() => onDoc(docFromText(chartText))}>Grilla</button>
          <button className={!doc ? 'on' : ''} onClick={() => { if (doc) { onChartText(unrolledText(doc)); onDoc(null); } }}>Texto</button>
        </div>
        {doc && (
          <details className="calco-det" id="calco">
            <summary>Calcar de una partitura (PDF o foto)</summary>
            <CalcoPartitura doc={doc} onDoc={onDoc} calco={calco} onCalco={setCalco} onLeido={alLeer} onGuardarLectura={alGuardarLectura} />
          </details>
        )}
        {doc ? (
          <ChartEditor key={editorKey} doc={doc} onChange={onDoc} tempo={draft.tempo} style={draft.style} calco={calco} onCalco={setCalco} />
        ) : (
          <textarea
            rows={5}
            value={chartText}
            maxLength={MAX_CHART_CHARS}
            onChange={(e) => onChartText(e.target.value)}
            placeholder={'Cm7 | Cm7 | Fm7 | Fm7 | Dm7b5 | G7alt | Cm7 | %'}
            aria-label="Cifrado"
          />
        )}
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="primary" onClick={onSave}>{draft.id ? 'Guardar cambios' : 'Guardar tema'}</button>
          {draft.id && <button onClick={() => { onDraft(EMPTY_DRAFT); onChartText(''); onDoc({ bars: [{ chords: [''] }] }); }}>Cancelar edición</button>}
        </div>
        {message && <p className="muted small" role="status">{message}</p>}

        {tunes.length > 0 && (
          <ul className="tunelist">
            {tunes.map((t) => (
              <li key={t.id}>
                <span>
                  <b>{t.name}</b>
                  {t.composer && <small className="muted"> · {t.composer}</small>}
                  <small className="muted"> · {t.key ? `${t.key} ${t.mode === 'minor' ? 'menor' : ''}`.trim() : 'sin tonalidad'} · {t.tempo} bpm</small>
                </span>
                <span className="row">
                  <button onClick={() => onPlay(t)}>Tocar</button>
                  <button onClick={() => onEdit(t)}>Editar</button>
                  <button onClick={() => onDelete(t)} aria-label={`Borrar ${t.name}`}>Borrar</button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="row">
          <button onClick={onExport} disabled={tunes.length === 0}>Exportar mis temas (.json)</button>
          <button onClick={() => file.current?.click()}>Importar…</button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </div>
        <BulkImport existing={tunes} onImport={onBulkImport} />

        <p className="muted small">
          Los temas viven en el almacenamiento de este navegador: si borrás los datos del sitio, se pierden. Exportalos para tener una copia o llevarlos a otro dispositivo.
        </p>
      </details>
    </section>
  );
}

const EXAMPLE = `# Mi tema de ejemplo
compositor: (el que corresponda)
tonalidad: C mayor
tempo: 120
estilo: swing
[A] Dm7 | G7 | Cmaj7 | % |
Am7 | D7 | Dm7 | G7
melodía: F4:2 A4:2 G4:4 E4:8 r:8
melodía: C4 E4 A4 G4 F4:4 D4:4 r:8

# Otro, copiado de un libro para Si♭
lectura: Bb
tonalidad: D mayor
Em7 | A7 | Dmaj7 | %

# Otro ejemplo
tonalidad: A menor
estilo: bossa
Am7 | % | Dm7 | % | Bm7b5 | E7 | Am7 | %`;

/** Carga masiva: pegar o subir un texto con varios temas, revisar y recién ahí importar. */
function BulkImport({ existing, onImport }: { existing: UserTune[]; onImport: (t: UserTune[]) => void }) {
  const [text, setText] = useState('');
  const [entries, setEntries] = useState<BulkEntry[] | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [avisosXml, setAvisosXml] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const xmlFile = useRef<HTMLInputElement>(null);

  const seen = new Set(existing.map((t) => t.name + '\u0000' + t.chart));
  const status = (e: BulkEntry) => (e.error ? 'error' : e.tune && seen.has(e.tune.name + '\u0000' + e.tune.chart) ? 'dup' : 'ok');
  const importable = (entries ?? []).filter((e) => status(e) === 'ok');

  const review = (t: string) => {
    setEntries(t.trim() ? parseBulk(t) : null);
  };

  return (
    <details className="bulk">
      <summary>Carga masiva: muchos temas de una vez</summary>
      <p className="muted small">
        Pegá un texto, subí un archivo <code>.txt</code> o importá un <b>MusicXML</b> (<code>.musicxml</code>, <code>.xml</code> o <code>.mxl</code>, de MuseScore u otra app de partituras): trae el nombre, la tonalidad, los acordes y la melodía, y lo revisás antes de guardar. Cada tema empieza con una línea <code>#</code> y su nombre; los datos opcionales van en líneas
        <code> tonalidad:</code>, <code>tempo:</code>, <code>estilo:</code> y <code>compositor:</code>; los saltos de línea separan compases. Escribí el cifrado
        <b> expandido</b> (sin repeticiones ni finales 1ª/2ª). Por defecto va en <b>concierto</b>; si lo copiás de un libro para Si♭, agregá <code>lectura: Bb</code>
        y la app pasa el cifrado, la tonalidad y la melodía a concierto. La melodía es opcional: una línea <code>melodía:</code> con las notas
        (<code>D4 F4:2 r:2</code>, desde el compás 1; puede seguir en varias líneas). Todo se revisa antes de importar.
      </p>
      <details>
        <summary className="small">Ver un ejemplo</summary>
        <pre className="example">{EXAMPLE}</pre>
        <button onClick={() => { setText(EXAMPLE); review(EXAMPLE); }}>Usar este ejemplo</button>
      </details>
      <textarea
        rows={8}
        value={text}
        onChange={(e) => { setText(e.target.value); setEntries(null); }}
        placeholder={'# Nombre del tema\ntonalidad: Bb\nBbmaj7 | G7 | Cm7 | F7 | ...'}
        aria-label="Texto con varios temas"
      />
      <div className="row">
        <button className="primary" onClick={() => review(text)} disabled={!text.trim()}>Revisar</button>
        <button onClick={() => file.current?.click()}>Subir archivo…</button>
        <button onClick={() => xmlFile.current?.click()}>Importar un MusicXML…</button>
        <input
          ref={xmlFile}
          type="file"
          accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,application/xml,text/xml"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setAvisosXml([]);
            if (f.size > 8_000_000) return setFileError('El archivo es demasiado grande (máximo 8 MB)');
            try {
              const { musicXmlATexto, leerMxl } = await import('../../content/musicxml');
              const xml = /\.mxl$/i.test(f.name) ? await leerMxl(await f.arrayBuffer()) : await f.text();
              const r = musicXmlATexto(xml, f.name);
              if (typeof r === 'string') return setFileError(r);
              setFileError(null);
              setAvisosXml(r.avisos);
              setText(r.texto);
              review(r.texto);
            } catch (err) {
              setFileError((err as Error).message || 'No pude leer el archivo');
            }
          }}
        />
        <input
          ref={file}
          type="file"
          accept=".txt,.md,text/plain"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 2_000_000) return setFileError('El archivo es demasiado grande (máximo 2 MB de texto)');
            setFileError(null);
            const t = await f.text();
            setText(t);
            review(t);
          }}
        />
      </div>
      {fileError && <p className="error">{fileError}</p>}
      {avisosXml.length > 0 && (
        <ul className="muted small">
          {avisosXml.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}

      {entries && (
        <>
          <p role="status">
            <b>{importable.length}</b> para importar
            {entries.filter((e) => status(e) === 'dup').length > 0 && <> · {entries.filter((e) => status(e) === 'dup').length} ya existen</>}
            {entries.filter((e) => status(e) === 'error').length > 0 && <> · <span className="error">{entries.filter((e) => status(e) === 'error').length} con errores</span></>}
          </p>
          <ul className="bulklist">
            {entries.map((e, i) => (
              <li key={i} className={status(e)}>
                <span className="mark" aria-hidden>{status(e) === 'ok' ? '✓' : status(e) === 'dup' ? '＝' : '✕'}</span>
                <span>
                  <b>{e.name || '(sin nombre)'}</b>
                  <small className="muted"> · línea {e.line}{e.bars ? ` · ${e.bars} compases` : ''}{e.tune?.key ? ` · ${e.tune.key}${e.tune.mode === 'minor' ? ' menor' : ''}` : ''}</small>
                  {status(e) === 'dup' && <small className="muted"> · ya está en tus temas, se omite</small>}
                  {e.error && <small className="error"> · {e.error}</small>}
                  {e.notes.map((n, k) => <small key={k} className="muted block">{n}</small>)}
                </span>
              </li>
            ))}
          </ul>
          <div className="row">
            <button
              className="primary"
              disabled={importable.length === 0}
              onClick={() => {
                onImport(importable.map((e) => e.tune!));
                setEntries(null);
                setText('');
              }}
            >
              Importar {importable.length} tema{importable.length === 1 ? '' : 's'}
            </button>
            <button onClick={() => setEntries(null)}>Seguir editando</button>
          </div>
        </>
      )}
    </details>
  );
}
