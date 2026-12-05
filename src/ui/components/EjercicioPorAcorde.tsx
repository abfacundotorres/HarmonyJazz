import { useMemo, useState } from 'react';
import { cartaPorAcorde, PATRONES_LIBRES, TIPOS_ACORDE } from '../../content/lineas';
import { generatorById } from '../../exercises/generators';
import { concertRange } from '../../state/storage';
import { parseChart } from '../../theory/chart';
import { useSettings } from '../hooks';
import { ExerciseCard } from './ExerciseCard';
import { LineBreakdown } from './LineBreakdown';

/** Elegís un patrón, el tipo de acorde y la tonalidad (o las doce) y la app arma la línea con su partitura y el play-along. */
export function EjercicioPorAcorde() {
  const [settings] = useSettings();
  const [patron, setPatron] = useState<string>(PATRONES_LIBRES[0]);
  const [tipo, setTipo] = useState(TIPOS_ACORDE[0].id);
  const [raiz, setRaiz] = useState<string>('C');
  const [seed, setSeed] = useState(0);
  const range = concertRange(settings.register);
  const t = TIPOS_ACORDE.find((x) => x.id === tipo)!;
  const g = generatorById(patron);
  const doce = raiz === 'doce';

  const { chart, notes } = useMemo(() => {
    const chart = parseChart(cartaPorAcorde(tipo, raiz));
    const shift = [0, -3, 3][seed % 3];
    return { chart, notes: g.run(chart, { low: range.low + shift, high: range.high + shift }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patron, tipo, raiz, seed, settings.register]);

  return (
    <section className="card libre" id="por-acorde">
      <h3>Armá tu ejercicio</h3>
      <p className="muted small">
        Elegí el patrón y el tipo de acorde: la app arma la línea, la escribe en la partitura y la toca sobre el acorde. «Las doce» la lleva por todas las tonalidades, un compás por cada una.
      </p>
      <div className="formgrid">
        <label>
          Patrón
          <select value={patron} onChange={(e) => setPatron(e.target.value)}>
            {PATRONES_LIBRES.map((id) => (
              <option key={id} value={id}>{generatorById(id).name}</option>
            ))}
          </select>
        </label>
        <label>
          Acorde
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS_ACORDE.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
        </label>
        <label>
          Tonalidad
          <select value={raiz} onChange={(e) => setRaiz(e.target.value)}>
            <option value="doce">Las doce (ciclo de cuartas)</option>
            {['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'B', 'E', 'A', 'D', 'G'].map((r) => (
              <option key={r} value={r}>{r.replace('b', '♭')} (concierto)</option>
            ))}
          </select>
        </label>
      </div>
      <ExerciseCard
        id={`libre:${patron}:${tipo}`}
        title={`${g.name} sobre ${t.label.toLowerCase()}`}
        description={g.description}
        chart={chart}
        notes={notes}
        keyValue={doce ? null : raiz}
        mode={t.menor ? 'minor' : 'major'}
        onKey={setRaiz}
        tempo={90}
        onRegenerate={() => setSeed((s) => s + 1)}
      />
      <LineBreakdown recipe={g.recipe} chart={chart} notes={notes} />
    </section>
  );
}
