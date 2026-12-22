import { useState } from 'react';
import type { ChorusTranscription } from '../../pitch/transcribe';
import type { Chart } from '../../theory/chart';
import { evaluarToma, RETOS, retoActual, retoPorId } from '../../content/retosSolo';
import { dayNum } from '../../state/progress';
import { useRetosSolo } from '../hooks';
import { Plegable } from './Plegable';

/**
 * Retos de solo: una consigna por vez (aire, guide tones, cerrar frases, contratiempo…). Se graba un chorus con «Grabar solo» y se evalúa
 * la toma; cuando se cumple, se pasa al siguiente reto.
 */
export function RetosSolo({ toma }: { toma: { chart: Chart; choruses: ChorusTranscription[] } | null }) {
  const [logrados, setLogrados] = useRetosSolo();
  const [saltados, setSaltados] = useState<string[]>([]);
  const [resultado, setResultado] = useState<{ id: string; ok: boolean; detalle: string } | null>(null);
  const hechos = RETOS.filter((r) => r.id in logrados).length;
  const reto = RETOS.find((r) => !(r.id in logrados) && !saltados.includes(r.id)) ?? retoActual(logrados);

  const evaluar = () => {
    if (!toma || !reto) return;
    const r = evaluarToma(reto, toma.choruses, toma.chart);
    if (!r) {
      setResultado({ id: reto.id, ok: false, detalle: 'No detecté notas suficientes en la toma: revisá que el micrófono te escuche (con auriculares) y tocá al menos un chorus.' });
      return;
    }
    setResultado({ id: reto.id, ok: r.ok, detalle: r.detalle });
    if (r.ok) setLogrados((l) => ({ ...l, [reto.id]: dayNum() }));
  };

  return (
    <Plegable titulo="Retos de solo">
      <p className="muted small">
        Una consigna por vez para improvisar con intención. Tocá un chorus con «Grabar solo» (en Escucha, con el micrófono encendido) y evaluá la toma.
        Logrados: {hechos} de {RETOS.length}.
      </p>
      {resultado && (
        <p role="status" className={resultado.ok ? 'quiz-ok' : 'quiz-mal'}>
          <b>{resultado.ok ? `¡Reto logrado: ${retoPorId(resultado.id)?.titulo}!` : 'Todavía no.'}</b> {resultado.detalle}
          {resultado.ok && ' Ya podés ir por el siguiente.'}
        </p>
      )}
      {!reto ? (
        <p role="status"><b>¡Hiciste los {RETOS.length} retos!</b> Repetí los que más te cuesten con otro tema o a otro tempo.</p>
      ) : (
        <div>
          <p>
            <b>Reto {RETOS.findIndex((r) => r.id === reto.id) + 1}: {reto.titulo}</b>
            {reto.id in logrados && <span className="muted small"> (ya lo habías logrado)</span>}
          </p>
          <p>{reto.consigna}</p>
          <p className="muted small">{reto.para}</p>
          <div className="row">
            <button className="primary" onClick={evaluar} disabled={!toma}>Evaluar mi última toma</button>
            {RETOS.length - hechos > 1 && (
              <button onClick={() => { setSaltados((s) => [...s, reto.id]); setResultado(null); }}>Probar otro reto</button>
            )}
          </div>
          {!toma && <p className="muted small">Todavía no hay una toma: grabá un chorus y volvé acá.</p>}
        </div>
      )}
      <ol className="retos-lista" aria-label="Retos de solo">
        {RETOS.map((r) => (
          <li key={r.id}>{r.id in logrados ? '✓' : '○'} {r.titulo}</li>
        ))}
      </ol>
    </Plegable>
  );
}
