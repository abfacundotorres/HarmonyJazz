import { type ReactNode, useEffect, useMemo, useState } from 'react';
import type { Style } from '../../audio/engine';
import { toAbcMap } from '../../exercises/abc';
import type { MelNote } from '../../exercises/generators';
import type { Chart } from '../../theory/chart';
import { KeySelect } from './KeySelect';
import { Notation } from './Notation';
import { Player } from './Player';
import { useMark, useMastery, useReading } from '../hooks';
import { usePosition } from '../usePosition';

export interface ExerciseCardProps {
  id: string;
  title: string;
  description?: string;
  chart: Chart;
  notes: MelNote[];
  /** Tonalidad actual (concierto) o null si la progresión recorre varias. */
  keyValue: string | null;
  mode?: 'major' | 'minor';
  onKey?: (k: string) => void;
  tempo: number;
  style?: Style;
  onRegenerate?: () => void;
  /** Un selector propio en lugar del de las doce tonalidades (la flexibilidad va por pistones). */
  selector?: ReactNode;
  /** Se toca todo ligado. */
  ligado?: boolean;
}

export function ExerciseCard(p: ExerciseCardProps) {
  const { iv, view } = useReading();
  const [tempo, setTempo] = useState(p.tempo);
  const [mastery] = useMastery();
  const markDone = useMark();
  const pos = usePosition();
  const bar = pos && pos.owner === p.id && !pos.countIn ? pos.bar : -1;
  const masteryKey = p.keyValue ?? 'todas';
  const record = mastery[p.id] ?? {};

  const { abc, firstPiece } = useMemo(
    () => toAbcMap(p.chart, p.notes, { transpose: iv, key: p.keyValue, mode: p.mode, barsPerLine: 4, ligado: p.ligado }),
    [p.chart, p.notes, iv, p.keyValue, p.mode, p.ligado],
  );
  // la nota que suena (cuando se oye la línea): se recuerda entre aviso y aviso de tiempo, y se borra al parar
  const mine = pos && pos.owner === p.id ? pos : null;
  const [note, setNote] = useState(-1);
  useEffect(() => {
    if (!mine) return;
    if (mine.note !== undefined) setNote(mine.note);
    else if (mine.countIn || mine.chorus < 0) setNote(-1);
  }, [mine]);

  const mark = () => markDone(p.id, masteryKey, tempo);
  const doneCount = Object.keys(record).filter((k) => k !== 'todas').length;

  return (
    <section className="card exercise">
      <header>
        <h3>{p.title}</h3>
        <span className="badge">{view === 'Bb' ? 'Trompeta en Si♭' : 'Concierto'}</span>
      </header>
      {p.description && <p className="muted">{p.description}</p>}
      {p.selector}
      {!p.selector && p.keyValue && p.onKey && (
        <>
          <KeySelect value={p.keyValue} onChange={p.onKey} mastered={record} minor={p.mode === 'minor'} />
          <p className="muted small">{doneCount}/12 tonalidades dominadas</p>
        </>
      )}
      <Notation abc={abc} highlightBar={bar} highlightNote={note >= 0 ? firstPiece[note] : undefined} />
      <Player chart={p.chart} tempo={tempo} onTempo={setTempo} melody={p.notes} allowMelody style={p.style} owner={p.id} />
      <div className="row">
        <button className="primary" onClick={mark}>
          ✓ Salió limpio a {tempo} bpm{p.keyValue ? '' : ' (todas las tonalidades)'}
        </button>
        {record[masteryKey] ? <span className="muted small">Mejor marca: {record[masteryKey]} bpm</span> : null}
        {p.onRegenerate && <button onClick={p.onRegenerate}>Otra variante</button>}
      </div>
    </section>
  );
}
