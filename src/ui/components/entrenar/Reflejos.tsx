import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acierta, anotarReflejo, type Clase, CLASES, flojosReflejo, type Marcas, notaPedida, PREGUNTAS_POR_TANDA, type PreguntaReflejo, preguntaReflejo, puntos, reflejosDeTema, SIN_PENSAR_MS } from '../../../content/reflejos';
import { dayNum } from '../../../state/progress';
import { usePersistent } from '../../../state/storage';
import { type Chart, parseChart } from '../../../theory/chart';
import { parseChord, prettyDegree } from '../../../theory/chords';
import { noteName, simplify, transposeNote } from '../../../theory/notes';
import { useReading } from '../../hooks';
import type { TemaEntrenar } from '../../pages/Entrenar';
import { ChordText } from '../ChordInfo';
import { ErrorMic, type EjercicioProps, useNombres } from './comun';

type Fase = 'quieto' | 'espera' | 'pregunta' | 'respuesta' | 'fin';
const NOMBRE_GRADO: Record<string, string> = { 1: 'fundamental' };
const grado = (g: string) => (NOMBRE_GRADO[g] ? `la ${NOMBRE_GRADO[g]}` : `la ${prettyDegree(g)}`);

/** Aparece un acorde, se toca la nota pedida. Mide si se sabe y cuánto se tarda. */
export function Reflejos({ trompeta, prueba, onFin, temas = [], tema = '' }: EjercicioProps & { temas?: TemaEntrenar[]; tema?: string }) {
  const { iv } = useReading();
  const n = useNombres();
  const [marcas, setMarcas] = usePersistent<Marcas>('reflejos', {});
  const [que, setQue] = useState<string>(tema && temas.some((t) => t.id === tema) ? tema : 'guia');
  const [fase, setFase] = useState<Fase>('quieto');
  const [p, setP] = useState<PreguntaReflejo | null>(null);
  const [resp, setResp] = useState<{ bien: boolean; tocada: number; ms: number } | null>(null);
  const [hechas, setHechas] = useState<{ pts: number; ms: number }[]>([]);
  const reloj = useRef<number | undefined>(undefined);
  const vivo = useRef({ marcas, hechas, lista: [] as PreguntaReflejo[] });
  vivo.current.marcas = marcas;

  const { escuchar } = trompeta;
  const cortar = useCallback(() => {
    window.clearTimeout(reloj.current);
    escuchar(null);
  }, [escuchar]);
  useEffect(() => cortar, [cortar]);

  const chartTema = useMemo((): Chart | null => {
    const t = temas.find((x) => x.id === que);
    return t ? parseChart(t.prog.chart) : null;
  }, [temas, que]);
  const total = () => vivo.current.lista.length || PREGUNTAS_POR_TANDA;

  const mostrar = (q: PreguntaReflejo) => {
    setP(q);
    setResp(null);
    setFase('pregunta');
    let desde: number | null = null;
    trompeta.escuchar((_a, nueva, t) => {
      desde ??= t;
      if (!nueva) return;
      // el tiempo corre desde el primer cuadro con el acorde en pantalla
      const ms = Math.max(0, nueva.t - desde);
      const bien = acierta(q, nueva.midi);
      setResp({ bien, tocada: nueva.midi, ms });
      setFase('respuesta');
      setMarcas((m) => anotarReflejo(m, q.id, bien, ms, dayNum()));
      vivo.current.hechas = [...vivo.current.hechas, { pts: puntos(bien, ms), ms }];
      setHechas(vivo.current.hechas);
      trompeta.escuchar(null);
      reloj.current = window.setTimeout(callarse, bien ? 700 : 2000, q);
    });
  };
  /** La próxima sale cuando se cortó la nota anterior: si no, se contestaría sola. */
  const callarse = (antes?: PreguntaReflejo) => {
    if (vivo.current.hechas.length >= total()) {
      cortar();
      setFase('fin');
      const l = vivo.current.hechas;
      onFin(Math.round(l.reduce((a, x) => a + x.pts, 0) / l.length));
      return;
    }
    setFase('espera');
    let mudo: number | null = null;
    trompeta.escuchar((a, _x, t) => {
      if (a.actual) mudo = null;
      else mudo ??= t;
      if (mudo !== null && t - mudo > 200) {
        const { lista, hechas: h } = vivo.current;
        mostrar(lista.length ? lista[h.length] : preguntaReflejo(prueba ? 'guia' : (que as Clase), vivo.current.marcas, Math.random, antes?.id));
      }
    });
  };
  const empezar = async () => {
    if (!(await trompeta.encender())) return;
    vivo.current.hechas = [];
    vivo.current.lista = !prueba && chartTema ? reflejosDeTema(chartTema) : [];
    setHechas([]);
    callarse();
  };

  const quieto = fase === 'quieto' || fase === 'fin';
  const flojos = useMemo(() => flojosReflejo(marcas), [marcas]);
  const media = hechas.length ? hechas.reduce((a, x) => a + x.ms, 0) / hechas.length : 0;
  return (
    <section className="card">
      <h2>Reflejos</h2>
      {quieto && (
        <>
          <p className="muted small">Aparece un acorde y una nota para tocar, en la octava que quieras. En un solo no hay tiempo de calcularla: cuenta como sabida si sale en menos de {SIN_PENSAR_MS / 1000} segundos.</p>
          {!prueba && (
            <label>
              Qué preguntar
              <select value={que} onChange={(e) => setQue(e.target.value)}>
                {CLASES.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                {temas.length > 0 && (
                  <optgroup label="Los acordes de un tema, en orden">
                    {temas.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </optgroup>
                )}
              </select>
            </label>
          )}
          {!prueba && <p className="small">{chartTema ? 'De cada acorde, la 3.ª o la 7.ª que queda más cerca de la anterior.' : CLASES.find((c) => c.id === que)?.texto}</p>}
          {fase === 'fin' && <p role="status"><b>{hechas.filter((x) => x.pts === 100).length} de {hechas.length}</b> al toque; en promedio, {(media / 1000).toFixed(1).replace('.', ',')} s.</p>}
          {!prueba && flojos.length > 0 && (
            <p className="small">Lo que más te cuesta: {flojos.map((f, i) => <span key={f.quality + f.grado}>{i > 0 && ', '}{grado(f.grado)} de los <ChordText chord={parseChord('C' + f.quality)} /></span>)}. Va a salir más seguido.</p>
          )}
          {!(prueba && fase === 'fin') && <button className="primary grande" onClick={() => void empezar()}>{fase === 'fin' ? 'Otra tanda' : 'Empezar'}</button>}
        </>
      )}
      {!quieto && (
        <>
          <p className="muted small">{Math.min(hechas.length + (fase === 'respuesta' ? 0 : 1), total())} de {total()}{p?.bar !== undefined && ` · compás ${p.bar + 1}`}</p>
          <div className="reflejo" role="status">
            {fase === 'espera' ? <p className="muted">…</p> : p && (
              <>
                <p className="acordote"><ChordText chord={p.chord} /></p>
                <p>Tocá <b>{grado(p.grado)}</b></p>
              </>
            )}
            {resp && p && (
              <p className={resp.bien ? 'ok' : 'error'}>
                {resp.bien ? (resp.ms <= SIN_PENSAR_MS ? 'Bien' : 'Bien, pero la pensaste') : `Era ${noteName(simplify(transposeNote(notaPedida(p), iv)), true)}; tocaste ${n.midi(resp.tocada)}`}
              </p>
            )}
          </div>
          <button onClick={() => { cortar(); setFase('quieto'); }}>Parar</button>
        </>
      )}
      <ErrorMic t={trompeta} />
    </section>
  );
}
