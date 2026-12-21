import { useMemo, useState } from 'react';
import { mapaArmonico } from '../../content/mapaArmonico';
import { preguntaAnalisis, type PreguntaAnalisis } from '../../content/preguntasAnalisis';
import type { DocLayout } from '../../content/chartDoc';
import { transposeChart } from '../../theory/chart';
import type { Chart } from '../../theory/chart';
import { parseNote, pc, simplify, transposeNote } from '../../theory/notes';
import { useReading } from '../hooks';
import { CerrarVentana } from './CerrarVentana';

/** «Preguntas sobre tu tema»: ¿a qué centro apunta este tramo?, ¿qué dominante resuelve a tal acorde?… con lo que reconoce el Mapa armónico. */
export function PreguntasAnalisis({ chart, layout, keyValue, minor, onLoop }: { chart: Chart; layout?: DocLayout | null; keyValue: string | null; minor: boolean; onLoop?: (desde: number, hasta: number) => void }) {
  const { iv } = useReading();
  const [open, setOpen] = useState(false);
  const [p, setP] = useState<PreguntaAnalisis | null>(null);
  const [indice, setIndice] = useState<number | null>(null);
  const [resp, setResp] = useState<number | null>(null);
  const [puntos, setPuntos] = useState({ ok: 0, total: 0 });
  const orden = layout && layout.order.length === chart.bars ? layout.order : undefined;
  const mapa = useMemo(() => {
    if (!open) return null;
    const escrito = transposeChart(chart, iv);
    const tonica = keyValue ? { pc: pc(simplify(transposeNote(parseNote(keyValue), iv))), menor: minor } : undefined;
    return mapaArmonico(escrito, { tonica, orden });
  }, [open, chart, iv, keyValue, minor, orden]);

  const preguntar = () => {
    if (!mapa) return;
    const r = preguntaAnalisis(mapa, Math.random, indice);
    setP(r ? r.q : null);
    setIndice(r ? r.indice : null);
    setResp(null);
  };
  const responder = (i: number) => {
    if (!p || resp !== null) return;
    setResp(i);
    setPuntos((s) => ({ ok: s.ok + (i === p.acierto ? 1 : 0), total: s.total + 1 }));
  };

  return (
    <details className="analisis-q" open={open} onToggle={(e) => e.target === e.currentTarget && setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Preguntas sobre tu tema</summary>
      {open && mapa && (
        <>
          {mapa.hallazgos.length === 0 ? (
            <p className="muted small">Este tema no tiene patrones que el análisis reconozca; no hay preguntas para armar.</p>
          ) : (
            <>
              <p className="muted small">Análisis sobre el cifrado (centros tonales, dominantes, ii–V–I). Contestá sin mirar la grilla; es una lectura heurística, no una verdad única.</p>
              {!p ? (
                <p><button className="primary" onClick={preguntar}>Preguntar</button></p>
              ) : (
                <div className="quiz-q">
                  <p aria-live="polite"><b>{p.texto}</b></p>
                  <div className="quiz-ops" role="group" aria-label="Respuestas de análisis">
                    {p.opciones.map((o, i) => {
                      const cls = resp === null ? '' : i === p.acierto ? 'ok' : i === resp ? 'mal' : '';
                      return <button key={o} className={cls} onClick={() => responder(i)} disabled={resp !== null}>{o}</button>;
                    })}
                  </div>
                  {resp !== null && (
                    <div role="status" className={resp === p.acierto ? 'quiz-ok' : 'quiz-mal'}>
                      <p><b>{resp === p.acierto ? '¡Eso!' : 'No.'}</b> {p.explicacion}</p>
                      <div className="row">
                        {onLoop && <button onClick={() => onLoop(p.desde, p.hasta)}>Tocar ese tramo</button>}
                        <button className="primary" onClick={preguntar}>Otra</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {puntos.total > 0 && <p className="muted small" role="status">Aciertos: {puntos.ok} de {puntos.total}</p>}
            </>
          )}
        </>
      )}
    <CerrarVentana titulo="Preguntas sobre tu tema" />
    </details>
  );
}
