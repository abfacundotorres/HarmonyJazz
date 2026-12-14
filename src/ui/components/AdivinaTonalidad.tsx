import { useState } from 'react';
import { CONCERT_KEYS, keyInterval } from '../../theory/chart';
import { useReading } from '../hooks';

const pc = (k: string) => keyInterval('C', k).semis % 12;

/**
 * «¿En qué tonalidad estamos?»: con la tonalidad tapada, se escucha el recorrido y se elige a cuál llegó. `actual` es la tonalidad (concierto)
 * que suena ahora, o null si no suena nada. El puntaje es de la sesión: no se guarda.
 */
export function AdivinaTonalidad({ actual, oculta, onOculta }: { actual: string | null; oculta: boolean; onOculta: (o: boolean) => void }) {
  const { keyLabel } = useReading();
  const [puntos, setPuntos] = useState({ ok: 0, n: 0 });
  const [ultimo, setUltimo] = useState<{ elegida: string; era: string } | null>(null);
  const elegir = (k: string) => {
    if (!actual) return;
    const bien = pc(k) === pc(actual);
    setPuntos((p) => ({ ok: p.ok + (bien ? 1 : 0), n: p.n + 1 }));
    setUltimo({ elegida: k, era: actual });
  };
  return (
    <div>
      <label className="check">
        <input type="checkbox" checked={oculta} onChange={(e) => { onOculta(e.target.checked); setUltimo(null); }} /> Ocultar la tonalidad y adivinarla de oído
      </label>
      {oculta && (
        <div role="group" aria-label="¿En qué tonalidad estamos?">
          <p className="muted small">{actual ? 'Escuchá y elegí la tonalidad que suena ahora (podés volver a elegir cuando cambie).' : 'Poné a sonar el recorrido para poder adivinar.'}</p>
          <div className="keys">
            {CONCERT_KEYS.map((k) => (
              <button key={k} className="key" disabled={!actual} onClick={() => elegir(k)}>{keyLabel(k)}</button>
            ))}
          </div>
          <p role="status" aria-live="polite">
            {ultimo ? (pc(ultimo.elegida) === pc(ultimo.era) ? <>Bien: era <b>{keyLabel(ultimo.era)}</b>.</> : <>No: era <b>{keyLabel(ultimo.era)}</b> (elegiste {keyLabel(ultimo.elegida)}).</>) : ''}
            {puntos.n > 0 ? ` Llevás ${puntos.ok} de ${puntos.n}.` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
