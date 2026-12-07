import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { engine, Style } from '../../audio/engine';
import { ChartDoc, compileDoc, DocBar, docLayout, emptyBar, MAX_CHORD_CHARS, playedBars, QUALITY_BUTTONS, ROOTS, SECTIONS } from '../../content/chartDoc';
import { copyRange, pasteBars, range, removeRange, repeatRange } from '../../content/barOps';
import { diatonic, TEMPLATES, templateBars, transposeBars } from '../../content/chartTemplates';
import { parseChord } from '../../theory/chords';
import { MAX_BARS, maxChordsPerBar, type Meter, METERS, parseChart } from '../../theory/chart';
import { prettyAcc as pretty } from '../../theory/notes';
import { usePersistent } from '../../state/storage';
import { useSettings } from '../hooks';
import { usePosition } from '../usePosition';
import { type Calco, dividirItem, RecorteCompas, unirItems } from './Calco';

const valid = (c: string) => {
  if (c === '%') return true;
  try {
    parseChord(c);
    return true;
  } catch {
    return false;
  }
};
/** Cuántas calidades se ven siempre en el celular (el resto, tras «Más»): las nueve de uso diario de `QUALITY_BUTTONS`. */
const QUALITY_MAIN = 9;
/** Separa "Bbm7" en raíz ("Bb") y resto ("m7"). */
const split = (s: string) => {
  const m = /^([A-G][b#]?)(.*)$/.exec(s);
  return m ? { root: m[1], rest: m[2] } : { root: '', rest: s };
};

/**
 * Editor de grilla al estilo iReal Pro: se toca un compás, se eligen raíz y calidad con botones (o se escribe),
 * y se marcan secciones, repeticiones y finales. Tiene deshacer/rehacer.
 */
const OWNER = 'editor';

export function ChartEditor({ doc, onChange, tempo = 120, style = 'swing', calco, onCalco }: { doc: ChartDoc; onChange: (d: ChartDoc) => void; tempo?: number; style?: Style; calco?: Calco; onCalco?: (c: Calco) => void }) {
  const [sel, setSel] = useState(0);
  const [anchor, setAnchor] = useState(0);
  const [rangeMode, setRangeMode] = useState(false);
  const [clip, setClip] = useState<DocBar[]>([]);
  const [cfg, setCfg] = usePersistent<{ auto: boolean }>('editor', { auto: true });
  const [slot, setSlot] = useState(0);
  // en el celular: el teclado se puede plegar, las calidades menos usadas están tras «Más» y las marcas de sección y rango, plegadas
  const angosto = typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 560px)').matches;
  const [tecladoAbierto, setTecladoAbierto] = useState(true);
  const [masCalidades, setMasCalidades] = useState(false);
  const [masAbierto, setMasAbierto] = useState(!angosto);
  const [tkey, setTkey] = useState('C');
  const [tminor, setTminor] = useState(false);
  const past = useRef<ChartDoc[]>([]);
  const future = useRef<ChartDoc[]>([]);
  const [, force] = useState(0);

  const bars = doc.bars;
  const maxChords = maxChordsPerBar(doc.meter);
  const [meterNote, setMeterNote] = useState('');

  // ---- escuchar mientras se edita ----
  const [settings] = useSettings();
  const pos = usePosition();
  const [playing, setPlaying] = useState(false);
  const [playErr, setPlayErr] = useState<string | null>(null);
  /** Última versión válida de la grilla: lo incompleto (acordes vacíos) no corta lo que suena. */
  const lastGood = useRef<ReturnType<typeof parseChart> | null>(null);
  const layout = useMemo(() => docLayout(doc), [doc]);
  const chart = useMemo(() => {
    try {
      return parseChart(compileDoc(doc));
    } catch {
      return null;
    }
  }, [doc]);
  if (chart) lastGood.current = chart;
  const playOpts = () => ({
    chart: lastGood.current!, tempo, swing: settings.swing, style, countIn: false,
    mix: { piano: true, bass: true, drums: true, melody: false, metronome: false }, owner: OWNER,
  });
  const togglePlay = async () => {
    if (playing) {
      engine.stop();
      return;
    }
    if (!lastGood.current) return setPlayErr('Completá al menos un compás con acordes válidos para escucharlo.');
    setPlayErr(null);
    try {
      setPlaying(true);
      if (!(await engine.play(playOpts()))) setPlaying(false);
    } catch (e) {
      setPlaying(false);
      setPlayErr((e as Error).message || 'No se pudo iniciar el audio');
    }
  };
  // la edición entra en la próxima vuelta, sin cortar
  useEffect(() => {
    if (playing && chart) engine.queueChart(chart);
  }, [chart, playing]);
  // tempo y estilo sí reinician (cambian el pulso)
  const firstOpts = useRef(true);
  useEffect(() => {
    if (firstOpts.current) {
      firstOpts.current = false;
      return;
    }
    if (playing && lastGood.current) void engine.update(playOpts());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tempo, style, settings.swing]);
  // sólo reacciona a posiciones nuevas (una vieja, de una parada anterior, no debe detener la reproducción que recién empieza)
  const playingRef = useRef(false);
  playingRef.current = playing;
  useEffect(() => {
    if (!pos || !playingRef.current) return;
    if (pos.owner !== OWNER) setPlaying(false);
    else if (pos.chorus === -1 && pos.bar === -1 && !pos.countIn) setPlaying(false);
  }, [pos]);
  useEffect(() => () => {
    if (engine.options?.owner === OWNER) engine.stop();
  }, []);
  const playingWritten = playing && pos?.owner === OWNER && pos.bar >= 0 ? (layout && layout.order.length > pos.bar ? layout.order[pos.bar] : pos.bar) : -1;
  const cur = Math.min(sel, bars.length - 1);
  const bar = bars[cur];
  const curSlot = Math.min(slot, bar.chords.length - 1);
  const [lo, hi] = rangeMode ? range(bars, anchor, cur) : [cur, cur];
  const count = hi - lo + 1;

  const selectBar = (i: number, k = 0) => {
    setSel(i);
    setSlot(k);
    if (!rangeMode) setAnchor(i);
  };
  const toggleRange = () => {
    setRangeMode((r) => !r);
    setAnchor(cur);
  };
  const doCopy = () => setClip(copyRange(bars, lo, hi));
  const doCut = () => {
    setClip(copyRange(bars, lo, hi, true));
    commit({ ...doc, bars: removeRange(bars, lo, hi) });
    setRangeMode(false);
    selectBar(Math.max(0, lo - (lo >= bars.length - count ? 1 : 0)));
  };
  const doPaste = () => {
    const r = pasteBars(bars, hi + 1, clip);
    if (!r.added) return;
    commit({ ...doc, bars: r.bars });
    setAnchor(hi + 1);
    setSel(hi + r.added);
    setRangeMode(true);
  };
  const doRepeat = () => {
    const r = repeatRange(bars, lo, hi);
    if (!r.added) return;
    commit({ ...doc, bars: r.bars });
    setAnchor(hi + 1);
    setSel(hi + r.added);
    setRangeMode(true);
  };
  const doDelete = () => {
    commit({ ...doc, bars: removeRange(bars, lo, hi) });
    setRangeMode(false);
    selectBar(Math.max(0, Math.min(lo, bars.length - count - 1)));
  };

  const commit = (next: ChartDoc) => {
    past.current.push(doc);
    if (past.current.length > 100) past.current.shift();
    future.current = [];
    onChange(next);
    force((n) => n + 1);
  };
  const undo = () => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(doc);
    onChange(p);
    force((n) => n + 1);
  };
  const redo = () => {
    const f = future.current.pop();
    if (!f) return;
    past.current.push(doc);
    onChange(f);
    force((n) => n + 1);
  };

  const patchBar = (i: number, patch: Partial<DocBar>) => {
    const next = bars.map((b, k) => (k === i ? { ...b, ...patch } : b));
    // los campos opcionales en false/undefined se quitan para que el documento quede limpio
    commit({ ...doc, bars: next.map((b) => JSON.parse(JSON.stringify(b)) as DocBar) });
  };
  const setChord = (i: number, k: number, text: string) =>
    patchBar(i, { chords: bars[i].chords.map((c, j) => (j === k ? text.slice(0, MAX_CHORD_CHARS) : c)) });

  const insertAt = (i: number, b: DocBar = emptyBar()) => {
    if (bars.length >= MAX_BARS) return;
    commit({ ...doc, bars: [...bars.slice(0, i), b, ...bars.slice(i)] });
    setSel(i);
    setSlot(0);
  };
  const move = (d: -1 | 1) => {
    const j = cur + d;
    if (j < 0 || j >= bars.length) return;
    const next = bars.slice();
    [next[cur], next[j]] = [next[j], next[cur]];
    commit({ ...doc, bars: next });
    setSel(j);
  };
  const addChord = () => {
    if (bar.chords.length >= maxChords) return;
    patchBar(cur, { chords: [...bar.chords, ''] });
    setSlot(bar.chords.length);
  };
  const removeChord = () => {
    if (bar.chords.length <= 1) return;
    patchBar(cur, { chords: bar.chords.slice(0, -1) });
    setSlot(Math.min(curSlot, bar.chords.length - 2));
  };

  /** Inserta compases después del seleccionado (o reemplaza la grilla si todavía está vacía). */
  const insertTemplate = (id: string) => {
    const add = templateBars(id, tkey);
    const empty = bars.length === 1 && bars[0].chords.every((c) => c === '');
    const base = empty ? [] : bars;
    const at = empty ? 0 : cur + 1;
    const room = MAX_BARS - base.length;
    if (room <= 0) return;
    // las plantillas están pensadas en 4/4: en 3/4 y 6/8 se recortan los acordes que no entran en el compás
    const use = add.slice(0, room).map((b) => (b.chords.length > maxChords ? { ...b, chords: b.chords.slice(0, maxChords) } : b));
    commit({ ...doc, bars: [...base.slice(0, at), ...use, ...base.slice(at)] });
    setSel(at);
    setSlot(0);
  };
  /** Cambia el compás de la grilla. Si en algún compás sobran acordes (en 3/4 entran 3 y en 6/8, 2), se quitan los últimos y se avisa. */
  const changeMeter = (m: Meter | '4/4') => {
    const max = maxChordsPerBar(m === '4/4' ? undefined : m);
    let dropped = 0;
    const next: ChartDoc = {
      bars: bars.map((b) => {
        if (b.chords.length <= max) return b;
        dropped += b.chords.length - max;
        return { ...b, chords: b.chords.slice(0, max) };
      }),
    };
    if (m !== '4/4') next.meter = m;
    commit(next);
    setMeterNote(dropped ? `${dropped === 1 ? 'Se quitó 1 acorde que no entra' : `Se quitaron ${dropped} acordes que no entran`} en ${m}. Podés deshacer.` : '');
  };
  const setWholeChord = (sym: string) => setChord(cur, curSlot, sym);
  const shiftAll = (semis: number) => commit({ ...doc, bars: transposeBars(bars, semis) });

  const pickRoot = (r: string) => setChord(cur, curSlot, r + split(bar.chords[curSlot]).rest);
  const pickQuality = (suffix: string) => {
    const { root } = split(bar.chords[curSlot]);
    if (!root) return;
    setChord(cur, curSlot, root + suffix);
    if (cfg.auto) advance();
  };
  /** Pasa al siguiente casillero (o al primer acorde del compás que sigue). */
  const advance = () => {
    if (curSlot < bar.chords.length - 1) setSlot(curSlot + 1);
    else if (cur < bars.length - 1) selectBar(cur + 1);
  };

  const played = playedBars(doc);
  const chordsOk = bars.every((b) => b.chords.every((c) => c !== '' && valid(c)));

  return (
    <div className="ced">
      <div className="ced-tools">
        <button onClick={undo} disabled={!past.current.length} aria-label="Deshacer">↶ Deshacer</button>
        <button onClick={redo} disabled={!future.current.length} aria-label="Rehacer">↷ Rehacer</button>
        <span className="muted small">
          {bars.length} {bars.length === 1 ? 'compás' : 'compases'}
          {played !== null && played !== bars.length ? ` · se tocan ${played} (con repeticiones)` : ''}
        </span>
      </div>

      {calco && onCalco && calco.items.length > 0 && (() => {
        const k = cur + calco.desfase;
        return (
          <div className="calco-barra" aria-label="Partitura del compás">
            <div className="row">
              <span className="muted small">Compás {cur + 1} · imagen {k + 1} de {calco.items.length}</span>
              <button onClick={() => onCalco({ ...calco, desfase: calco.desfase - 1 })} disabled={k <= 0} aria-label="Mostrar el compás anterior de la imagen">◀ imagen</button>
              <button onClick={() => onCalco({ ...calco, desfase: calco.desfase + 1 })} disabled={k >= calco.items.length - 1} aria-label="Mostrar el compás siguiente de la imagen">imagen ▶</button>
              <button onClick={() => onCalco({ ...calco, items: unirItems(calco.items, k) })} disabled={!calco.items[k + 1]}>Unir con el siguiente</button>
              <button onClick={() => onCalco({ ...calco, items: dividirItem(calco.items, k) })} disabled={!calco.items[k]}>Dividir en dos</button>
            </div>
            <RecorteCompas item={calco.items[k]} etiqueta={`Recorte de la partitura para el compás ${cur + 1}`} />
          </div>
        );
      })()}

      <div className="ced-grid" role="group" aria-label="Compases de la grilla">
        {bars.map((b, i) => {
          const bad = b.chords.some((c) => c === '' || !valid(c));
          return (
            <button
              key={i}
              className={`ced-bar ${i === cur ? 'sel' : ''} ${i === playingWritten ? 'now' : ''} ${i >= lo && i <= hi ? 'insel' : ''} ${b.repeatStart ? 'rs' : ''} ${b.repeatEnd ? 're' : ''} ${bad ? 'bad' : ''}`}
              onClick={(e) => selectBar(i, Number((e.target as HTMLElement).closest<HTMLElement>('[data-slot]')?.dataset.slot ?? 0))}
              aria-label={`Compás ${i + 1}: ${b.chords.join(' ') || 'vacío'}`}
              aria-pressed={i === cur}
            >
              {(b.section || b.ending) && (
                <span className="ced-tags">
                  {b.section && <b className="ced-sec">{b.section}</b>}
                  {b.ending && <span className="ced-end">{b.ending}.</span>}
                </span>
              )}
              <span className="ced-chords">
                {b.chords.map((c, k) => (
                  <span key={k} data-slot={k} className={`${c !== '' && !valid(c) ? 'err' : ''} ${i === cur && k === curSlot && b.chords.length > 1 ? 'curslot' : ''}`}>{c ? pretty(c) : '·'}</span>
                ))}
              </span>
            </button>
          );
        })}
        <button className="ced-bar add" onClick={() => insertAt(bars.length)} disabled={bars.length >= MAX_BARS} aria-label="Agregar compás al final">+</button>
      </div>

      <div className="ced-keypad">
        <div className="ced-slots">
          {bar.chords.map((c, k) => (
            <input
              key={k}
              type="text"
              value={c}
              className={k === curSlot ? 'on' : ''}
              onFocus={() => setSlot(k)}
              onChange={(e) => setChord(cur, k, e.target.value)}
              aria-label={`Acorde ${k + 1} del compás ${cur + 1}`}
              placeholder="Cm7"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={c !== '' && !valid(c)}
            />
          ))}
          <button onClick={() => selectBar(Math.max(0, cur - 1))} disabled={cur === 0} aria-label="Compás anterior">◂</button>
          <span className="ced-barno" aria-live="polite">{cur + 1}/{bars.length}</span>
          <button onClick={() => selectBar(Math.min(bars.length - 1, cur + 1))} disabled={cur === bars.length - 1} aria-label="Compás siguiente">▸</button>
          <button className={`ced-play ${playing ? 'on' : ''}`} onClick={() => void togglePlay()} aria-pressed={playing} aria-label={playing ? 'Detener' : 'Escuchar la grilla'}>{playing ? '■' : '▶'}</button>
          <button className="ced-tecla" onClick={() => setTecladoAbierto((v) => !v)} aria-expanded={tecladoAbierto} aria-label="Mostrar u ocultar el teclado de acordes">⌨</button>
        </div>
        {tecladoAbierto && (
          <>
            <div className="ced-pal" role="group" aria-label="Raíz">
              {ROOTS.map((r) => (
                <button key={r} onClick={() => pickRoot(r)} className={split(bar.chords[curSlot]).root === r ? 'on' : ''}>{pretty(r)}</button>
              ))}
            </div>
            <div className={`ced-pal ${masCalidades ? 'mas' : ''}`} role="group" aria-label="Calidad">
              {QUALITY_BUTTONS.map(([label, suf], i) => (
                <Fragment key={label}>
                  {i === QUALITY_MAIN && (
                    <button className="q-mas" onClick={() => setMasCalidades((v) => !v)} aria-expanded={masCalidades}>{masCalidades ? 'Menos ▴' : 'Más ▾'}</button>
                  )}
                  <button className={i >= QUALITY_MAIN ? 'q-extra' : ''} onClick={() => pickQuality(suf)} disabled={!split(bar.chords[curSlot]).root}>{label}</button>
                </Fragment>
              ))}
            </div>
          </>
        )}
      </div>

      {playErr && <p className="error" role="alert">{playErr}</p>}
      <div className="ced-panel card-inner">
        <p className="muted small">Compás {cur + 1}: tocá el acorde a editar, elegí raíz y calidad (o escribilo).</p>
        <div className="ced-marks">
          <label className="small">
            Tipo de compás{' '}
            <select value={doc.meter ?? '4/4'} onChange={(e) => changeMeter(e.target.value as Meter | '4/4')} aria-label="Tipo de compás">
              {(['4/4', ...METERS] as const).map((m) => (
                <option key={m} value={m}>{m === '3/4' ? '3/4 (vals)' : m === '6/8' ? '6/8' : '4/4'}</option>
              ))}
            </select>
          </label>
        </div>
        {meterNote && <p className="muted small" role="status">{meterNote}</p>}
        <div className="ced-marks">
          <button onClick={addChord} disabled={bar.chords.length >= maxChords} aria-label="Agregar acorde al compás">+ acorde</button>
          <button onClick={removeChord} disabled={bar.chords.length <= 1} aria-label="Quitar acorde del compás">− acorde</button>
          <button onClick={() => patchBar(cur, { chords: ['%'] })} disabled={cur === 0} title="Repite el compás anterior">%</button>
          <label className="small">
            <input type="checkbox" checked={cfg.auto} onChange={(e) => setCfg({ auto: e.target.checked })} /> Avanzar solo
          </label>
        </div>
        <details className="ced-mas" open={masAbierto} onToggle={(e) => e.target === e.currentTarget && setMasAbierto((e.target as HTMLDetailsElement).open)}>
          <summary>Secciones, repeticiones, rango y mover compases</summary>
        <div className="ced-marks">
          <label>
            Sección{' '}
            <select value={bar.section ?? ''} onChange={(e) => patchBar(cur, { section: e.target.value || undefined })}>
              <option value="">—</option>
              {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <button className={bar.repeatStart ? 'on' : ''} aria-pressed={!!bar.repeatStart} onClick={() => patchBar(cur, { repeatStart: !bar.repeatStart })}>𝄆 Inicio de repetición</button>
          <button className={bar.repeatEnd ? 'on' : ''} aria-pressed={!!bar.repeatEnd} onClick={() => patchBar(cur, { repeatEnd: !bar.repeatEnd })}>Fin de repetición 𝄇</button>
          <label>
            Final{' '}
            <select value={bar.ending ?? ''} onChange={(e) => patchBar(cur, { ending: e.target.value ? (Number(e.target.value) as 1 | 2) : undefined })}>
              <option value="">—</option>
              <option value="1">1.º</option>
              <option value="2">2.º</option>
            </select>
          </label>
        </div>

        <div className="ced-range" role="group" aria-label="Edición de compases">
          <button className={rangeMode ? 'on' : ''} aria-pressed={rangeMode} onClick={toggleRange}>
            {rangeMode ? `Rango: ${count} ${count === 1 ? 'compás' : 'compases'} (tocá el final)` : 'Elegir rango'}
          </button>
          <button onClick={doCopy}>Copiar</button>
          <button onClick={doCut}>Cortar</button>
          <button onClick={doPaste} disabled={!clip.length || bars.length >= MAX_BARS}>Pegar{clip.length ? ` (${clip.length})` : ''}</button>
          <button onClick={doRepeat} disabled={bars.length >= MAX_BARS}>Repetir</button>
          <button onClick={doDelete}>Borrar{count > 1 ? ` ${count}` : ''}</button>
        </div>

        <div className="ced-acts">
          <button onClick={() => insertAt(cur)}>Insertar antes</button>
          <button onClick={() => insertAt(cur + 1)}>Insertar después</button>
          <button onClick={() => move(-1)} disabled={cur === 0} aria-label="Mover compás a la izquierda">◀</button>
          <button onClick={() => move(1)} disabled={cur === bars.length - 1} aria-label="Mover compás a la derecha">▶</button>
        </div>
        </details>

        <details className="ced-shortcuts">
          <summary>Atajos: acordes de la tonalidad y plantillas</summary>
          <div className="ced-marks">
            <label>
              Tonalidad{' '}
              <select value={tkey} onChange={(e) => setTkey(e.target.value)} aria-label="Tonalidad de los atajos">
                {ROOTS.map((r) => <option key={r} value={r}>{pretty(r)}</option>)}
              </select>
            </label>
            <div className="seg" role="group" aria-label="Modo">
              <button className={!tminor ? 'on' : ''} onClick={() => setTminor(false)}>Mayor</button>
              <button className={tminor ? 'on' : ''} onClick={() => setTminor(true)}>Menor</button>
            </div>
          </div>
          <p className="muted small">Un toque pone el acorde en el casillero elegido:</p>
          <div className="ced-pal" role="group" aria-label="Acordes de la tonalidad">
            {diatonic(tkey, tminor).map((d) => (
              <button key={d.numeral} onClick={() => setWholeChord(d.sym)} title={d.sym}>
                <small>{pretty(d.numeral)}</small> {pretty(d.sym)}
              </button>
            ))}
          </div>
          <p className="muted small">Plantillas (se agregan después del compás elegido, en {pretty(tkey)}):</p>
          <div className="ced-pal" role="group" aria-label="Plantillas">
            {TEMPLATES.map((t) => (
              <button key={t.id} onClick={() => insertTemplate(t.id)} disabled={bars.length >= MAX_BARS}>{t.name}</button>
            ))}
          </div>
          <div className="ced-marks">
            <span className="muted small">Transponer toda la grilla:</span>
            <button onClick={() => shiftAll(-1)} aria-label="Bajar toda la grilla un semitono">− ½ tono</button>
            <button onClick={() => shiftAll(1)} aria-label="Subir toda la grilla un semitono">+ ½ tono</button>
            <button onClick={() => shiftAll(-5)} aria-label="Bajar toda la grilla una cuarta">↓ cuarta</button>
            <button onClick={() => shiftAll(5)} aria-label="Subir toda la grilla una cuarta">↑ cuarta</button>
          </div>
        </details>

      </div>
      {!chordsOk && <p className="muted small">Hay compases con acordes vacíos o inválidos (en rojo).</p>}
    </div>
  );
}
