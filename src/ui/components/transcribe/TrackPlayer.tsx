import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { engine as tone } from '../../../audio/engine';
import { buildMelody, mergeMelody } from '../../../content/melody';
import { savePhraseDraft } from '../../../content/phraseDraft';
import { type AcordesGuardados, saveMeta, SavedLoop, TrackMeta } from '../../../transcribe/audioStore';
import { aplicarElecciones, type Comparison, compareTranscriptions, type Diff, type Eleccion, lineaDe, quantizeDetected, type QNote, userNotes } from '../../../transcribe/compare';
import { createEngine, PlayerEngine } from '../../../transcribe/engine';
import { DECAE_DB, DEFAULT_SOLISTA, opcionesSolista, SOLISTAS, SOLISTA_IDS, type SolistaCfg, type SolistaId } from '../../../transcribe/solista';
import { usePersistent } from '../../../state/storage';
import { Separar } from './Separar';
import { CerrarVentana } from '../CerrarVentana';
import { RevisarNotas } from './RevisarNotas';
import { IdeasSolo } from './IdeasSolo';
import { NotasSobreAcordes } from './NotasSobreAcordes';
import { Acordes } from './Acordes';
import { aWav, mezclar, PISTAS, TODAS, type Ganancias, type Separado } from '../../../separar/mezcla';
import { elegirSolista } from '../../../transcribe/melodia';
import { aFrecuenciaDelModelo, notasConModelo } from '../../../transcribe/modelo';
import { hzToMidi } from '../../../transcribe/fft';
import { Filters, NO_FILTERS, TRUMPET_FILTERS } from '../../../transcribe/filters';
import { Grid, loopOfBars, Marker, MAX_BPM, MIN_BPM, snapRegion, snapTime, tapTempo, viewForRegion } from '../../../transcribe/grid';
import { analyzeFrame, DetectedNote, detectNotes, estimateTuning, FrameResult, TuningEstimate } from '../../../transcribe/pitch';
import { clampView, fitRegion, fmtTime, followView, normRegion, parseTime, Region, View, zoomView } from '../../../transcribe/regions';
import { notesToLine } from '../../../transcribe/toPhrase';
import { aMidi } from '../../../transcribe/midi';
import { rateAfter, repsToTarget, roundRate, Trainer } from '../../../transcribe/trainer';
import { midiName, prettyAcc } from '../../../theory/notes';
import { barLen, beatsPerBar, parseChart, pulseLen } from '../../../theory/chart';
import { navigate, usePersistentLibrary, useReading } from '../../hooks';
import { useWakeLock } from '../../wakeLock';
import { NotePad } from '../NotePad';
import { ViewMode, WaveView } from './WaveView';

const RATE_PRESETS = [50, 60, 70, 80, 90, 100];
const NUDGE = 0.1;
const LIGHT_KEY = 'hj:transcribir:liviano';
const newId = (p: string) => p + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const NOTE_PCS = [['Do', 0], ['Do♯', 1], ['Re', 2], ['Mi♭', 3], ['Mi', 4], ['Fa', 5], ['Fa♯', 6], ['Sol', 7], ['La♭', 8], ['La', 9], ['Si♭', 10], ['Si', 11]] as const;

/** Pantalla grande (la misma condición que el CSS de `html.tr-pro`): los paneles son cajones sobre la onda y se abre uno solo a la vez. */
const GRANDE = '(min-width: 1000px) and (min-height: 600px)';
function useGrande() {
  const [g, setG] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(GRANDE).matches);
  useEffect(() => {
    const m = window.matchMedia?.(GRANDE);
    if (!m) return;
    const f = () => setG(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return g;
}

function Panel({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  const grande = useGrande();
  return (
    <details className="panel" open={open} name={grande ? 'tr-panel' : undefined}>
      <summary>{title}</summary>
      <div className="panelbody">
        {children}
        <CerrarVentana titulo={title} />
      </div>
    </details>
  );
}

export function TrackPlayer({ initial, blob, onClose }: { initial: TrackMeta; blob: Blob; onClose: () => void }) {
  const [simple, setSimple] = useState(initial.simple);
  const [boot, setBoot] = useState<{ engine: PlayerEngine; reason?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<TrackMeta>(initial);
  // «Separar instrumentos»: la mezcla armada con las pistas reemplaza al audio mientras se escucha (el original sigue guardado)
  const [mezcla, setMezcla] = useState<{ blob: Blob; etiqueta: string } | null>(null);
  const [pistas, setPistas] = useState<Separado | null>(null);
  const [ganancias, setGanancias] = useState<Ganancias>(TODAS);
  // con el motor preciso la mezcla se cambia en vivo (sin recargar); sólo su nombre se guarda acá
  const [vivaEtiqueta, setVivaEtiqueta] = useState<string | null>(null);
  const audio = mezcla?.blob ?? blob;

  useEffect(() => {
    let alive = true;
    let eng: PlayerEngine | null = null;
    setBoot(null);
    setError(null);
    setVivaEtiqueta(null);
    createEngine(audio, simple)
      .then((c) => {
        if (!alive) return c.engine.dispose();
        eng = c.engine;
        setBoot(c);
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
      eng?.dispose();
    };
  }, [audio, simple]);

  if (error)
    return (
      <section className="card">
        <header>
          <h3>{initial.name}</h3>
          <button onClick={onClose}>Cerrar</button>
        </header>
        <p role="alert" style={{ color: 'var(--bad)' }}>{error}</p>
      </section>
    );
  if (!boot)
    return (
      <section className="card">
        <header>
          <h3>{initial.name}</h3>
          <button onClick={onClose}>Cerrar</button>
        </header>
        <p className="muted" role="status">Preparando el audio… (se decodifica entero para poder repetir los loops sin cortes)</p>
      </section>
    );
  return (
    <Loaded
      key={String(simple)}
      original={blob}
      pistas={{ sep: pistas, setSep: setPistas, g: ganancias, setG: setGanancias }}
      usando={mezcla?.etiqueta ?? vivaEtiqueta}
      pistaId={initial.id}
      onUsar={(b, etiqueta) => setMezcla(b ? { blob: b, etiqueta } : null)}
      onEtiqueta={setVivaEtiqueta}
      meta={latest.current}
      onMeta={(m) => (latest.current = m)}
      engine={boot.engine}
      reason={boot.reason}
      simple={simple}
      onSimple={setSimple}
      onClose={onClose}
    />
  );
}

function Loaded({
  pistaId,
  onEtiqueta,
  original,
  pistas,
  usando,
  onUsar,
  meta,
  onMeta,
  engine,
  reason,
  simple,
  onSimple,
  onClose,
}: {
  pistaId: string;
  onEtiqueta: (e: string | null) => void;
  original: Blob;
  pistas: { sep: Separado | null; setSep: (s: Separado | null) => void; g: Ganancias; setG: (g: Ganancias) => void };
  usando: string | null;
  onUsar: (b: Blob | null, etiqueta: string) => void;
  meta: TrackMeta;
  onMeta: (m: TrackMeta) => void;
  engine: PlayerEngine;
  reason?: string;
  simple: boolean;
  onSimple: (v: boolean) => void;
  onClose: () => void;
}) {
  const duration = engine.duration;
  const [, repintar] = useState(0);
  // «Separar instrumentos»: con el motor preciso la mezcla entra en vivo; con el reproductor simple hay que recargar el audio
  const [soloSinBase, setSoloSinBase] = useState(true);
  const aplicarMezcla = async (m: { left: Float32Array; right: Float32Array; sampleRate: number } | null, etiqueta: string) => {
    if (engine.swapMix) {
      const ok = await engine.swapMix(m);
      if (ok) {
        onEtiqueta(m ? etiqueta : null);
        repintar((v) => v + 1);
      }
      return ok;
    }
    onUsar(m ? aWav(m.left, m.right, m.sampleRate) : null, etiqueta);
    return true;
  };
  /** Si el tema ya está separado, el solista se busca en «Otros» + «Voz» (sin bajo ni batería): se pone esa mezcla antes de analizar. */
  const prepararSolista = async () => {
    if (!pistas.sep || !soloSinBase) return;
    // con el solista ya sacado de «Otros», se analiza sólo él: ahí no se cuelan el piano ni los acordes
    const g: Ganancias = pistas.sep.solista ? { drums: 0, bass: 0, other: 0, vocals: 0, guitar: 0, piano: 0, solista: 1 } : { drums: 0, bass: 0, other: 1, vocals: 1, guitar: 0, piano: 0 };
    const etiqueta = `Suenan: ${[...PISTAS.filter((p) => g[p.id] > 0).map((p) => p.label), ...((g.solista ?? 0) > 0 ? ['Solista'] : [])].join(', ')}`;
    pistas.setG(g);
    if (usando !== etiqueta) await aplicarMezcla({ ...mezclar(pistas.sep, g), sampleRate: pistas.sep.sampleRate }, etiqueta);
  };
  // en pantallas grandes la pantalla entera es del reproductor (onda grande y controles al costado): ver `html.tr-pro` en styles.css
  useEffect(() => {
    document.documentElement.classList.add('tr-pro');
    return () => document.documentElement.classList.remove('tr-pro');
  }, []);
  const { view: reading } = useReading();
  const written = reading === 'Bb';
  const shift = written ? 2 : 0;
  const nm = (midi: number) => prettyAcc(midiName(midi + shift));

  const [acordes, setAcordes] = useState<AcordesGuardados | null>(meta.acordes ?? null);
  const [rate, setRate] = useState(meta.rate);
  const [semis, setSemis] = useState(meta.pitchSemis);
  const [cents, setCents] = useState(meta.pitchCents);
  const [filters, setFilters] = useState<Filters>(meta.filters);
  const [region, setRegion] = useState<Region | null>(meta.region);
  const [loopOn, setLoopOn] = useState(meta.loopOn);
  const [saved, setSaved] = useState<SavedLoop[]>(meta.loops);
  const [markers, setMarkers] = useState<Marker[]>(meta.markers);
  const [grid, setGrid] = useState<Grid | null>(meta.grid);
  const [trainer, setTrainer] = useState<Trainer>(meta.trainer);
  const [text, setText] = useState(meta.text);
  const [clickOn, setClickOn] = useState(meta.clickOn);
  const [clickGain, setClickGain] = useState(meta.clickGain);
  const [tuneEst, setTuneEst] = useState<TuningEstimate | 'none' | 'working' | null>(null);
  const [mode, setMode] = useState<ViewMode>(meta.viewMode);
  const [view, setView] = useState<View>(() => (meta.region ? fitRegion(meta.region, duration) : { start: 0, dur: duration }));
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(meta.pos);
  const [live, setLive] = useState<FrameResult | null>(null);
  const [notes, setNotes] = useState<DetectedNote[] | null>(null);
  const [sens, setSens] = useState(0.35);
  const [solista, setSolista] = usePersistent<SolistaCfg>('solista', DEFAULT_SOLISTA);
  const [detecting, setDetecting] = useState(false);
  const [listening, setListening] = useState(false);
  const [loopCount, setLoopCount] = useState(0);
  const [snapOn, setSnapOn] = useState(true);
  const [loopName, setLoopName] = useState('');
  const [msg, setMsg] = useState('');
  // estiramiento liviano: preferencia del aparato (no del audio)
  const [light, setLightState] = useState(() => { try { return localStorage.getItem(LIGHT_KEY) === '1'; } catch { return false; } });
  const setLight = (v: boolean) => { setLightState(v); try { if (v) localStorage.setItem(LIGHT_KEY, '1'); else localStorage.removeItem(LIGHT_KEY); } catch { /* sin almacenamiento */ } };
  useWakeLock(playing);
  const [refPc, setRefPc] = useState(0);
  const [refOct, setRefOct] = useState(4);

  // valores calientes para el bucle de animación y los eventos del motor
  const timeRef = useRef(meta.pos);
  const viewRef = useRef(view);
  const rateRef = useRef(rate);
  const trainerRef = useRef(trainer);
  const trainBase = useRef(0);
  const taps = useRef<number[]>([]);
  const snapshot = useRef({ rate, semis, cents, filters, region, loopOn, saved, markers, grid, trainer, text, mode, simple, clickOn, clickGain, acordes });
  viewRef.current = view;
  rateRef.current = rate;
  trainerRef.current = trainer;
  snapshot.current = { rate, semis, cents, filters, region, loopOn, saved, markers, grid, trainer, text, mode, simple, clickOn, clickGain, acordes };

  // ---- guardado (para seguir otro día)
  const persist = useCallback(() => {
    const s = snapshot.current;
    const m: TrackMeta = {
      ...meta,
      duration,
      pos: timeRef.current,
      rate: s.rate,
      pitchSemis: s.semis,
      pitchCents: s.cents,
      filters: s.filters,
      region: s.region,
      loopOn: s.loopOn,
      loops: s.saved,
      markers: s.markers,
      grid: s.grid,
      trainer: s.trainer,
      text: s.text,
      viewMode: s.mode,
      simple: s.simple,
      clickOn: s.clickOn,
      clickGain: s.clickGain,
      acordes: s.acordes ?? undefined,
      opened: Date.now(),
    };
    onMeta(m);
    void saveMeta(m).catch(() => undefined);
  }, [meta, duration, onMeta]);
  useEffect(() => {
    const t = setTimeout(persist, 700);
    return () => clearTimeout(t);
  }, [rate, semis, cents, filters, region, loopOn, saved, markers, grid, trainer, text, mode, clickOn, clickGain, acordes, persist]);
  useEffect(() => {
    const onHide = () => persist();
    // en el celular, al cambiar de app la pestaña puede cerrarse sin "pagehide": se guarda también al ocultarse
    const onVis = () => document.visibilityState === 'hidden' && persist();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
      persist();
      engine.pause();
      tone.stopLine();
    };
  }, [persist, engine]);

  // ---- motor: estado inicial y eventos
  useEffect(() => {
    engine.setRate(meta.rate);
    engine.setPitch(meta.pitchSemis, meta.pitchCents);
    engine.setFilters(meta.filters);
    engine.setLoop(meta.loopOn && meta.region ? meta.region : null);
    engine.setGap(meta.trainer.on ? meta.trainer.gap : 0);
    engine.setClick(meta.clickOn && meta.grid ? { ...meta.grid, gain: meta.clickGain } : null);
    engine.seek(meta.pos);
    const offs = [
      engine.on('state', () => setPlaying(engine.playing)),
      engine.on('ended', () => setPlaying(false)),
      engine.on('error', (m) => setMsg(String(m))),
      engine.on('loop', (n) => {
        const k = Number(n) - trainBase.current;
        setLoopCount(k);
        const next = rateAfter(rateRef.current, trainerRef.current, k);
        if (next !== rateRef.current) setRate(next);
      }),
    ];
    return () => offs.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);
  useEffect(() => engine.setQuality(!light), [engine, light]);
  useEffect(() => engine.setRate(rate), [engine, rate]);
  useEffect(() => engine.setPitch(semis, cents), [engine, semis, cents]);
  useEffect(() => engine.setFilters(filters), [engine, filters]);
  useEffect(() => engine.setLoop(loopOn && region ? region : null), [engine, loopOn, region]);
  useEffect(() => engine.setGap(trainer.on ? trainer.gap : 0), [engine, trainer.on, trainer.gap]);
  useEffect(() => engine.setClick(clickOn && grid ? { bpm: grid.bpm, offset: grid.offset, beats: grid.beats, gain: clickGain } : null), [engine, clickOn, clickGain, grid]);

  const resetTraining = useCallback(() => {
    trainBase.current = engine.loops;
    setLoopCount(0);
  }, [engine]);
  useEffect(resetTraining, [region, loopOn, trainer.on, resetTraining]);
  const userRate = (r: number) => {
    setRate(Math.min(2, Math.max(0.25, roundRate(r))));
    resetTraining();
  };

  // ---- reloj: posición, vista que sigue al cursor y nota que suena
  useEffect(() => {
    let raf = 0;
    let lastUi = 0;
    let lastPitch = 0;
    const tick = () => {
      const t = engine.position();
      timeRef.current = t;
      const now = performance.now();
      if (engine.playing) {
        const v = followView(viewRef.current, t, duration);
        if (v !== viewRef.current) setView(v);
        if (engine.analysis && now - lastPitch > 220) {
          lastPitch = now;
          const an = engine.analysis;
          const f = snapshot.current.filters;
          setLive(analyzeFrame(an.mono, an.sampleRate, t * an.sampleRate, { hp: f.hp, lp: f.lp || undefined }));
        }
      }
      if (now - lastUi > 100) {
        lastUi = now;
        setTime(t);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine, duration]);

  // ---- transporte
  const seek = useCallback(
    (t: number) => {
      engine.seek(t);
      timeRef.current = t;
      setTime(t);
      setLive(null);
    },
    [engine],
  );
  const toggle = useCallback(() => {
    if (engine.playing) return engine.pause();
    tone.stopLine();
    setListening(false);
    const r = snapshot.current.loopOn ? snapshot.current.region : null;
    if (r && (timeRef.current < r.start || timeRef.current >= r.end - 0.05)) seek(r.start);
    void engine.play().catch(() => setMsg('No se pudo reproducir este archivo.'));
  }, [engine, seek]);

  // ---- selección
  const snap = grid && snapOn ? (t: number) => snapTime(grid, t, 'beat') : null;
  const setA = (t: number) => {
    const s = snap ? snap(t) : t;
    const r = normRegion(s, region && region.end > s + 0.1 ? region.end : duration, duration);
    if (r) {
      setRegion(r);
      setLoopOn(true);
    }
  };
  const setB = (t: number) => {
    const s = snap ? snap(t) : t;
    const r = normRegion(region && region.start < s - 0.1 ? region.start : 0, s, duration);
    if (r) {
      setRegion(r);
      setLoopOn(true);
    }
  };
  const nudge = (edge: 'start' | 'end', d: number) => {
    if (!region) return;
    const r = edge === 'start' ? normRegion(region.start + d, region.end, duration) : normRegion(region.start, region.end + d, duration);
    if (r) setRegion(r);
  };
  /** Pasa la selección al tramo de al lado (del mismo largo): para sacar un solo frase por frase. */
  const shiftRegion = (dir: 1 | -1) => {
    if (!region) return;
    const len = region.end - region.start;
    const start = Math.min(Math.max(0, region.start + dir * len), Math.max(0, duration - len));
    const r = normRegion(start, start + len, duration);
    if (!r || Math.abs(r.start - region.start) < 0.01) return;
    setRegion(r);
    setLoopOn(true);
    setView((v) => (r.start >= v.start && r.end <= v.start + v.dur ? v : fitRegion(r, duration)));
    seek(r.start);
  };
  /** Acorta a la mitad o duplica la selección, dejando fijo el inicio. */
  const scaleRegion = (f: number) => {
    if (!region) return;
    const r = normRegion(region.start, Math.min(duration, region.start + Math.max(0.3, (region.end - region.start) * f)), duration);
    if (r) setRegion(r);
  };
  const editTime = (edge: 'start' | 'end') => {
    if (!region) return;
    const txt = window.prompt(edge === 'start' ? 'Inicio (m:ss.s)' : 'Fin (m:ss.s)', fmtTime(region[edge]));
    const t = txt == null ? null : parseTime(txt);
    if (t == null) return;
    const r = edge === 'start' ? normRegion(t, region.end, duration) : normRegion(region.start, t, duration);
    if (r) setRegion(r);
  };
  const onRegion = (r: Region | null) => {
    setRegion(r);
    if (r && !loopOn) setLoopOn(true);
  };
  const zoom = (f: number) => setView((v) => zoomView(v, f, v.start <= timeRef.current && timeRef.current <= v.start + v.dur ? timeRef.current : v.start + v.dur / 2, duration));
  const whole = view.dur >= duration - 0.01;

  // ---- pasajes y marcadores
  const sameAs = (l: SavedLoop, r: Region | null) => !!r && Math.abs(r.start - l.start) < 0.01 && Math.abs(r.end - l.end) < 0.01;
  /** El pasaje guardado que coincide con la selección actual, si lo hay. */
  const current = saved.find((l) => sameAs(l, region)) ?? null;
  const saveLoop = () => {
    if (!region || current) return;
    // el número sigue al más alto usado, para no repetir nombres después de borrar
    const n = saved.reduce((m, l) => Math.max(m, Number(/^Pasaje (\d+)$/.exec(l.name)?.[1] ?? 0)), 0) + 1;
    const name = loopName.trim() || `Pasaje ${n}`;
    setSaved([...saved, { id: newId('l'), name: name.slice(0, 60), start: region.start, end: region.end, rate }].sort((a, b) => a.start - b.start));
    setLoopName('');
    setMsg(`"${name}" guardado con la velocidad actual. Queda en este audio para los próximos días.`);
  };
  const renameLoop = (l: SavedLoop) => {
    const n = window.prompt('Nombre del pasaje', l.name);
    if (n && n.trim()) setSaved(saved.map((x) => (x.id === l.id ? { ...x, name: n.trim().slice(0, 60) } : x)));
  };
  const activate = (l: SavedLoop) => {
    const r = normRegion(l.start, l.end, duration);
    if (!r) return;
    setRegion(r);
    setLoopOn(true);
    if (l.rate) userRate(l.rate);
    setView(fitRegion(r, duration));
    seek(r.start);
  };
  const addMarker = () => {
    const t = timeRef.current;
    setMarkers((ms) => [...ms, { id: newId('m'), t, name: `M${ms.length + 1}` }].sort((a, b) => a.t - b.t));
  };

  // ---- compases
  const tap = () => {
    const r = tapTempo([...taps.current, performance.now() / 1000]);
    taps.current = r.taps;
    if (r.bpm) setGrid((g) => ({ bpm: r.bpm!, offset: g?.offset ?? 0, beats: g?.beats ?? 4 }));
  };
  const setBeatOne = () => setGrid((g) => ({ bpm: g?.bpm ?? 120, offset: timeRef.current, beats: g?.beats ?? 4 }));
  const barLoop = (n: number) => {
    if (!grid) return;
    const r = loopOfBars(grid, timeRef.current, n, duration);
    if (r) {
      setRegion(r);
      setLoopOn(true);
      setView(viewForRegion(r, duration));
      seek(r.start);
    }
  };

  // ---- notas
  const detect = () => {
    const an = engine.analysis;
    if (!an) return;
    const a = region ? region.start : view.start;
    const b = region ? region.end : Math.min(view.start + view.dur, a + 90);
    setDetecting(true);
    setMsg('');
    window.setTimeout(() => {
      const found = detectNotes(an.mono, an.sampleRate, a, b, { ...opcionesSolista(solista), hp: filters.hp, lp: filters.lp || undefined });
      setNotes(found);
      setMode('spec');
      setDetecting(false);
      setMsg(found.length ? `${found.length} notas detectadas entre ${fmtTime(a)} y ${fmtTime(b)}.` : 'No se detectaron notas en ese tramo.');
    }, 30);
  };
  /** «Aislar solista» con el modelo de IA: todas las notas del tramo y, de ellas, la línea del instrumento elegido. */
  const cancelarIA = useRef<AbortController | null>(null);
  const detectIA = async () => {
    setDetecting(true);
    try {
      await prepararSolista();
    } catch {
      /* si no se pudo cambiar la mezcla se analiza lo que suena */
    }
    const an = engine.analysis;
    if (!an) return setDetecting(false);
    const a = region ? region.start : view.start;
    const b = region ? region.end : Math.min(view.start + view.dur, a + 90);
    setDetecting(true);
    setMsg('Cargando el modelo (la primera vez baja ~3 MB)…');
    const ctl = new AbortController();
    cancelarIA.current = ctl;
    let motorIA = '';
    try {
      const todas = await notasConModelo(aFrecuenciaDelModelo(an.mono, an.sampleRate, a, b), document.baseURI, a, (p) => setMsg(`Analizando con el modelo… ${Math.round(p * 100)} %`), ctl.signal, (m) => (motorIA = m));
      const s = SOLISTAS[solista.inst];
      const found = elegirSolista(todas, { minMidi: Math.round(hzToMidi(s.fmin)), maxMidi: Math.round(hzToMidi(s.fmax)) });
      setNotes(found);
      setMode('spec');
      setMsg(found.length ? `${found.length} notas del solista (${s.label.toLowerCase()}) entre ${fmtTime(a)} y ${fmtTime(b)}; el modelo oyó ${todas.length} en total${motorIA ? ` (motor: ${motorIA})` : ''}.` : 'El modelo no encontró notas del solista en ese tramo.');
    } catch (e) {
      if ((e as Error).message === 'Cancelado.') setMsg('Análisis con el modelo cancelado.');
      else {
        console.warn('Modelo de notas', e);
        setMsg('No se pudo usar el modelo (¿sin conexión la primera vez?). «Detectar notas» sigue funcionando sin él.');
      }
    } finally {
      cancelarIA.current = null;
      setDetecting(false);
    }
  };
  const estimate = () => {
    const an = engine.analysis;
    if (!an) return;
    setTuneEst('working');
    window.setTimeout(() => {
      const e = estimateTuning(an.mono, an.sampleRate, { hp: filters.hp, lp: filters.lp || undefined });
      setTuneEst(e ?? 'none');
    }, 30);
  };
  const shown = notes ? notes.filter((n) => n.strength >= sens) : null;
  const listen = () => {
    if (!shown?.length) return;
    if (listening) {
      tone.stopLine();
      return setListening(false);
    }
    engine.pause();
    const t0 = shown[0].start;
    setListening(true);
    void tone.playLine(shown.map((n) => ({ midi: n.midi, start: n.start - t0, dur: n.end - n.start })), () => setListening(false));
  };
  // ---- pasar lo detectado a la melodía de un tema propio ----
  const [lib, setLib] = usePersistentLibrary();
  const [toTune, setToTune] = useState<{ open: boolean; id: string; bar: number; beat: number }>({ open: false, id: '', bar: 1, beat: 1 });
  const userTunes = ((lib.tunes ?? []) as { id?: unknown; name?: unknown; chart?: unknown }[]).flatMap((t) => (typeof t?.id === 'string' && typeof t.name === 'string' && typeof t.chart === 'string' ? [{ id: t.id, name: t.name, chart: t.chart }] : []));
  const targetTune = userTunes.find((t) => t.id === toTune.id) ?? userTunes[0];
  const targetChart = (() => {
    try {
      return targetTune ? parseChart(targetTune.chart) : null;
    } catch {
      return null;
    }
  })();
  const bl = targetChart ? barLen(targetChart) : 8;
  const pulse = targetChart ? pulseLen(targetChart) : 2;
  const beats = targetChart ? beatsPerBar(targetChart) : 4;
  const toMelody = () => {
    if (!shown?.length || !targetTune || !targetChart) return;
    let bpm = grid?.bpm ?? 0;
    if (!bpm) {
      const a = window.prompt('¿A qué tempo (negras por minuto) está este pasaje? Hace falta para pasar las notas a corcheas.', '120');
      bpm = Number(a);
      if (!(bpm >= MIN_BPM && bpm <= MAX_BPM)) return;
    }
    const t0 = region ? region.start : shown[0].start;
    const r = notesToLine(shown, bpm, t0);
    if (!r) return setMsg('No se pudo armar la frase.');
    const stored = (lib.tunes as { id?: unknown; melody?: unknown }[]).find((t) => t.id === targetTune.id);
    const at = (toTune.bar - 1) * bl + (toTune.beat - 1) * pulse;
    const merged = mergeMelody(typeof stored?.melody === 'string' ? stored.melody : undefined, r.line, at);
    if (!merged) return setMsg('No se pudo armar la melodía.');
    const ok = buildMelody(targetChart, merged.line, 'C');
    if (typeof ok === 'string') return setMsg(`No entra en «${targetTune.name}»: ${ok}`);
    setLib({ tunes: (lib.tunes as { id?: unknown }[]).map((t) => (t.id === targetTune.id ? { ...t, melody: ok.line } : t)) as typeof lib.tunes });
    setMsg(`Listo: puse la frase en «${targetTune.name}», desde el compás ${toTune.bar}. Es una estimación: abrila en el Play-along, escuchala con «Oír la línea» y corregí lo que no coincida.`);
    setToTune((v) => ({ ...v, open: false }));
  };
  // ---- comparar con la transcripción de la persona ----
  interface CmpState {
    open: boolean;
    reading: 'Bb' | 'C';
    line: string;
    tuneId: string;
    bar: number;
    beat: number;
    error: string;
    /** Con cuál se queda cada diferencia (por defecto, con la propia). */
    pick: Record<number, Eleccion>;
    result: { c: Comparison; user: QNote[]; det: QNote[]; bpm: number; t0: number; offset: number; bl: number; pulse: number; hasTune: boolean } | null;
  }
  const [cmp, setCmp] = useState<CmpState>({ open: false, reading: 'Bb', line: '', tuneId: '', bar: 1, beat: 1, error: '', pick: {}, result: null });
  const cmpTune = userTunes.find((t) => t.id === cmp.tuneId) ?? null;
  const cmpChart = (() => {
    try {
      return cmpTune ? parseChart(cmpTune.chart) : null;
    } catch {
      return null;
    }
  })();
  const stopCmp = () => {
    tone.stopLine();
    setListening(false);
  };
  const playNotes = (notes: QNote[], bpm: number) => {
    stopCmp();
    if (!notes.length) return;
    engine.pause();
    const eighth = 30 / bpm;
    setListening(true);
    void tone.playLine(notes.map((n) => ({ midi: n.midi, start: n.start * eighth, dur: n.dur * eighth })), () => setListening(false));
  };
  const runCompare = () => {
    if (!shown?.length) return;
    const mine = userNotes(cmp.line, cmp.reading);
    if (typeof mine === 'string') return setCmp((v) => ({ ...v, error: mine, result: null }));
    let bpm = grid?.bpm ?? 0;
    if (!bpm) {
      const a = window.prompt('¿A qué tempo (negras por minuto) está este pasaje? Hace falta para pasar las notas a corcheas.', '120');
      bpm = Number(a);
      if (!(bpm >= MIN_BPM && bpm <= MAX_BPM)) return;
    }
    const t0 = region ? region.start : shown[0].start;
    const detected = quantizeDetected(shown, bpm, t0);
    const blc = cmpChart ? barLen(cmpChart) : 8;
    const pu = cmpChart ? pulseLen(cmpChart) : 2;
    const offset = cmpChart ? (cmp.bar - 1) * blc + (cmp.beat - 1) * pu : 0;
    const chordAt = cmpChart ? (e: number) => cmpChart.chords.find((c) => offset + e >= c.start && offset + e < c.start + c.dur)?.chord ?? null : undefined;
    // tiempo fuerte: el primer pulso del compás (y el tercero en 4/4)
    const strong = cmpChart ? (e: number) => { const p = (offset + e) % blc; return p % pu === 0 && (p === 0 || (blc / pu === 4 && p === 2 * pu)); } : undefined;
    const c = compareTranscriptions(mine, detected, { chordAt, strong, bb: cmp.reading === 'Bb' });
    setCmp((v) => ({ ...v, error: '', pick: {}, result: { c, user: mine, det: detected, bpm, t0, offset, bl: blc, pulse: pu, hasTune: !!cmpChart } }));
  };
  const aceptarSugerencias = () => setCmp((v) => (v.result ? { ...v, pick: Object.fromEntries(v.result.c.diffs.filter((d) => d.quien === 'el detector').map((d) => [d.id, 'detectada' as Eleccion])) } : v));
  const aplicar = () => {
    if (!cmp.result) return;
    const nuevas = aplicarElecciones(cmp.result.c, cmp.pick);
    const hubo = Object.values(cmp.pick).filter((x) => x === 'detectada').length;
    setCmp((v) => ({ ...v, line: lineaDe(nuevas, v.reading), result: null, pick: {}, error: '' }));
    setMsg(hubo ? `Apliqué ${hubo} cambio${hubo === 1 ? '' : 's'} a tu transcripción: está en el cuadro de notas. Podés escucharla, volver a comparar, o copiarla a Vocabulario o a la melodía de un tema.` : 'No elegiste ningún cambio: tu transcripción quedó igual.');
  };
  const where = (d: Diff) => {
    const r = cmp.result!;
    if (r.hasTune) {
      const abs = r.offset + d.at;
      return `compás ${Math.floor(abs / r.bl) + 1}, tiempo ${Math.floor((abs % r.bl) / r.pulse) + 1}`;
    }
    return `a los ${fmtTime(r.t0 + d.at * (30 / r.bpm))}`;
  };
  const KIND: Record<Diff['kind'], string> = { altura: 'Altura distinta', falta: 'Falta una nota', sobra: 'Nota de más', ritmo: 'Ritmo distinto', duracion: 'Duración distinta' };
  /** Baja las notas que se ven como archivo MIDI (en Si♭ o en concierto, según la lectura elegida). */
  const exportarMidi = () => {
    if (!shown?.length) return;
    const t0 = region ? region.start : shown[0].start;
    const bytes = aMidi(shown, { bpm: grid?.bpm ?? 120, t0, transponer: shift, nombre: meta.name.replace(/\.[^.]+$/, ''), compas: grid?.beats });
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'notas'}.mid`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg(`Archivo MIDI con ${shown.length} notas (${written ? 'escritas para trompeta en Si♭' : 'en tono de concierto'}; tempo ${Math.round(grid?.bpm ?? 120)}${grid ? '' : ', supuesto: marcá el tempo en «Compases» para que la partitura quede bien'}).`);
  };
  const toPhrase = () => {
    if (!shown?.length) return;
    let bpm = grid?.bpm ?? 0;
    if (!bpm) {
      const a = window.prompt('¿A qué tempo (negras por minuto) está este pasaje? Hace falta para pasar las notas a corcheas.', '120');
      bpm = Number(a);
      if (!(bpm >= MIN_BPM && bpm <= MAX_BPM)) return;
    }
    const t0 = region ? region.start : shown[0].start;
    const r = notesToLine(shown, bpm, t0);
    if (!r) return setMsg('No se pudo armar la frase.');
    savePhraseDraft({ name: `${meta.name} ${fmtTime(t0, 0)}`.slice(0, 80), tempo: Math.round(bpm), line: r.line, idea: `Estimada automáticamente de "${meta.name}". Verificá de oído y corregí.` });
    navigate('#/vocabulario');
  };

  // ---- teclado (computadora)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = timeRef.current;
      if (e.key === ' ') toggle();
      else if (e.key === 'l' || e.key === 'L') setLoopOn((v) => !v);
      else if (e.key === '[') setA(t);
      else if (e.key === ']') setB(t);
      else if (e.key === 'm' || e.key === 'M') addMarker();
      else if (e.key === 'ArrowLeft') seek(t - (e.shiftKey ? 1 : 5));
      else if (e.key === 'ArrowRight') seek(t + (e.shiftKey ? 1 : 5));
      else if (e.key === 'ArrowUp') userRate(rateRef.current + 0.05);
      else if (e.key === 'ArrowDown') userRate(rateRef.current - 0.05);
      else if (e.key === '+' || e.key === '=') zoom(0.5);
      else if (e.key === '-') zoom(2);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hpOn = filters.hp > 0;
  const lpOn = filters.lp > 0;
  const refMidi = (refOct + 1) * 12 + refPc - shift;

  return (
    <section className="card tp">
      <div className="tp-top">
      <header>
        <h3>{meta.name}</h3>
        <button onClick={onClose}>Cerrar</button>
      </header>
      {reason && <p className="muted small" role="status">{reason}</p>}
      {msg && <p className="muted small" role="status">{msg}</p>}

      <div className="row viewbar">
        <div className="seg" role="group" aria-label="Tipo de vista">
          <button className={mode === 'wave' ? 'on' : ''} onClick={() => setMode('wave')}>Onda</button>
          <button className={mode === 'spec' ? 'on' : ''} onClick={() => setMode('spec')} disabled={!engine.analysis} title={engine.analysis ? '' : 'No disponible con el reproductor simple'}>
            Espectrograma
          </button>
        </div>
        <button onClick={() => zoom(0.5)} disabled={view.dur <= 1.01} aria-label="Acercar">＋</button>
        <button onClick={() => zoom(2)} disabled={whole} aria-label="Alejar">－</button>
        <button onClick={() => setView({ start: 0, dur: duration })} disabled={whole}>Todo</button>
        <button onClick={() => region && setView(fitRegion(region, duration))} disabled={!region}>Ver selección</button>
      </div>
      </div>

      <div className="tp-wave">
      <WaveView
        duration={duration}
        peaks={engine.peaks}
        analysis={engine.analysis}
        mode={mode}
        view={view}
        onView={(v) => setView(clampView(v, duration))}
        region={region}
        onRegion={onRegion}
        loopOn={loopOn}
        markers={markers}
        saved={saved}
        grid={grid}
        notes={shown}
        timeRef={timeRef}
        playing={playing}
        snap={snap}
        onSeek={seek}
        written={written}
      />

      {!engine.peaks && mode === 'wave' && <p className="muted small">Este audio es muy largo para dibujar la onda, pero podés marcar pasajes igual.</p>}
      </div>

      <div className="tp-bottom">
      <div className="tp-dock">
      {/* queda pegado arriba al bajar a los paneles: reproducir y retroceder siempre a mano */}
      <div className="transport">
        <button onClick={() => seek(region && loopOn ? region.start : 0)} aria-label={region && loopOn ? 'Ir al inicio del loop' : 'Ir al inicio'}>⏮</button>
        <button onClick={() => seek(Math.max(0, timeRef.current - 5))} aria-label="Retroceder 5 segundos">−5 s</button>
        <button className="primary bigplay" onClick={toggle} aria-label={playing ? 'Pausa' : 'Reproducir'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <button onClick={() => seek(Math.min(duration, timeRef.current + 5))} aria-label="Avanzar 5 segundos">+5 s</button>
        <button className={loopOn ? 'on' : ''} onClick={() => setLoopOn((v) => !v)} disabled={!region} aria-pressed={loopOn} aria-label={`Loop ${loopOn ? 'sí' : 'no'}`}>
          ⟲
        </button>
        <span className="timebox">
          <b className="timeread">{fmtTime(time)}</b>
          <span className="muted"> / {fmtTime(duration)} · {Math.round(rate * 100)} %</span>
        </span>
      </div>

      {saved.length > 0 && (
        <div className="savedchips" role="group" aria-label="Pasajes guardados">
          {saved.map((l) => (
            <button key={l.id} className={sameAs(l, region) ? 'on' : ''} aria-pressed={sameAs(l, region)} onClick={() => activate(l)} title={`${fmtTime(l.start)} – ${fmtTime(l.end)}`}>
              {l.name}
            </button>
          ))}
        </div>
      )}

      <div className="livepitch" aria-live="off">
        {live && engine.playing ? (
          <>
            <b>{nm(live.midi)}</b>
            <span className="muted">
              {' '}
              {Math.round((live.midi - Math.round(live.midi)) * 100) >= 0 ? '+' : ''}
              {Math.round((live.midi - Math.round(live.midi)) * 100)}¢ · suena {prettyAcc(midiName(live.midi))} (concierto) ·{' '}
              {live.strength < 0.25 ? 'poco clara' : live.strength < 0.6 ? 'aceptable' : 'clara'}
            </span>
          </>
        ) : (
          <span className="muted small">{engine.analysis ? 'Al reproducir se muestra la nota que suena.' : 'La nota que suena sólo se muestra con el motor preciso.'}</span>
        )}
      </div>

      <div className="rate">
        <div className="ratehead">
          <label htmlFor="tp-rate">
            Velocidad: <b>{Math.round(rate * 100)} %</b>
          </label>
          <button onClick={() => userRate(rate - 0.05)} aria-label="Bajar 5 puntos">− 5</button>
          <button onClick={() => userRate(rate + 0.05)} aria-label="Subir 5 puntos">+ 5</button>
        </div>
        <input id="tp-rate" type="range" min={25} max={200} step={5} value={Math.round(rate * 100)} onChange={(e) => userRate(Number(e.target.value) / 100)} aria-label="Velocidad" />
        <div className="seg ratepresets" role="group" aria-label="Velocidades frecuentes">
          {RATE_PRESETS.map((p) => (
            <button key={p} className={Math.round(rate * 100) === p ? 'on' : ''} onClick={() => userRate(p / 100)}>{p}</button>
          ))}
        </div>
      </div>

      <div className="selection">
        <div className="row">
          <button onClick={() => setA(time)}>Inicio aquí [</button>
          <button onClick={() => setB(time)}>Fin aquí ]</button>
          <button onClick={addMarker}>＋ Marcador</button>
          {region && (
            <button className={current ? 'on' : 'primary'} onClick={() => (current ? renameLoop(current) : saveLoop())} aria-label={current ? `Pasaje guardado: ${current.name}. Cambiar el nombre` : 'Guardar la selección como pasaje'}>
              {current ? `✓ ${current.name}` : '★ Guardar pasaje'}
            </button>
          )}
          {region && <button onClick={() => { setRegion(null); setLoopOn(false); }}>Quitar selección</button>}
        </div>
        {region ? (
          <>
          <div className="row">
            <span>
              Selección: <button className="link" onClick={() => editTime('start')}>{fmtTime(region.start)}</button> –{' '}
              <button className="link" onClick={() => editTime('end')}>{fmtTime(region.end)}</button>{' '}
              <span className="muted">({(region.end - region.start).toFixed(1)} s)</span>
            </span>
            <span className="seg" role="group" aria-label="Ajustar el inicio">
              <button onClick={() => nudge('start', -NUDGE)} aria-label="Inicio 0,1 segundos antes">‹</button>
              <span className="seglabel">inicio</span>
              <button onClick={() => nudge('start', NUDGE)} aria-label="Inicio 0,1 segundos después">›</button>
            </span>
            <span className="seg" role="group" aria-label="Ajustar el fin">
              <button onClick={() => nudge('end', -NUDGE)} aria-label="Fin 0,1 segundos antes">‹</button>
              <span className="seglabel">fin</span>
              <button onClick={() => nudge('end', NUDGE)} aria-label="Fin 0,1 segundos después">›</button>
            </span>
          </div>
          <div className="row">
            <button onClick={() => shiftRegion(-1)} disabled={region.start < 0.01} aria-label="Pasar al tramo anterior">◂ Tramo anterior</button>
            <button onClick={() => shiftRegion(1)} disabled={region.end > duration - 0.01} aria-label="Pasar al tramo siguiente">Tramo siguiente ▸</button>
            <button onClick={() => scaleRegion(0.5)} disabled={region.end - region.start <= 0.6} aria-label="Acortar la selección a la mitad">½</button>
            <button onClick={() => scaleRegion(2)} disabled={region.end > duration - 0.01} aria-label="Duplicar el largo de la selección">×2</button>
          </div>
          </>
        ) : (
          <p className="muted small">Arrastrá sobre la onda para seleccionar un pasaje, o usá "Inicio aquí" y "Fin aquí" mientras suena. Tocá para ir a un punto; pellizcá para acercar.</p>
        )}
        {grid && (
          <label className="small muted">
            <input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} /> Ajustar la selección a los tiempos de la grilla
          </label>
        )}
      </div>

      </div>

      <div className="tp-panels">
      <Panel title="Entrenador de loops" open={trainer.on}>
        <label>
          <input type="checkbox" checked={trainer.on} onChange={(e) => setTrainer({ ...trainer, on: e.target.checked })} /> Subir la velocidad solo
        </label>
        <div className="formgrid">
          <label>
            Meta (%)
            <input type="number" min={25} max={200} step={5} value={Math.round(trainer.target * 100)} onChange={(e) => setTrainer({ ...trainer, target: Math.min(2, Math.max(0.25, Number(e.target.value) / 100 || 1)) })} />
          </label>
          <label>
            Sube (puntos)
            <input type="number" min={1} max={50} value={Math.round(trainer.step * 100)} onChange={(e) => setTrainer({ ...trainer, step: Math.min(0.5, Math.max(0.01, Number(e.target.value) / 100 || 0.05)) })} />
          </label>
          <label>
            Cada (repeticiones)
            <input type="number" min={1} max={50} value={trainer.every} onChange={(e) => setTrainer({ ...trainer, every: Math.min(50, Math.max(1, Math.round(Number(e.target.value)) || 4)) })} />
          </label>
          <label>
            Pausa entre repeticiones (s)
            <input type="number" min={0} max={10} step={0.5} value={trainer.gap} onChange={(e) => setTrainer({ ...trainer, gap: Math.min(10, Math.max(0, Number(e.target.value) || 0)) })} />
          </label>
        </div>
        <p className="muted small" role="status">
          {!trainer.on
            ? 'Marcá un pasaje, poné una velocidad de partida y activá el entrenador: sube solo cada tantas repeticiones hasta la meta.'
            : !loopOn || !region
              ? 'Necesita un pasaje con el loop activado.'
              : `Repetición ${loopCount} · ${Math.round(rate * 100)} %${rate < trainer.target - 1e-9 ? ` → meta ${Math.round(trainer.target * 100)} % (faltan unas ${repsToTarget(rate, trainer)} repeticiones)` : ' (meta alcanzada)'}`}
        </p>
      </Panel>

      <Panel title="Afinación y filtros">
        {!engine.canTune && <p className="muted small">Esto necesita el motor preciso. Ahora estás con el reproductor simple.</p>}
        <fieldset disabled={!engine.canTune}>
          <div className="row">
            <b>Afinación</b>
            <button onClick={() => setSemis((s) => Math.max(-12, s - 1))} aria-label="Un semitono más grave">♭</button>
            <span>{semis > 0 ? '+' : ''}{semis} semitonos</span>
            <button onClick={() => setSemis((s) => Math.min(12, s + 1))} aria-label="Un semitono más agudo">♯</button>
            <button onClick={() => { setSemis(0); setCents(0); }} disabled={semis === 0 && cents === 0}>Original</button>
          </div>
          <div className="row">
            <button onClick={estimate} disabled={!engine.analysis || tuneEst === 'working'}>{tuneEst === 'working' ? 'Midiendo…' : 'Estimar la afinación del disco'}</button>
            {tuneEst === 'none' && <span className="muted small">No hay notas claras y parejas para medirla (música percusiva, ruido o varios instrumentos desafinados entre sí).</span>}
            {tuneEst && typeof tuneEst === 'object' && (
              <>
                <span className="small" role="status">
                  Parece estar {tuneEst.cents > 0 ? 'alto' : tuneEst.cents < 0 ? 'bajo' : 'afinado'}: {tuneEst.cents > 0 ? '+' : ''}{tuneEst.cents}¢ (La ≈ {(440 * Math.pow(2, tuneEst.cents / 1200)).toFixed(1)} Hz; ±{tuneEst.spread}¢ con {tuneEst.frames} muestras).
                </span>
                {Math.abs(tuneEst.cents) >= 5 && (
                  <button className="primary" onClick={() => { setSemis(0); setCents(Math.max(-100, Math.min(100, -tuneEst.cents))); }}>
                    Corregir ({-tuneEst.cents > 0 ? '+' : ''}{-tuneEst.cents}¢)
                  </button>
                )}
              </>
            )}
          </div>
          <label className="block">
            <span className="muted small">Ajuste fino: {cents > 0 ? '+' : ''}{cents} centésimas (para discos que no están a 440 Hz)</span>
            <input type="range" min={-100} max={100} step={5} value={cents} onChange={(e) => setCents(Number(e.target.value))} style={{ width: '100%' }} aria-label="Ajuste fino en centésimas" />
          </label>
          <hr />
          <div className="row">
            <b>Filtros</b>
            <button onClick={() => setFilters(TRUMPET_FILTERS)}>Aislar trompeta</button>
            <button onClick={() => setFilters(NO_FILTERS)} disabled={!hpOn && !lpOn && filters.center === 'keep'}>Sin filtros</button>
          </div>
          <label className="block">
            <span className="muted small">Cortar graves: {hpOn ? `por debajo de ${filters.hp} Hz` : 'sin corte'}</span>
            <input type="range" min={0} max={800} step={10} value={filters.hp} onChange={(e) => setFilters({ ...filters, hp: Number(e.target.value) })} style={{ width: '100%' }} aria-label="Cortar graves" />
          </label>
          <label className="block">
            <span className="muted small">Cortar agudos: {lpOn ? `por encima de ${filters.lp} Hz` : 'sin corte'}</span>
            <input type="range" min={1000} max={12000} step={250} value={filters.lp || 12000} onChange={(e) => setFilters({ ...filters, lp: Number(e.target.value) >= 12000 ? 0 : Number(e.target.value) })} style={{ width: '100%' }} aria-label="Cortar agudos" />
          </label>
          <div className="seg" role="group" aria-label="Centro del estéreo">
            <button className={filters.center === 'keep' ? 'on' : ''} onClick={() => setFilters({ ...filters, center: 'keep' })}>Estéreo</button>
            <button className={filters.center === 'remove' ? 'on' : ''} onClick={() => setFilters({ ...filters, center: 'remove' })}>Quitar el centro</button>
            <button className={filters.center === 'only' ? 'on' : ''} onClick={() => setFilters({ ...filters, center: 'only' })}>Sólo el centro</button>
          </div>
          <p className="muted small">"Quitar el centro" atenúa lo que suena igual en los dos lados (bajo, bombo, a veces la voz o el solista). Sirve sólo en grabaciones estéreo.</p>
        </fieldset>
      </Panel>

      <Panel title="Compases y marcadores" open={!!grid || markers.length > 0}>
        <div className="row">
          <label>
            Tempo{' '}
            <input type="number" min={MIN_BPM} max={MAX_BPM} step={0.5} value={grid?.bpm ?? ''} placeholder="bpm" style={{ width: '5.5em' }} onChange={(e) => {
              const v = Number(e.target.value);
              if (v >= MIN_BPM && v <= MAX_BPM) setGrid({ bpm: v, offset: grid?.offset ?? 0, beats: grid?.beats ?? 4 });
            }} aria-label="Tempo en negras por minuto" />
          </label>
          <button onClick={tap}>Tocar el tempo</button>
          <button onClick={setBeatOne}>El "1" está aquí</button>
          <label>
            Tiempos{' '}
            <select value={grid?.beats ?? 4} onChange={(e) => setGrid({ bpm: grid?.bpm ?? 120, offset: grid?.offset ?? 0, beats: Number(e.target.value) })}>
              {[3, 4, 5, 6, 7].map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          {grid && <button onClick={() => setGrid(null)}>Quitar grilla</button>}
        </div>
        <p className="muted small">
          Tocá el botón al compás de la música (3 o más veces) para medir el tempo; con la música sonando, "El 1 está aquí" fija dónde empieza un compás. Después podés repetir compases enteros.
        </p>
        {grid && (
          <div className="row">
            <label>
              <input type="checkbox" checked={clickOn} disabled={!engine.canTune} onChange={(e) => setClickOn(e.target.checked)} /> Click de metrónomo sobre la grilla
            </label>
            <input type="range" min={0.05} max={1} step={0.05} value={clickGain} disabled={!engine.canTune || !clickOn} onChange={(e) => setClickGain(Number(e.target.value))} aria-label="Volumen del click" style={{ flex: '1 1 100px' }} />
            {!engine.canTune && <span className="muted small">Necesita el motor preciso.</span>}
          </div>
        )}
        {grid && clickOn && <p className="muted small">Si el click no cae con la música, corregí el tempo o el "1" hasta que coincidan: es la mejor forma de comprobar la grilla de oído.</p>}
        {grid && (
          <div className="row">
            <span className="muted small">Repetir desde el compás del cursor:</span>
            {[1, 2, 4, 8].map((n) => (
              <button key={n} onClick={() => barLoop(n)}>{n} {n > 1 ? 'compases' : 'compás'}</button>
            ))}
            <button
              disabled={!region}
              onClick={() => {
                const r = region && snapRegion(grid, region, duration);
                if (r) setRegion(r);
              }}
            >
              Ajustar la selección a compases
            </button>
          </div>
        )}
        {markers.length > 0 && (
          <ul className="tracklist">
            {markers.map((m) => (
              <li key={m.id}>
                <button className="link" onClick={() => seek(m.t)}>
                  <b>{m.name}</b>
                  <small>{fmtTime(m.t)}</small>
                </button>
                <button onClick={() => { const n = window.prompt('Nombre del marcador', m.name); if (n && n.trim()) setMarkers(markers.map((x) => (x.id === m.id ? { ...x, name: n.trim().slice(0, 30) } : x))); }} aria-label={`Renombrar ${m.name}`}>✎</button>
                <button onClick={() => setMarkers(markers.filter((x) => x.id !== m.id))} aria-label={`Borrar ${m.name}`}>✕</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Separar instrumentos" open={!!pistas.sep}>
        <Separar pistaId={pistaId} original={original} nombre={meta.name} tramo={region} usando={usando} aplicar={aplicarMezcla} {...pistas} />
      </Panel>

      <Panel title="Acordes del audio" open={!!acordes}>
        <Acordes
          mono={engine.analysis?.mono ?? null}
          sampleRate={engine.analysis?.sampleRate ?? 11025}
          sep={pistas.sep}
          grid={grid}
          region={region}
          duration={duration}
          nombre={meta.name}
          tunes={lib.tunes}
          setTunes={(tunes) => setLib({ tunes })}
          onIr={seek}
          lectura={written ? 'Bb' : 'C'}
          guardado={acordes}
          onGuardar={setAcordes}
        />
      </Panel>

      <Panel title="Aislar solista (si dudás de las notas)">
        <p className="muted small">
          Elegí qué instrumento solea: «Detectar notas» busca sólo en su registro. Es una ayuda por rango y por cómo se sostiene el sonido, no separa los
          instrumentos: con una base muy fuerte puede seguir confundiéndose.
        </p>
        <p className="muted small">Si tocás pedales o contrapedales, elegí «Trompeta con pedales y contrapedales»: busca más abajo de lo normal (más grave que Mi3).</p>
        <label>
          Instrumento solista
          <select value={solista.inst} onChange={(e) => setSolista({ inst: e.target.value as SolistaId })}>
            {SOLISTA_IDS.map((id) => (
              <option key={id} value={id}>{SOLISTAS[id].label}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={solista.decae} onChange={(e) => setSolista({ decae: e.target.checked })} />
          {' '}Ignorar las notas que decaen (piano, bajo): las que caen más de {DECAE_DB} dB después del golpe
        </label>
        <p className="muted small">Si una trompeta o un saxo termina cada nota con un diminuendo largo, apagalo: podría descartar notas verdaderas.</p>
        {pistas.sep && (
          <label className="check">
            <input type="checkbox" checked={soloSinBase} onChange={(e) => setSoloSinBase(e.target.checked)} />
            {' '}Buscar al solista sin bajo ni batería (usa las pistas «Otros» y «Voz» ya separadas; cambia lo que suena)
          </label>
        )}
        <div className="row">
          <button className="primary" onClick={() => void detectIA()} disabled={!engine.analysis || detecting}>
            {detecting ? 'Analizando…' : region ? 'Aislar solista con el modelo (selección)' : 'Aislar solista con el modelo (lo que se ve)'}
          </button>
          {detecting && cancelarIA.current && <button onClick={() => cancelarIA.current?.abort()}>Cancelar</button>}
        </div>
        <p className="muted small">
          Usa un modelo de IA (Basic Pitch, de Spotify) que corre en este aparato: oye todas las notas y se queda con la línea del solista, sin los
          acordes. La primera vez baja ~3 MB; después queda guardado. Tarda más que «Detectar notas». El resultado aparece en «Notas».
        </p>
      </Panel>

      <Panel title="Notas: detectar, comparar y pasar a frase" open={!!notes}>
        <div className="row">
          <button className="primary" onClick={detect} disabled={!engine.analysis || detecting}>
            {detecting ? 'Detectando…' : region ? 'Detectar notas de la selección' : 'Detectar notas de lo que se ve'}
          </button>
          {shown && shown.length > 0 && (
            <>
              <button onClick={listen}>{listening ? '■ Detener' : '▶ Escuchar lo detectado'}</button>
              <button onClick={toPhrase}>Pasar a Vocabulario</button>
              <button onClick={exportarMidi}>Exportar MIDI</button>
              <button onClick={() => setToTune((v) => ({ ...v, open: !v.open }))} aria-expanded={toTune.open}>Pasar a la melodía de un tema</button>
              <button onClick={() => setCmp((v) => ({ ...v, open: !v.open }))} aria-expanded={cmp.open}>Comparar con mi transcripción</button>
            </>
          )}
          {notes && <button onClick={() => { setNotes(null); tone.stopLine(); setListening(false); }}>Borrar</button>}
        </div>
        {notes && notes.length > 0 && <RevisarNotas notes={notes} nm={nm} onChange={setNotes} />}
        {shown && shown.length > 1 && <IdeasSolo notes={shown} grid={grid} nm={nm} onIr={seek} />}
        {shown && shown.length > 0 && <NotasSobreAcordes notes={shown} grid={grid} acordes={acordes} nm={nm} onIr={seek} />}
        {toTune.open && shown && shown.length > 0 && (
          <fieldset className="totune">
            <legend>Pasar a la melodía de un tema</legend>
            {userTunes.length === 0 ? (
              <p className="muted small">Todavía no cargaste ningún tema: cargá su cifrado en Temas → Mis temas y después pasá la frase acá.</p>
            ) : (
              <>
                <div className="formgrid">
                  <label>
                    Tema
                    <select aria-label="Tema destino" value={targetTune?.id ?? ''} onChange={(e) => setToTune((v) => ({ ...v, id: e.target.value }))}>
                      {userTunes.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Desde el compás
                    <input type="number" min={1} max={targetChart?.bars ?? 1} value={toTune.bar} onChange={(e) => setToTune((v) => ({ ...v, bar: Math.max(1, Math.min(targetChart?.bars ?? 1, Math.round(Number(e.target.value)) || 1)) }))} aria-label="Desde el compás" />
                  </label>
                  <label>
                    En el tiempo
                    <select aria-label="En el tiempo" value={toTune.beat} onChange={(e) => setToTune((v) => ({ ...v, beat: Number(e.target.value) }))}>
                      {Array.from({ length: beats }, (_, i) => (
                        <option key={i} value={i + 1}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="muted small">
                  La frase se pone desde ahí y reemplaza lo que hubiera en ese tramo; el resto de la melodía queda. Podés ir armando el tema de a pedazos, frase por frase.
                </p>
                <div className="row">
                  <button className="primary" onClick={toMelody} disabled={!targetChart}>Poner en la melodía</button>
                  <button onClick={() => setToTune((v) => ({ ...v, open: false }))}>Cancelar</button>
                </div>
              </>
            )}
          </fieldset>
        )}
        {cmp.open && shown && shown.length > 0 && (
          <fieldset className="totune compare">
            <legend>Comparar con mi transcripción</legend>
            <p className="muted small">
              Escribí lo que vos transcribiste de este mismo pasaje: la app lo compara con lo que detectó, te muestra dónde difieren y explica por qué, con teoría y con la lógica de la trompeta. No es un juez: te dice quién probablemente tiene razón y te deja escuchar las dos versiones.
            </p>
            <div className="seg" role="group" aria-label="Lectura de mi transcripción">
              <button className={cmp.reading === 'Bb' ? 'on' : ''} onClick={() => setCmp((v) => ({ ...v, reading: 'Bb' }))}>Escribí para trompeta (Si♭)</button>
              <button className={cmp.reading === 'C' ? 'on' : ''} onClick={() => setCmp((v) => ({ ...v, reading: 'C' }))}>Escribí en concierto</button>
            </div>
            <NotePad line={cmp.line} onLine={(l) => setCmp((v) => ({ ...v, line: l }))} placeholder="E4 G4 B4 D5:2 | C5 A4:2" rows={3} />
            <div className="formgrid">
              <label>
                Tema para el contexto armónico (opcional)
                <select aria-label="Tema para el contexto" value={cmp.tuneId} onChange={(e) => setCmp((v) => ({ ...v, tuneId: e.target.value }))}>
                  <option value="">Sin tema (sólo intervalos e instrumento)</option>
                  {userTunes.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
              {cmpChart && (
                <>
                  <label>
                    El pasaje empieza en el compás
                    <input type="number" min={1} max={cmpChart.bars} value={cmp.bar} aria-label="Compás de comienzo" onChange={(e) => setCmp((v) => ({ ...v, bar: Math.max(1, Math.min(cmpChart.bars, Math.round(Number(e.target.value)) || 1)) }))} />
                  </label>
                  <label>
                    En el tiempo
                    <select aria-label="Tiempo de comienzo" value={cmp.beat} onChange={(e) => setCmp((v) => ({ ...v, beat: Number(e.target.value) }))}>
                      {Array.from({ length: beatsPerBar(cmpChart) }, (_, i) => (
                        <option key={i} value={i + 1}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
            <div className="row">
              <button className="primary" onClick={runCompare}>Comparar</button>
              <button onClick={() => setCmp((v) => ({ ...v, open: false }))}>Cerrar</button>
            </div>
            {cmp.error && <p role="alert" style={{ color: 'var(--bad)' }}>{cmp.error}</p>}
            {cmp.result && (
              <div className="cmpresult" aria-live="polite">
                <h4>Resultado</h4>
                <p>
                  Tu versión tiene <b>{cmp.result.c.nUser}</b> notas y la detección <b>{cmp.result.c.nDet}</b>. Coinciden <b>{cmp.result.c.coinciden}</b>
                  {cmp.result.c.diffs.length > 0 ? ` y hay ${cmp.result.c.diffs.length} diferencia${cmp.result.c.diffs.length === 1 ? '' : 's'}.` : ': no encontré diferencias.'}
                </p>
                {cmp.result.c.global && <p className="notice" role="status">{cmp.result.c.global.texto}</p>}
                {cmp.result.c.consejos.length > 0 && (
                  <ul className="consejos" aria-label="Consejos">
                    {cmp.result.c.consejos.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                )}
                <div className="row">
                  <button onClick={() => playNotes(cmp.result!.user, cmp.result!.bpm)}>▶ Escuchar mi versión</button>
                  <button onClick={() => playNotes(cmp.result!.det, cmp.result!.bpm)}>▶ Escuchar la detectada</button>
                  {listening && <button onClick={stopCmp}>■ Detener</button>}
                </div>
                <ol className="diffs">
                  {cmp.result.c.diffs.map((d, i) => (
                    <li key={i}>
                      <b>{KIND[d.kind]}</b> · <span className="muted">{where(d)}</span>
                      <p>{d.porQue}</p>
                      <p className="small"><b>Quién probablemente tiene razón:</b> {d.quien}.</p>
                      <div className="seg" role="group" aria-label={`Con cuál me quedo en la diferencia ${d.id + 1}`}>
                        <button className={cmp.pick[d.id] !== 'detectada' ? 'on' : ''} aria-pressed={cmp.pick[d.id] !== 'detectada'} onClick={() => setCmp((v) => ({ ...v, pick: { ...v.pick, [d.id]: 'mia' } }))}>Me quedo con la mía</button>
                        <button className={cmp.pick[d.id] === 'detectada' ? 'on' : ''} aria-pressed={cmp.pick[d.id] === 'detectada'} onClick={() => setCmp((v) => ({ ...v, pick: { ...v.pick, [d.id]: 'detectada' } }))}>Uso la detectada</button>
                      </div>
                      <div className="row">
                        {d.user && <button onClick={() => playNotes([{ ...d.user!, start: 0 }], cmp.result!.bpm)}>▶ Mi nota</button>}
                        {d.det && <button onClick={() => playNotes([{ ...d.det!, start: 0 }], cmp.result!.bpm)}>▶ La detectada</button>}
                        {d.user && d.det && (
                          <button onClick={() => playNotes([{ ...d.user!, start: 0, dur: 2 }, { ...d.det!, start: 2, dur: 2 }], cmp.result!.bpm)}>▶ Las dos, una tras otra</button>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
                {cmp.result.c.diffs.length > 0 && (
                  <div className="row">
                    <button onClick={aceptarSugerencias}>Aceptar lo que sugiere la app</button>
                    <button className="primary" onClick={aplicar}>Aplicar mis elecciones a mi transcripción</button>
                  </div>
                )}
              </div>
            )}
          </fieldset>
        )}
        <p className="muted small">
          Es una <b>estimación</b> automática de la melodía: con una banda detrás puede inventar notas (por los armónicos del bajo) o perder otras. Sirve para tener un punto de partida y compararlo de oído con "Escuchar lo detectado"; corregí lo que no coincida. Si el bajo molesta, usá "Aislar trompeta" en Afinación y filtros antes de detectar.
        </p>
        {!engine.analysis && <p className="muted small">Necesita el motor preciso.</p>}
        {notes && (
          <label className="block">
            <span className="muted small">Sensibilidad: se muestran {shown?.length ?? 0} de {notes.length} notas (las más débiles se ocultan)</span>
            <input type="range" min={0} max={0.9} step={0.05} value={sens} onChange={(e) => setSens(Number(e.target.value))} style={{ width: '100%' }} aria-label="Sensibilidad" />
          </label>
        )}
        {shown && shown.length > 0 && (
          <ol className="notelist">
            {shown.slice(0, 120).map((n, i) => (
              <li key={i}>
                <button className="link" onClick={() => seek(n.start)}>
                  <b>{nm(n.midi)}</b> <small>{fmtTime(n.start)} · {Math.round((n.end - n.start) * 1000)} ms{Math.abs(n.cents) >= 15 ? ` · ${n.cents > 0 ? '+' : ''}${n.cents}¢` : ''}</small>
                </button>
              </li>
            ))}
          </ol>
        )}
        <hr />
        <div className="row">
          <b>Nota de referencia</b>
          <select value={refPc} onChange={(e) => setRefPc(Number(e.target.value))} aria-label="Nota">
            {NOTE_PCS.map(([n, pc]) => (
              <option key={pc} value={pc}>{n}</option>
            ))}
          </select>
          <select value={refOct} onChange={(e) => setRefOct(Number(e.target.value))} aria-label="Octava">
            {[2, 3, 4, 5, 6].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <button onClick={() => { engine.pause(); void tone.playNote(refMidi, 1.5); }}>▶ Tocar</button>
        </div>
        <p className="muted small">Toca la nota con trompeta para compararla con el audio. Los nombres son los {written ? 'que lee la trompeta en Si♭ (escritos)' : 'de concierto'}.</p>
      </Panel>

      <Panel title={`Pasajes guardados (${saved.length})`} open={saved.length > 0}>
        <div className="row">
          <input type="text" value={loopName} maxLength={60} placeholder="Nombre (ej.: Solo, compases 5–8)" onChange={(e) => setLoopName(e.target.value)} style={{ flex: 1, minWidth: 160 }} aria-label="Nombre del pasaje" />
          <button className="primary" onClick={saveLoop} disabled={!region || !!current}>Guardar selección</button>
        </div>
        {saved.length > 0 && (
          <ul className="tracklist">
            {saved.map((l) => (
              <li key={l.id} className={sameAs(l, region) ? 'on' : ''}>
                <button className="link" onClick={() => activate(l)}>
                  <b>{l.name}</b>
                  <small>{fmtTime(l.start)} – {fmtTime(l.end)}{l.rate && l.rate !== 1 ? ` · ${Math.round(l.rate * 100)} %` : ''}</small>
                </button>
                <button onClick={() => renameLoop(l)} aria-label={`Renombrar ${l.name}`}>✎</button>
                <button onClick={() => window.confirm(`¿Borrar el pasaje "${l.name}"?`) && setSaved(saved.filter((x) => x.id !== l.id))} aria-label={`Borrar ${l.name}`}>✕</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Apuntes" open={!!text}>
        <textarea value={text} rows={4} maxLength={5000} onChange={(e) => setText(e.target.value)} placeholder="Qué estás sacando, en qué compás estás, dudas…" style={{ width: '100%' }} aria-label="Apuntes" />
      </Panel>

      <p className="muted small enginep">
        <span className="enginetxt">{engine.kind === 'buffer' ? 'Motor preciso: loops sin cortes, afinación y filtros.' : 'Reproductor simple del navegador: el loop se corta un instante; sin afinación ni filtros.'}</span>{' '}
        <label>
          <input type="checkbox" checked={simple} onChange={(e) => onSimple(e.target.checked)} /> Usar el reproductor simple
        </label>
        {engine.kind === 'buffer' && (
          <>
            {' '}
            <label>
              <input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> Estiramiento liviano <span className="lightnote">(si el audio lento se entrecorta en este aparato; suena menos limpio)</span>
            </label>
          </>
        )}
      </p>
      <p className="muted small keyhelp">Teclado: espacio = reproducir · [ ] = inicio y fin · L = loop · M = marcador · ← → = saltar 5 s (Mayús: 1 s) · ↑ ↓ = velocidad · + − = zoom.</p>
      </div>
      </div>
    </section>
  );
}
