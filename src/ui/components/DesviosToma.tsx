import { compasesDesparejos, resumirDesvios, textoDesvio, TOLERANCIA_MS, type Ataque } from '../../content/desvios';

/**
 * «Dónde te adelantás o te atrasás»: a partir de los ataques de la toma medidos contra el pulso del acompañamiento, muestra el
 * desvío por coro y los compases en que más te corrés. Lo relativo importa más que el número absoluto (incluye la latencia del equipo).
 */
export function DesviosToma({ ataques, onLoop }: { ataques: Ataque[]; onLoop?: (compas: number) => void }) {
  const r = resumirDesvios(ataques);
  if (!r) return null;
  const peores = compasesDesparejos(r);
  const maxAbs = Math.max(TOLERANCIA_MS * 2, ...r.porCoro.map((f) => Math.abs(f.ms)));
  return (
    <section className="card desvios">
      <h3>Dónde te adelantás o te atrasás</h3>
      <p className="muted small">
        Medido sobre {r.ataques} ataques contra el pulso del acompañamiento. Tu desvío general es de {Math.round(r.general)} ms (en gran parte es la latencia del celular y
        de los auriculares, no tuyo); abajo se ve lo que cambia respecto de eso. Tus ataques se mueven en promedio ±{Math.round(r.dispersion)} ms.
      </p>
      <ul className="desvios-coros" aria-label="Desvío por coro">
        {r.porCoro.map((f) => (
          <li key={f.clave}>
            <span>Coro {f.clave + 1}</span>{' '}
            <span className="desvios-barra" aria-hidden="true">
              <i style={{ width: `${Math.min(100, (Math.abs(f.ms) / maxAbs) * 50)}%`, [f.ms < 0 ? 'right' : 'left']: '50%' }} />
            </span>{' '}
            <b>{textoDesvio(f.ms)}</b> <span className="muted small">({f.ataques} ataques)</span>
          </li>
        ))}
      </ul>
      {r.tendencia !== null && Math.abs(r.tendencia) > TOLERANCIA_MS / 2 && (
        <p role="status">
          <b>{r.tendencia > 0 ? 'Te vas atrasando' : 'Te vas apurando'}</b> de coro en coro (unos {Math.round(Math.abs(r.tendencia))} ms por coro).
        </p>
      )}
      {peores.length > 0 ? (
        <>
          <p className="muted small">Compases donde más te corrés:</p>
          <ul>
            {peores.map((f) => (
              <li key={f.clave}>
                Compás {f.clave + 1}: <b>{textoDesvio(f.ms)}</b>{' '}
                {onLoop && <button onClick={() => onLoop(f.clave)} aria-label={`Tocar el compás ${f.clave + 1} en loop`}>Loop</button>}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p role="status">Tocaste parejo: ningún compás se corre más de {TOLERANCIA_MS} ms respecto del resto.</p>
      )}
    </section>
  );
}
