import { consejoDe, diagnosticar, tituloReto } from '../../content/diagnostico';
import { useSolos } from '../hooks';
import { Plegable } from './Plegable';

/** «Tu solo en números»: con las tomas grabadas en el Play-along, qué aspectos están flojos y cuál conviene practicar primero. */
export function DiagnosticoSolo() {
  const [solos] = useSolos();
  const d = diagnosticar(solos);
  return (
    <Plegable titulo="Tu solo en números">
      {!d ? (
        <p className="muted small">
          Todavía no hay tomas para analizar. En el Play-along, encendé el micrófono (Escucha), tocá «Grabar solo» y tocá un par de chorus: acá vas a ver qué
          aspectos de tu improvisación están firmes y cuáles conviene trabajar.
        </p>
      ) : (
        <>
          <p className="muted small">
            Promedio de tus últimas tomas (de {d.tomas} guardadas). Son números de lo que el micrófono detectó: sirven para elegir qué practicar, no para juzgar cómo tocás.
          </p>
          <table className="results" aria-label="Aspectos de tu solo">
            <thead>
              <tr><th scope="col">Aspecto</th><th scope="col">Tu promedio</th><th scope="col">Esperable</th></tr>
            </thead>
            <tbody>
              {d.filas.map((f) => (
                <tr key={f.aspecto.id}>
                  <th scope="row">{f.estado === 'ok' ? '✓' : '⚠'} {f.aspecto.nombre}</th>
                  <td>{f.promedio} {f.aspecto.unidad}</td>
                  <td>{f.aspecto.maximo !== undefined ? `${f.aspecto.minimo}–${f.aspecto.maximo}` : `${f.aspecto.minimo}+`} {f.aspecto.unidad}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.prioridades.length === 0 ? (
            <p role="status"><b>Todo dentro de lo esperable.</b> Probá los retos más difíciles o un tempo más rápido.</p>
          ) : (
            <>
              <h4>Qué practicar primero</h4>
              <ol>
                {d.prioridades.map((f) => (
                  <li key={f.aspecto.id}>
                    <b>{f.aspecto.nombre}</b> ({f.promedio} {f.aspecto.unidad}). {consejoDe(f)}
                    {f.aspecto.reto && (
                      <>
                        {' '}Reto de solo: <a href={`#/playalong?reto=${f.aspecto.reto}`}>«{tituloReto(f.aspecto.reto)}»</a>.
                      </>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
          {d.tendencia.length > 0 && <p className="muted small">{d.tendencia.join(' ')}</p>}
        </>
      )}
    </Plegable>
  );
}
