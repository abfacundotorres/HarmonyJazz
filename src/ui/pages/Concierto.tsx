import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { silencio } from '../../audio/arreglo';
import { engine } from '../../audio/engine';
import { cerrarConcierto, duracionTema, listaDe, MAX_TEMAS_CONCIERTO, mover, PAUSAS, PREPARARSE, queToca, sortearTema, type TemaConcierto, VUELTAS_INICIAL, VUELTAS_TEMA } from '../../content/concierto';
import { type UserTune, validateTune } from '../../content/library';
import { sabido } from '../../content/meta';
import type { Progression } from '../../content/progressions';
import { tocado } from '../../content/repertorio';
import { abrirMicParaGrabar, type MicGrabadora } from '../../pitch/grabar';
import { blobToWav } from '../../pitch/wav';
import { dayNum } from '../../state/progress';
import { type Chart, keyInterval, parseChart, transposeChart } from '../../theory/chart';
import { GuardarParaComparar } from '../components/ComparaTomas';
import { FichasJam } from '../components/FichasJam';
import { NumberField } from '../components/NumberField';
import { useConcierto, useMeta, usePersistentLibrary, useReading, useRepertorio, useRoute, useSettings } from '../hooks';
import { useSonido } from '../sonido';
import { todosLosTemas } from '../todosLosTemas';
import { usePosition } from '../usePosition';
import { useWakeLock } from '../wakeLock';

const OWNER = 'concierto';
const MIX = { piano: true, bass: true, drums: true, melody: false, metronome: false };

interface Numero extends TemaConcierto {
  prog: Progression;
  chart: Chart;
  bpm: number;
  /** Tonalidad en que se toca (concierto). */
  key: string | null;
}
/** Un tema que ya sonó: si se cortó antes del final y su audio. */
interface Tocado {
  n: Numero;
  cortado: boolean;
  audio: Blob | null;
}
type Fase = { tipo: 'armar' } | { tipo: 'presentar' | 'tocar'; i: number } | { tipo: 'fin' };

const minutos = (seg: number) => (seg < 60 ? 'menos de un minuto' : `unos ${Math.round(seg / 60)} min`);

export function Concierto() {
  const { query } = useRoute();
  const [settings] = useSettings();
  const { keyLabel } = useReading();
  const [lib] = usePersistentLibrary();
  const [rep, setRep] = useRepertorio();
  const [guardada, setMeta] = useMeta();
  const [conf, setConf] = useConcierto();
  useSonido(settings);

  const temas = useMemo(() => {
    const propios = (lib.tunes ?? []).map((t) => validateTune(t)).filter((t): t is UserTune => typeof t !== 'string');
    return new Map(todosLosTemas(propios).map((p) => [p.id, p]));
  }, [lib]);
  const propios = useMemo(() => [...temas.values()].filter((p) => p.category === 'Mis temas'), [temas]);
  const sabidos = useMemo(() => [...temas.keys()].filter((id) => sabido(rep, id)), [temas, rep]);

  // lo que se pidió en la dirección (?temas=a,b), si no la última lista y, si no hay, todo lo aprendido
  const pedidos = query.get('temas');
  useEffect(() => {
    if (pedidos) setConf((c) => ({ ...c, temas: listaDe(pedidos.split(','), c.temas) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidos]);
  const lista = conf.temas.length ? conf.temas : listaDe(sabidos);
  const setLista = (f: (l: TemaConcierto[]) => TemaConcierto[]) => setConf((c) => ({ ...c, temas: f(lista) }));

  const programa = useMemo(() => lista.flatMap((t): Numero[] => {
    const prog = temas.get(t.id);
    if (!prog) return [];
    try {
      return [{ ...t, prog, chart: parseChart(prog.chart), bpm: t.bpm ?? prog.tempo, key: prog.key }];
    } catch {
      return [];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [JSON.stringify(lista), temas]);
  const conArreglo = conf.arreglo !== false;
  const dura = (n: Numero) => duracionTema(n.chart, n.bpm, n.vueltas, conArreglo ? { style: n.prog.style ?? 'swing', tono: n.key, menor: n.prog.mode === 'minor' } : undefined);
  const total = programa.reduce((s, n) => s + dura(n), 0) + Math.max(0, programa.length - 1) * conf.pausa;

  // ---------- el concierto ----------
  const [fase, setFase] = useState<Fase>({ tipo: 'armar' });
  const [enVivo, setEnVivo] = useState<Numero[]>([]);
  const [tocados, setTocados] = useState<Tocado[]>([]);
  /** Es un simulacro de jam: un tema sorteado, no la lista. */
  const [simulacro, setSimulacro] = useState(false);
  const ultimoSorteo = useRef<string | null>(null);
  const semilla = useRef(0);
  const [resta, setResta] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const mic = useRef<MicGrabadora | null>(null);
  /** Cambia con cada paso: lo que quedó agendado de un paso anterior se descarta. */
  const paso = useRef(0);
  const reloj = useRef<number | undefined>(undefined);
  const pos = usePosition();
  const andando = fase.tipo === 'presentar' || fase.tipo === 'tocar';
  useWakeLock(andando);

  const cortarTodo = useCallback(() => {
    paso.current++;
    window.clearTimeout(reloj.current);
    if (engine.playing && engine.options?.owner === OWNER) engine.stop();
  }, []);
  const soltarMic = () => {
    mic.current?.cerrar();
    mic.current = null;
  };
  useEffect(() => () => {
    cortarTodo();
    soltarMic();
  }, [cortarTodo]);

  /** Presenta el tema `i` y lo larga cuando termina la espera. La grabación de cada tema arranca acá, así entra la presentación. */
  const presentar = (set: Numero[], i: number, espera: number) => {
    const p = ++paso.current;
    mic.current?.empezar();
    setFase({ tipo: 'presentar', i });
    const hasta = performance.now() + espera * 1000;
    const tic = () => {
      if (p !== paso.current) return;
      const falta = Math.ceil((hasta - performance.now()) / 1000);
      setResta(Math.max(0, falta));
      if (falta <= 0) void largar(set, i);
      else reloj.current = window.setTimeout(tic, 200);
    };
    tic();
  };

  const largar = async (set: Numero[], i: number) => {
    window.clearTimeout(reloj.current);
    const p = ++paso.current;
    const n = set[i];
    setFase({ tipo: 'tocar', i });
    const fin = () => p === paso.current && void cerrarTema(set, i, false);
    try {
      const arranco = await engine.play({
        chart: n.chart, tempo: n.bpm, swing: settings.swing, style: n.prog.style ?? 'swing', countIn: true, mix: MIX, owner: OWNER, choruses: n.vueltas, onEnd: fin,
        intro: conArreglo, final: conArreglo, tono: n.key ? { key: n.key, menor: n.prog.mode === 'minor' } : undefined,
        silencio: conf.silencios ? silencio(semilla.current, n.chart.bars, 'mezcla', n.vueltas) : undefined,
      });
      if (p !== paso.current) return;
      if (!arranco) throw new Error('se cortó el audio');
      // el motor avisa el final con la pantalla a la vista; si estuvo tapada, este reloj evita que el concierto quede esperando
      reloj.current = window.setTimeout(() => {
        engine.stop();
        fin();
      }, (dura(n) + 3) * 1000);
    } catch (e) {
      if (p !== paso.current) return;
      setError(`No se pudo tocar ${n.prog.name}: ${(e as Error).message || 'error desconocido'}.`);
      void cerrarTema(set, i, true, true);
    }
  };

  /** Termina el tema `i`: guarda su audio y pasa al siguiente o al final. */
  const cerrarTema = async (set: Numero[], i: number, cortado: boolean, terminar = false) => {
    cortarTodo();
    const p = paso.current;
    const audio = (await mic.current?.terminar()) ?? null;
    if (p !== paso.current) return;
    setTocados((t) => [...t, { n: set[i], cortado, audio }]);
    if (terminar || i + 1 >= set.length) {
      soltarMic();
      setFase({ tipo: 'fin' });
    } else presentar(set, i + 1, conf.pausa);
  };

  const empezar = async (set: Numero[], espera: number, sorteado: boolean) => {
    setError(null);
    setAviso(null);
    setTocados([]);
    const p = ++paso.current;
    if (conf.grabar) {
      setAbriendo(true);
      try {
        const m = await abrirMicParaGrabar();
        if (p !== paso.current) return m.cerrar();
        mic.current = m;
      } catch {
        setError('No se pudo abrir el micrófono: se sigue sin grabar.');
      } finally {
        setAbriendo(false);
      }
    }
    if (p !== paso.current) return;
    setEnVivo(set);
    setSimulacro(sorteado);
    semilla.current = Math.floor(Math.random() * 1e6);
    presentar(set, 0, espera);
  };

  /** Simulacro de jam: te dicen un tema de los que sabés (o de la lista, si todavía no hay), a otro tempo y quizás en otro tono. */
  const sorteables = sabidos.length ? sabidos : programa.map((n) => n.id);
  const simular = () => {
    const s = sortearTema(sorteables.map((id) => ({ id, bpm: temas.get(id)!.tempo, key: temas.get(id)!.key })), ultimoSorteo.current, !!conf.otroTono);
    const prog = s && temas.get(s.id);
    if (!prog) return;
    ultimoSorteo.current = s.id;
    try {
      const base = parseChart(prog.chart);
      const chart = prog.key && s.key ? transposeChart(base, keyInterval(prog.key, s.key)) : base;
      void empezar([{ id: s.id, vueltas: VUELTAS_INICIAL, prog, chart, bpm: s.bpm, key: s.key }], PREPARARSE, true);
    } catch (e) {
      setError(`No se pudo leer ${prog.name}: ${(e as Error).message}`);
    }
  };

  const terminar = () => {
    if (fase.tipo === 'tocar') return void cerrarTema(enVivo, fase.i, true, true);
    // entre temas: el que se estaba presentando no se tocó
    cortarTodo();
    void mic.current?.terminar();
    soltarMic();
    setFase(tocados.length ? { tipo: 'fin' } : { tipo: 'armar' });
  };

  const guardar = (caidos: string[]) => {
    const hoy = dayNum();
    const ids = tocados.map((t) => t.n.id);
    setRep((r) => ids.reduce((x, id) => tocado(x, id, hoy), r));
    if (!simulacro) setConf((c) => ({ ...c, ultimo: { d: hoy, n: ids.length, c: caidos.length } }));
    const nombre = (l: string[]) => l.map((id) => temas.get(id)?.name ?? id).join(', ');
    let texto = caidos.length ? '' : '¡Salió entero! ';
    if (guardada.meta) {
      const r = cerrarConcierto(guardada.meta, ids, caidos, sabidos, [...temas.values()], hoy);
      setMeta({ meta: r.meta });
      if (r.vuelven.length) texto += `Mañana ${r.vuelven.length === 1 ? 'vuelve' : 'vuelven'} en frío: ${nombre(r.vuelven)}. `;
      if (r.fuera.length) texto += `Para repasar por tu cuenta (no están en tu meta): ${nombre(r.fuera)}. `;
    } else if (caidos.length) texto += `Para repasar: ${nombre(caidos)}. `;
    setAviso(`${texto}${simulacro ? 'Quedó anotado como tocado hoy.' : 'El concierto quedó anotado.'}`);
    setTocados([]);
    setFase({ tipo: 'armar' });
  };

  if (andando) {
    const n = enVivo[fase.i];
    const vuelta = fase.tipo === 'tocar' && pos?.owner === OWNER && engine.playing ? pos.chorus : -1;
    const sigue = enVivo[fase.i + 1];
    const parte = fase.tipo === 'tocar' && pos?.owner === OWNER ? pos.parte : undefined;
    const callada = fase.tipo === 'tocar' && !!conf.silencios && vuelta >= 0 && !!pos && pos.bar >= 0 && !!engine.options?.silencio?.(vuelta, pos.bar);
    return (
      <div className="page">
        <section className="card escenario" aria-label="Concierto en curso">
          <p className="muted">{simulacro ? 'Simulacro de jam: te piden' : `Tema ${fase.i + 1} de ${enVivo.length}`}{mic.current ? ' · ● grabando' : ''}</p>
          <h2>{n.prog.name}</h2>
          <p className="escenario-dato">{n.key ? `${keyLabel(n.key)}${n.prog.mode === 'minor' ? ' menor' : ''} · ` : ''}{n.bpm} bpm</p>
          {fase.tipo === 'presentar' ? (
            <>
              <p className="escenario-cuenta" role="timer" aria-label="Segundos para empezar">{resta}</p>
              <p>{simulacro ? 'Cantá la melodía por dentro y ubicá la primera nota.' : 'Respirá y presentá el tema.'}</p>
              {simulacro && n.key !== n.prog.key && <p>No es su tono habitual: sentí el tema por grados.</p>}
              <button className="primary" onClick={() => void largar(enVivo, fase.i)}>Empezar ya</button>
            </>
          ) : (
            <>
              <p className="escenario-parte" role="status">{parte === 'intro' ? 'Intro' : parte === 'final' ? 'Final' : callada ? 'Seguí vos' : queToca(vuelta, n.vueltas)}</p>
              <p>{vuelta < 0 ? 'Preparate' : parte === 'final' ? 'Quedate con la banda' : `Vuelta ${Math.min(vuelta + 1, n.vueltas)} de ${n.vueltas}`}</p>
              {sigue && <button onClick={() => void cerrarTema(enVivo, fase.i, true)}>Cortar y pasar al siguiente</button>}
            </>
          )}
          <p className="muted">{sigue ? `Después: ${sigue.prog.name}` : simulacro ? '' : 'Es el último.'}</p>
          <button onClick={terminar}>{simulacro ? 'Terminar el simulacro' : 'Terminar el concierto'}</button>
          {error && <p role="alert" className="error">{error}</p>}
        </section>
      </div>
    );
  }

  if (fase.tipo === 'fin') return <Final titulo={simulacro ? 'Terminó el simulacro' : 'Terminó el concierto'} tocados={tocados} error={error} onGuardar={guardar} />;

  const disponibles = [...temas.values()].filter((p) => !lista.some((t) => t.id === p.id));
  const cambiar = (id: string, x: Partial<TemaConcierto>) => setLista((l) => l.map((t) => (t.id === id ? { ...t, ...x } : t)));
  return (
    <div className="page">
      <section className="card concierto">
        <h2>Modo concierto</h2>
        <p className="muted">Tus temas de corrido, de memoria y sin grilla, con unos segundos entre uno y otro. Para ensayar una jam, para alguien que escuche o para grabarte.</p>
        {aviso && <p role="status" className="quiz-ok">{aviso}</p>}
        {error && <p role="alert" className="error">{error}</p>}
        {conf.ultimo && !aviso && (
          <p className="small">El último: {conf.ultimo.n} {conf.ultimo.n === 1 ? 'tema' : 'temas'}, {conf.ultimo.c === 0 ? 'sin caídas' : conf.ultimo.c === 1 ? 'se cayó uno' : `se cayeron ${conf.ultimo.c}`}.</p>
        )}
        {programa.length === 0 && <p>Todavía no hay temas en la lista. Los que marques de memoria en Temas aparecen solos; también podés agregar cualquiera acá abajo.</p>}
        <ol className="concierto-lista" aria-label="Lista de temas">
          {programa.map((n, i) => (
            <li key={n.id}>
              <span className="concierto-tema">
                <b>{n.prog.name}</b>
                <span className="row">
                  <button disabled={i === 0} onClick={() => setLista(() => mover(programa.map(aTema), i, -1))} aria-label={`Subir ${n.prog.name}`}>↑</button>
                  <button disabled={i === programa.length - 1} onClick={() => setLista(() => mover(programa.map(aTema), i, 1))} aria-label={`Bajar ${n.prog.name}`}>↓</button>
                  {programa.length > 1 && <button onClick={() => setLista((l) => l.filter((t) => t.id !== n.id))} aria-label={`Quitar ${n.prog.name}`}>Quitar</button>}
                </span>
              </span>
              <span className="row small">
                <span>Vueltas <NumberField label={`Vueltas de ${n.prog.name}`} value={n.vueltas} min={VUELTAS_TEMA.min} max={VUELTAS_TEMA.max} onCommit={(v) => cambiar(n.id, { vueltas: v })} /></span>
                <span>Tempo <NumberField label={`Tempo de ${n.prog.name}`} value={n.bpm} min={40} max={320} onCommit={(v) => cambiar(n.id, { bpm: v })} /></span>
              </span>
            </li>
          ))}
        </ol>
        {lista.length < MAX_TEMAS_CONCIERTO && (
          <p>
            <select value="" aria-label="Agregar un tema a la lista" onChange={(e) => e.target.value && setLista((l) => listaDe([...l.map((t) => t.id), e.target.value], l))}>
              <option value="">＋ Agregar un tema…</option>
              {disponibles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </p>
        )}
        <div className="meta-tiempo" role="group" aria-label="Segundos entre temas">
          <span className="muted small">Entre temas</span>
          {PAUSAS.map((s) => <button key={s} className={conf.pausa === s ? 'on' : ''} aria-pressed={conf.pausa === s} onClick={() => setConf((c) => ({ ...c, pausa: s }))}>{s} s</button>)}
        </div>
        <p><label><input type="checkbox" checked={conf.grabar} onChange={(e) => setConf((c) => ({ ...c, grabar: e.target.checked }))} /> Grabar con el micrófono</label></p>
        <p><label><input type="checkbox" checked={conArreglo} onChange={(e) => setConf((c) => ({ ...c, arreglo: e.target.checked }))} /> Con intro y final</label></p>
        <p><label><input type="checkbox" checked={!!conf.silencios} onChange={(e) => setConf((c) => ({ ...c, silencios: e.target.checked }))} /> La banda se calla por sorpresa en los solos</label></p>
        {programa.length > 0 && <p className="small">Dura {minutos(total)}. La primera vuelta y la última son la melodía; las del medio, solo.</p>}
        <button className="primary" disabled={!programa.length || abriendo} onClick={() => void empezar(programa, 5, false)}>{abriendo ? 'Abriendo el micrófono…' : 'Empezar el concierto'}</button>
      </section>
      <section className="card concierto">
        <h2>Simulacro de jam</h2>
        <p className="muted">Te piden un tema de los que sabés, a un tempo distinto del habitual. Tenés {PREPARARSE} segundos para prepararte y arranca.</p>
        {sabidos.length < 3 && <p className="small">{sabidos.length ? `Con ${sabidos.length === 1 ? 'un tema aprendido' : 'dos temas aprendidos'} la sorpresa es poca: rinde más desde tres o cuatro.` : 'Todavía no tenés temas de memoria: mientras tanto, sortea entre los de la lista de arriba.'}</p>}
        <p><label><input type="checkbox" checked={!!conf.otroTono} onChange={(e) => setConf((c) => ({ ...c, otroTono: e.target.checked }))} /> También en otra tonalidad (difícil)</label></p>
        <button className="primary" disabled={!sorteables.length || abriendo} onClick={simular}>Que me pidan un tema</button>
      </section>
      <FichasJam temas={propios} abierta={query.get('fichas') === '1'} />
    </div>
  );
}

const aTema = ({ id, vueltas, bpm, prog }: Numero): TemaConcierto => ({ id, vueltas, ...(bpm !== prog.tempo ? { bpm } : {}) });

/** Al terminar: qué se cayó, y escuchar o guardar cada tema. */
function Final({ titulo, tocados, error, onGuardar }: { titulo: string; tocados: Tocado[]; error: string | null; onGuardar: (caidos: string[]) => void }) {
  const [caidos, setCaidos] = useState(() => tocados.filter((t) => t.cortado).map((t) => t.n.id));
  const hayAudio = tocados.some((t) => t.audio);
  return (
    <div className="page">
      <section className="card concierto">
        <h2>{titulo}</h2>
        {error && <p role="alert" className="error">{error}</p>}
        <p>Marcá los que se te cayeron: te perdiste, paraste o no llegaste al final.</p>
        <ul className="concierto-lista">
          {tocados.map((t) => (
            <li key={t.n.id}>
              <label>
                <input type="checkbox" checked={caidos.includes(t.n.id)} onChange={() => setCaidos((c) => (c.includes(t.n.id) ? c.filter((x) => x !== t.n.id) : [...c, t.n.id]))} />{' '}
                <span className="sr">Se cayó </span><b>{t.n.prog.name}</b>
              </label>
              {t.audio && <Grabado id={t.n.id} name={t.n.prog.name} blob={t.audio} />}
            </li>
          ))}
        </ul>
        {hayAudio && <p className="muted small">Las grabaciones se pierden al salir de esta pantalla. «Guardar como toma de ahora» deja la de ese tema en Temas → «Antes y ahora».</p>}
        <button className="primary" onClick={() => onGuardar(caidos)}>Anotar y terminar</button>
      </section>
    </div>
  );
}

/** El audio de un tema: se convierte recién al pedirlo (el crudo no trae duración y convertir todos juntos ocupa mucha memoria). */
function Grabado({ id, name, blob }: { id: string; name: string; blob: Blob }) {
  const [url, setUrl] = useState('');
  const [estado, setEstado] = useState<'' | 'cargando' | 'error'>('');
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; };
  }, []);
  const abrir = async () => {
    setEstado('cargando');
    try {
      const wav = await blobToWav(blob);
      if (!vivo.current) return;
      setUrl(URL.createObjectURL(wav));
      setEstado('');
    } catch {
      if (vivo.current) setEstado('error');
    }
  };
  return (
    <div className="row">
      {url ? <audio src={url} controls aria-label={`Grabación de ${name}`} style={{ width: '100%' }} />
        : <button disabled={estado === 'cargando'} onClick={() => void abrir()}>{estado === 'cargando' ? 'Preparando…' : 'Escuchar'}</button>}
      {estado === 'error' && <p className="error small">No se pudo leer la grabación.</p>}
      <GuardarParaComparar id={id} blob={blob} />
    </div>
  );
}
