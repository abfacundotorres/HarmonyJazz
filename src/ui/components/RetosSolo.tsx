import { useState } from 'react';
import type { ChorusTranscription } from '../../pitch/transcribe';
import type { Chart } from '../../theory/chart';
import type { RetoTema } from '../../content/repertorio';
import { cuantosLogrados, evaluarToma, RETOS, retoActual, retoPorId } from '../../content/retosSolo';
import { dayNum } from '../../state/progress';
import { useRetosSolo } from '../hooks';
import { Plegable } from './Plegable';

/**
 * Retos de solo: una consigna por vez (aire, guide tones, cerrar frases, contratiempo…). Se graba un chorus con «Grabar solo» y se evalúa
 * la toma; cuando se cumple, se pasa al siguiente reto. Si el tema está en Mi repertorio, los retos se llevan por tema.
 */
export function RetosSolo({ toma, tema, inicial }: {
  toma: { chart: Chart; choruses: ChorusTranscription[]; completa: boolean } | null;
  /** El tema, si está en Mi repertorio: sus retos logrados y cómo anotar uno nuevo. */
  tema?: { nombre: string; retos: Record<string, RetoTema>; onLogrado: (reto: string) => void };
  /** Reto con el que se abre (viene de un enlace). */
  inicial?: string;
}) {
  const [global, setGlobal] = useRetosSolo();
  const pedido = inicial && retoPorId(inicial) ? inicial : null;
  const [elegido, setElegido] = useState<string | null>(pedido);
  const [saltados, setSaltados] = useState<string[]>([]);
  const [resultado, setResultado] = useState<{ id: string; ok: boolean; detalle: string; nota?: string } | null>(null);
  const logrados: Record<string, unknown> = tema ? tema.retos : global;
  const hechos = cuantosLogrados(logrados);
  const reto = (elegido && retoPorId(elegido)) || (RETOS.find((r) => !(r.id in logrados) && !saltados.includes(r.id)) ?? retoActual(logrados));

  const evaluar = () => {
    if (!toma || !reto) return;
    const r = evaluarToma(reto, toma.choruses, toma.chart);
    if (!r) {
      setResultado({ id: reto.id, ok: false, detalle: 'No detecté notas suficientes en la toma: revisá que el micrófono te escuche (con auriculares) y tocá al menos un chorus.' });
      return;
    }
    let nota: string | undefined;
    if (r.ok) {
      setGlobal((l) => ({ ...l, [reto.id]: dayNum() }));
      if (tema && toma.completa) {
        tema.onLogrado(reto.id);
        nota = `Anotado en Mi repertorio, en «${tema.nombre}».`;
      } else if (tema) nota = 'Fue sobre un tramo en loop: para anotarlo en Mi repertorio, grabá la forma entera.';
      if (!tema || toma.completa) setElegido(null);
    }
    setResultado({ id: reto.id, ok: r.ok, detalle: r.detalle, nota });
  };
  const elegir = (id: string) => { setElegido(id); setResultado(null); };

  return (
    <Plegable titulo="Retos de solo" id="retos-solo" abierta={!!pedido}>
      <p className="muted small">
        Una consigna por vez para improvisar con intención. Tocá un chorus con «Grabar solo» (en Escucha, con el micrófono encendido) y evaluá la toma.{' '}
        {tema ? `Logrados en este tema: ${hechos} de ${RETOS.length} (en cualquier tema: ${cuantosLogrados(global)}).` : `Logrados: ${hechos} de ${RETOS.length}.`}
      </p>
      {resultado && (
        <p role="status" className={resultado.ok ? 'quiz-ok' : 'quiz-mal'}>
          <b>{resultado.ok ? `¡Reto logrado: ${retoPorId(resultado.id)?.titulo}!` : 'Todavía no.'}</b> {resultado.detalle}
          {resultado.nota && ` ${resultado.nota}`}
        </p>
      )}
      {!reto ? (
        <p role="status"><b>¡Hiciste los {RETOS.length} retos{tema ? ' en este tema' : ''}!</b> Elegí uno de la lista para repetirlo a otro tempo o en otra tonalidad.</p>
      ) : (
        <div>
          <p>
            <b>Reto {RETOS.findIndex((r) => r.id === reto.id) + 1}: {reto.titulo}</b>
            {reto.id in logrados ? <span className="muted small"> (ya lo habías logrado)</span> : tema && reto.id in global && <span className="muted small"> (ya lo lograste, pero no en este tema)</span>}
          </p>
          <p>{reto.consigna}</p>
          <p className="muted small">{reto.para}</p>
          <div className="row">
            <button className="primary" onClick={evaluar} disabled={!toma}>Evaluar mi última toma</button>
            {RETOS.length - hechos > 1 && (
              <button onClick={() => { setSaltados((s) => [...s, reto.id]); setElegido(null); setResultado(null); }}>Probar otro reto</button>
            )}
          </div>
          {!toma && <p className="muted small">Todavía no hay una toma{tema ? ' de este tema' : ''}: grabá un chorus y volvé acá.</p>}
        </div>
      )}
      <ol className="retos-lista" aria-label="Retos de solo">
        {RETOS.map((r) => (
          <li key={r.id}>
            <button aria-pressed={reto?.id === r.id} className={reto?.id === r.id ? 'on' : ''} onClick={() => elegir(r.id)}>
              {r.id in logrados ? '✓' : '○'} {r.titulo}
            </button>
          </li>
        ))}
      </ol>
    </Plegable>
  );
}
