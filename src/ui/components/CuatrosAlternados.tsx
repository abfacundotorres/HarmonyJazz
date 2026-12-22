import { useMemo, useState } from 'react';
import type { MelNote } from '../../exercises/generators';
import type { ChorusTranscription } from '../../pitch/transcribe';
import type { Chart } from '../../theory/chart';
import { evaluarCuatros, generarCuatros, TURNO, turnoDeLaApp, type ResultadoCuatros } from '../../content/cuatros';
import { Plegable } from './Plegable';

/**
 * Cuatros con la app: ella toca cuatro compases y los cuatro siguientes son tuyos, sin parar. Mientras suena, avisa de quién es el turno.
 * Con auriculares: si no, el micrófono capta a la app y la toma se confunde.
 */
export function CuatrosAlternados({
  chart,
  compasActual,
  toma,
  sonando,
  onOir,
  enLoop,
}: {
  /** La forma completa en la tonalidad en que suena. */
  chart: Chart;
  /** Compás que suena (0-based de la forma entera), o −1. */
  compasActual: number;
  toma: { chart: Chart; choruses: ChorusTranscription[] } | null;
  sonando: boolean;
  onOir: (notas: MelNote[] | null) => void;
  /** Hay un tramo en loop: los turnos se cuentan desde el comienzo de la forma, así que sólo valen con la forma entera. */
  enLoop?: boolean;
}) {
  const [semilla, setSemilla] = useState(0);
  const [largo, setLargo] = useState(TURNO);
  const frases = useMemo(() => generarCuatros(chart, semilla, largo), [chart, semilla, largo]);
  const [res, setRes] = useState<ResultadoCuatros | null>(null);
  if (chart.bars < TURNO * 2 || !frases.length) return null;

  const evaluar = () => {
    if (!toma) return;
    let mejor: ResultadoCuatros | null = null;
    for (const c of toma.choruses) {
      if (c.notes.filter((n) => n.pitch).length < 6) continue;
      const r = evaluarCuatros(toma.chart, c.notes, largo);
      if (!mejor || (r.logrado && !mejor.logrado) || (r.logrado === mejor.logrado && r.respondidos > mejor.respondidos)) mejor = r;
    }
    setRes(mejor ?? { ...evaluarCuatros(toma.chart, []), detalle: 'No detecté notas suficientes en la toma: revisá que el micrófono te escuche (con auriculares).' });
  };
  const turno = compasActual < 0 ? null : turnoDeLaApp(compasActual, largo) ? 'app' : 'vos';

  return (
    <Plegable titulo="Cuatros con la app">
      <p className="muted small">
        La app toca {largo} compases y los siguientes {largo} son tuyos: contestá lo que acabás de oír, sin pisarla. Usá auriculares. Para evaluar, grabá con «Grabar solo» (en Escucha).
      </p>
      {chart.bars >= 16 && (
        <div className="row" role="group" aria-label="Largo de cada turno">
          <span className="muted small">Turnos de</span>
          {[4, 8].map((n) => (
            <button key={n} className={largo === n ? 'on' : ''} aria-pressed={largo === n} onClick={() => { setLargo(n); setRes(null); if (sonando) onOir(null); }}>{n} compases</button>
          ))}
        </div>
      )}
      <div className="row">
        <button className={sonando ? 'on' : ''} aria-pressed={sonando} onClick={() => onOir(sonando ? null : frases)} disabled={enLoop && !sonando}>
          {sonando ? '■ Sin la app' : '▶ Que la app toque sus cuatros'}
        </button>
        <button onClick={() => { setSemilla((s) => s + 1); setRes(null); if (sonando) onOir(null); }}>Otras frases</button>
        <button className="primary" onClick={evaluar} disabled={!toma}>Evaluar mi última toma</button>
      </div>
      {enLoop && <p className="muted small" role="status">Hay un tramo en loop: quitá el loop para tocar cuatros sobre la forma completa.</p>}
      {sonando && (
        <p role="status" aria-live="polite" className="cuatros-turno">
          {turno === 'app' ? <b>🎺 Turno de la app: escuchá</b> : turno === 'vos' ? <b>👉 Tu turno: contestá</b> : <span className="muted">Dale play al acompañamiento.</span>}
        </p>
      )}
      {res && (
        <p role="status" className={res.logrado ? 'quiz-ok' : 'quiz-mal'}>
          <b>{res.logrado ? '¡Buen diálogo!' : 'Todavía no.'}</b> {res.detalle}
        </p>
      )}
    </Plegable>
  );
}
