import { useState } from 'react';
import type { MelNote } from '../../exercises/generators';
import type { ChorusTranscription } from '../../pitch/transcribe';
import type { Chart } from '../../theory/chart';
import { empiezaLaApp, ESTILOS, evaluarCuatros, generarVueltas, LARGOS, TURNO, type Estilo, type ResultadoCuatros } from '../../content/cuatros';
import { Plegable } from './Plegable';

/** Los cuatros que están sonando: una melodía por vuelta y cómo se reparten los turnos. */
export interface CuatrosSonando {
  melodias: MelNote[][];
  largo: number;
  empiezaApp: boolean;
}
export const TEXTO_TURNO = { app: '🎺 Turno de la app: escuchá', vos: '👉 Tu turno: contestá' } as const;

/**
 * Cuatros con la app: ella toca cuatro compases y los cuatro siguientes son tuyos, sin parar. Mientras suena, avisa de quién es el turno.
 * Se elige el largo del turno, quién empieza y el estilo de sus frases, que cambian en cada vuelta.
 * Con auriculares: si no, el micrófono capta a la app y la toma se confunde.
 */
export function CuatrosAlternados({
  chart,
  turno,
  toma,
  sonando,
  onOir,
  enLoop,
}: {
  /** La forma completa en la tonalidad en que suena. */
  chart: Chart;
  /** De quién es el turno que suena (null si no suena). */
  turno: 'app' | 'vos' | null;
  toma: { chart: Chart; choruses: ChorusTranscription[] } | null;
  sonando: boolean;
  onOir: (c: CuatrosSonando | null) => void;
  /** Hay un tramo en loop: los turnos se cuentan desde el comienzo de la forma, así que sólo valen con la forma entera. */
  enLoop?: boolean;
}) {
  const [cfg, setCfg] = useState<{ semilla: number; largo: number; empiezaApp: boolean; estilo: Estilo }>({ semilla: 0, largo: TURNO, empiezaApp: true, estilo: 'mezcla' });
  const [res, setRes] = useState<ResultadoCuatros | null>(null);
  if (chart.bars < TURNO * 2) return null;
  const largos = LARGOS.filter((n) => chart.bars >= n * 2);
  // si se pasó a un tema más corto, el turno se acorta con él
  const largo = largos.includes(cfg.largo as (typeof LARGOS)[number]) ? cfg.largo : TURNO;

  const tocar = (c: typeof cfg) => onOir({ melodias: generarVueltas(chart, c.semilla, c.largo, c), largo: c.largo, empiezaApp: c.empiezaApp });
  /** Cambia un ajuste; si los cuatros están sonando, siguen con el ajuste nuevo. */
  const cambiar = (c: Partial<typeof cfg>) => {
    const n = { ...cfg, largo, ...c };
    setCfg(n);
    setRes(null);
    if (sonando) tocar(n);
  };

  const evaluar = () => {
    if (!toma) return;
    let mejor: ResultadoCuatros | null = null;
    for (const c of toma.choruses) {
      if (c.notes.filter((n) => n.pitch).length < 6) continue;
      const r = evaluarCuatros(toma.chart, c.notes, largo, empiezaLaApp(toma.chart.bars, largo, cfg.empiezaApp, c.chorus));
      if (!mejor || (r.logrado && !mejor.logrado) || (r.logrado === mejor.logrado && r.respondidos > mejor.respondidos)) mejor = r;
    }
    setRes(mejor ?? { ...evaluarCuatros(toma.chart, []), detalle: 'No detecté notas suficientes en la toma: revisá que el micrófono te escuche (con auriculares).' });
  };

  return (
    <Plegable titulo="Cuatros con la app">
      <p className="muted small">
        La app toca {largo} compases y otros {largo} son tuyos: contestá lo que acabás de oír, sin pisarla. En cada vuelta toca frases nuevas. Usá auriculares. Para evaluar, grabá con «Grabar solo» (en Escucha).
      </p>
      <div className="row" role="group" aria-label="Largo de cada turno">
        <span className="muted small">Turnos de</span>
        {largos.map((n) => (
          <button key={n} className={largo === n ? 'on' : ''} aria-pressed={largo === n} onClick={() => cambiar({ largo: n })}>{n} compases</button>
        ))}
      </div>
      <div className="row" role="group" aria-label="Quién empieza los cuatros">
        <span className="muted small">Empieza</span>
        <button className={cfg.empiezaApp ? 'on' : ''} aria-pressed={cfg.empiezaApp} onClick={() => cambiar({ empiezaApp: true })}>La app</button>
        <button className={cfg.empiezaApp ? '' : 'on'} aria-pressed={!cfg.empiezaApp} onClick={() => cambiar({ empiezaApp: false })}>Yo</button>
      </div>
      <p>
        <label className="small">
          Frases de la app{' '}
          <select value={cfg.estilo} onChange={(e) => cambiar({ estilo: e.target.value as Estilo })}>
            {ESTILOS.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </label>
      </p>
      <p className="muted small">{ESTILOS.find((e) => e.id === cfg.estilo)?.ayuda}</p>
      <div className="row">
        <button className={sonando ? 'on' : ''} aria-pressed={sonando} onClick={() => (sonando ? onOir(null) : tocar({ ...cfg, largo }))} disabled={enLoop && !sonando}>
          {sonando ? '■ Sin la app' : '▶ Que la app toque sus cuatros'}
        </button>
        <button onClick={() => cambiar({ semilla: cfg.semilla + 1 })}>Otras frases</button>
        <button className="primary" onClick={evaluar} disabled={!toma}>Evaluar mi última toma</button>
      </div>
      {enLoop && <p className="muted small" role="status">Hay un tramo en loop: quitá el loop para tocar cuatros sobre la forma completa.</p>}
      {sonando && !enLoop && (
        <p role="status" aria-live="polite" className="cuatros-turno">
          {turno ? <b>{TEXTO_TURNO[turno]}</b> : <span className="muted">Dale play al acompañamiento.</span>}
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
