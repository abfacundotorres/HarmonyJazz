import { useMemo, useState } from 'react';
import type { MelNote } from '../../exercises/generators';
import type { ChorusTranscription } from '../../pitch/transcribe';
import type { Chart } from '../../theory/chart';
import { BB_TRUMPET, midi, midiName } from '../../theory/notes';
import { desarrollo, generarMotivo, MIN_ACORDES, MIN_APARICIONES } from '../../content/motivo';
import { toAbc } from '../../exercises/abc';
import { sliceChart } from '../../theory/chart';
import { medir } from '../../content/retosSolo';
import { useReading } from '../hooks';
import { Notation } from './Notation';
import { Plegable } from './Plegable';

/**
 * Motivo y desarrollo: un motivo corto sobre el primer acorde que suena al comienzo de cada chorus. Tocalo y desarrollalo sobre los
 * acordes que siguen; después se cuenta cuántas veces volvió.
 */
/** Para dar por logrado «Improvisar con una idea», además de desarrollar el motivo hay que apoyarse en los guide tones (aterrizar en ellos al menos así de seguido). */
const GUIDE_MINIMO = 50;

export function MotivoDesarrollo({
  chart,
  toma,
  sonando,
  onOir,
  keyValue,
  minor,
  onLogrado,
}: {
  /** La forma completa en la tonalidad en que suena. */
  chart: Chart;
  toma: { chart: Chart; choruses: ChorusTranscription[] } | null;
  /** ¿El motivo está sonando con el acompañamiento? */
  sonando: boolean;
  /** Pide que suene (las notas) o que deje de sonar (null). */
  onOir: (notas: MelNote[] | null) => void;
  /** Tonalidad (concierto) y modo, para la armadura de la partitura. */
  keyValue?: string | null;
  minor?: boolean;
  /** Se logró (motivo desarrollado y apoyado en guide tones): permite marcar «Improvisar con una idea» en Mi repertorio. Devuelve el aviso a mostrar. */
  onLogrado?: () => string | null;
}) {
  const { iv } = useReading();
  const [semilla, setSemilla] = useState(0);
  const motivo = useMemo(() => generarMotivo(chart, semilla), [chart, semilla]);
  const [res, setRes] = useState<ReturnType<typeof desarrollo> | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const abc = useMemo(() => {
    if (!motivo) return '';
    return toAbc(sliceChart(chart, 0, 1), motivo.notas, { transpose: iv, key: keyValue ?? null, mode: minor ? 'minor' : 'major', barsPerLine: 2 });
  }, [motivo, chart, iv, keyValue, minor]);
  if (!motivo) return null;
  const nombres = motivo.notas.map((n) => midiName(midi(n.pitch!) + (iv.semis === BB_TRUMPET.semis ? 2 : 0), false)).join(' · ');

  const evaluar = () => {
    if (!toma) return;
    let mejor = desarrollo(motivo, [], toma.chart);
    let apoyado = false;
    for (const c of toma.choruses) {
      const d = desarrollo(motivo, c.notes, toma.chart);
      if (d.exactas + d.variaciones >= mejor.exactas + mejor.variaciones && d.acordes >= mejor.acordes) {
        mejor = d;
        apoyado = medir(c.notes, toma.chart).guide >= GUIDE_MINIMO;
      }
    }
    setRes(mejor);
    setAviso(mejor.logrado && apoyado && onLogrado ? onLogrado() : null);
  };

  return (
    <Plegable titulo="Motivo y desarrollo">
      <p className="muted small">
        Un solo motivo, desarrollado: repetilo sobre los acordes que siguen, en otra altura o variado. Es lo que hace que un solo suene a idea y no a notas sueltas.
        La app lo toca al comienzo de cada chorus (en el primer compás).
      </p>
      <p>
        Tu motivo (como lo leés): <b>{nombres}</b>
      </p>
      {abc && <Notation abc={abc} seguir={false} />}
      <div className="row">
        <button className={sonando ? 'on' : ''} aria-pressed={sonando} onClick={() => onOir(sonando ? null : motivo.notas)}>
          {sonando ? '■ Dejar de oírlo' : '▶ Oírlo con el acompañamiento'}
        </button>
        <button onClick={() => { setSemilla((s) => s + 1); setRes(null); if (sonando) onOir(null); }}>Otro motivo</button>
        <button className="primary" onClick={evaluar} disabled={!toma}>Evaluar mi última toma</button>
      </div>
      <p className="muted small">
        Grabá un chorus con «Grabar solo» y evaluá: hace falta que el motivo vuelva {MIN_APARICIONES} veces o más, en al menos {MIN_ACORDES} acordes distintos.
      </p>
      {res && (
        <p role="status" className={res.logrado ? 'quiz-ok' : 'quiz-mal'}>
          <b>{res.logrado ? '¡Bien desarrollado!' : 'Todavía no.'}</b> El motivo volvió {res.exactas} {res.exactas === 1 ? 'vez' : 'veces'} idéntico y {res.variaciones} variado, en {res.acordes}{' '}
          {res.acordes === 1 ? 'acorde' : 'acordes'}.
        </p>
      )}
      {aviso && <p role="status" className="quiz-ok"><b>{aviso}</b></p>}
    </Plegable>
  );
}
