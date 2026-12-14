import { useMemo, useState } from 'react';
import type { Style } from '../../audio/engine';
import { formaEnDoce } from '../../content/formaDoce';
import { ORDENES_DOCE, type OrdenDoce } from '../../content/lickDoce';
import { useReading } from '../hooks';
import { usePosition } from '../usePosition';
import { AdivinaTonalidad } from './AdivinaTonalidad';
import { Player } from './Player';

/** La forma del tema recorrida de corrido por las doce tonalidades: un coro en cada una, sin cortar. */
export function FormaDoceCard({ id, chart, claveBase, inicio, tempo, style }: { id: string; chart: string; claveBase: string; inicio: string; tempo: number; style?: Style }) {
  const [armado, setArmado] = useState(false);
  const [oculta, setOculta] = useState(false);
  const [orden, setOrden] = useState<OrdenDoce>('cuartas');
  const [t, setT] = useState(tempo);
  const { keyLabel } = useReading();
  const f = useMemo(() => {
    try {
      return formaEnDoce(chart, claveBase, inicio, orden);
    } catch {
      return null;
    }
  }, [chart, claveBase, inicio, orden]);
  const owner = `forma12:${id}`;
  const pos = usePosition();
  if (!f) return null;
  // el reproductor sólo existe una vez armado el recorrido: así no se duplican los controles de la pantalla mientras no se usa
  if (!armado) return <div><p className="muted small">Un coro en cada tonalidad, sin parar: la grilla cambia sola al terminar cada vuelta. Sirve para llevar las mismas ideas por todo el mapa.</p><button onClick={() => setArmado(true)}>Armar el recorrido</button></div>;
  const sec = pos && pos.owner === owner && !pos.countIn && pos.bar >= 0 ? Math.min(11, Math.floor(pos.bar / f.compasesPorClave)) : -1;
  return (
    <div>
      <p className="muted small">Un coro en cada tonalidad, sin parar: la grilla cambia sola al terminar cada vuelta. Sirve para llevar las mismas ideas por todo el mapa.</p>
      <label>
        Orden
        <select value={orden} onChange={(e) => setOrden(e.target.value as OrdenDoce)}>
          {ORDENES_DOCE.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      <p role="status" aria-live="polite">
        {oculta ? (sec >= 0 ? `Vuelta ${sec + 1} de 12: la tonalidad está tapada.` : 'La tonalidad está tapada: poné a sonar el recorrido.') : sec >= 0 ? <>Ahora: <b>{keyLabel(f.claves[sec])}</b> ({sec + 1} de 12){sec < 11 ? <> · sigue {keyLabel(f.claves[sec + 1])}</> : ' · última'}</> : <>Empieza en <b>{keyLabel(f.claves[0])}</b>: {f.claves.map((k) => keyLabel(k)).join(' → ')}</>}
      </p>
      <AdivinaTonalidad actual={sec >= 0 ? f.claves[sec] : null} oculta={oculta} onOculta={setOculta} />
      <Player chart={f.chart} tempo={t} onTempo={setT} style={style} owner={owner} />
    </div>
  );
}
