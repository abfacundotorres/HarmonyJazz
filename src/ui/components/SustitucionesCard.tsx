import { useMemo, useState } from 'react';
import type { Style } from '../../audio/engine';
import { sustituir, TIPOS_SUST, type TipoSust } from '../../content/sustituciones';
import { keyInterval, parseChart, transposeChart } from '../../theory/chart';
import { Player } from './Player';

/** Las sustituciones armónicas más usadas puestas sobre la grilla del tema: se ve qué cambió y se escucha. */
export function SustitucionesCard({ id, chart, claveBase, clave, tempo, style }: { id: string; chart: string; claveBase: string; clave: string; tempo: number; style?: Style }) {
  const [tipo, setTipo] = useState<TipoSust>('tritono');
  const [armado, setArmado] = useState(false);
  const [t, setT] = useState(tempo);
  const r = useMemo(() => {
    try {
      return sustituir(transposeChart(parseChart(chart), keyInterval(claveBase, clave)), tipo);
    } catch {
      return null;
    }
  }, [chart, claveBase, clave, tipo]);
  if (!r) return null;
  const def = TIPOS_SUST.find((x) => x.id === tipo)!;
  return (
    <div>
      <label>
        Sustitución
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoSust)}>
          {TIPOS_SUST.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </label>
      <p className="muted small">{def.ayuda}</p>
      {r.cambios.length === 0 ? (
        <p role="status">Esta grilla no tiene lugares donde se pueda aplicar esta sustitución.</p>
      ) : (
        <ul aria-label="Qué cambia">
          {r.cambios.map((c, i) => (
            <li key={i}>
              Compás {c.compas}: {c.antes} → <b>{c.despues}</b>
            </li>
          ))}
        </ul>
      )}
      {r.cambios.length > 0 &&
        (armado ? (
          <Player chart={r.chart} tempo={t} onTempo={setT} style={style} owner={`sust:${id}`} />
        ) : (
          <button onClick={() => setArmado(true)}>Escucharla con la sustitución</button>
        ))}
    </div>
  );
}
