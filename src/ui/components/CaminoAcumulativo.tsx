import { useEffect, useMemo, useRef, useState } from 'react';
import { caminoAcumulativo, textoTramo, type Tramo } from '../../content/acumulativo';

const VUELTAS = [1, 2, 3, 4];

/**
 * «Aprender por tramos»: arma un camino de loops que crecen (2 compases, los 2 siguientes, los 4 juntos, y así hasta el tema entero) y pasa
 * solo de un paso al siguiente después de unas vueltas. Para tapar la grilla de a poco se combina con el modo «De memoria».
 */
export function CaminoAcumulativo({
  compases,
  partes,
  loop,
  vuelta,
  onTramo,
  onSalir,
}: {
  compases: number;
  /** Compases (0-based) donde empieza cada parte (A, B…). */
  partes: number[];
  /** El loop que está puesto ahora. */
  loop: [number, number] | null;
  /** Vuelta que suena (0 es la primera); −1 si no suena. */
  vuelta: number;
  onTramo: (t: Tramo) => void;
  onSalir: () => void;
}) {
  const pasos = useMemo(() => caminoAcumulativo(compases, partes), [compases, partes]);
  const [idx, setIdx] = useState<number | null>(null);
  const [vueltas, setVueltas] = useState(2);
  const listo = useRef(true);
  const ultimo = pasos.length - 1;

  // al terminar las vueltas del paso se pasa al siguiente; el motor reinicia la cuenta al cambiar el loop
  useEffect(() => {
    if (idx === null) return;
    if (vuelta < vueltas) {
      listo.current = true;
      return;
    }
    if (!listo.current || idx >= ultimo) return;
    listo.current = false;
    setIdx(idx + 1);
    onTramo(pasos[idx + 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelta]);

  if (pasos.length < 2) return null;
  const ir = (i: number) => {
    listo.current = false;
    setIdx(i);
    onTramo(pasos[i]);
  };
  if (idx === null) {
    return (
      <div className="camino-acum">
        <button onClick={() => ir(0)}>▶ Aprender por tramos ({pasos.length} pasos)</button>
        <p className="muted small">De dos compases en dos compases, juntándolos de a poco hasta el tema entero. Pasa solo al siguiente después de unas vueltas.</p>
      </div>
    );
  }
  const t = pasos[idx];
  const distinto = !loop || loop[0] !== t[0] || loop[1] !== t[1];
  return (
    <div className="camino-acum" role="group" aria-label="Aprender por tramos">
      <p role="status" aria-live="polite">
        <b>Paso {idx + 1} de {pasos.length}</b>: {textoTramo(t)}
        {idx >= ultimo && ' · el tema entero'}
        {vuelta >= 0 && idx < ultimo && <span className="muted small"> · vuelta {Math.min(vuelta, vueltas - 1) + 1} de {vueltas}</span>}
      </p>
      {distinto && (
        <p className="muted small" role="status">
          Cambiaste el loop a mano. <button onClick={() => ir(idx)}>Volver al paso {idx + 1}</button>
        </p>
      )}
      <div className="row">
        <button onClick={() => ir(Math.max(0, idx - 1))} disabled={idx === 0}>← Anterior</button>
        <button onClick={() => ir(Math.min(ultimo, idx + 1))} disabled={idx >= ultimo}>Siguiente →</button>
        <label>
          Vueltas por paso{' '}
          <select value={vueltas} onChange={(e) => setVueltas(Number(e.target.value))} aria-label="Vueltas por paso">
            {VUELTAS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        <button onClick={() => { setIdx(null); onSalir(); }}>Terminar</button>
      </div>
      {idx >= ultimo && <p className="muted small">Estás en el último paso: tocá el tema entero. Cuando te salga, probalo con la grilla oculta (modo «De memoria»).</p>}
    </div>
  );
}
