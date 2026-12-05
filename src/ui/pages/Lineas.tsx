import { useMemo } from 'react';
import { estadoPasos, proximoPaso, TONALIDADES_FIRMES, type EstadoPaso } from '../../content/lineas';
import { localizeNotes } from '../../exercises/localize';
import { KEY_ORDER } from '../../state/progress';
import { EjercicioPorAcorde } from '../components/EjercicioPorAcorde';
import { useMastery, useReading } from '../hooks';

const ROTULO: Record<EstadoPaso, string> = { nuevo: 'Por empezar', 'en-curso': 'En curso', firme: 'Firme' };

/** El camino de líneas: de la tríada de cada acorde a los pares de tríadas, con lo marcado por tonalidad en cada paso. */
export function Lineas() {
  const [mastery] = useMastery();
  const { keyLabel, iv } = useReading();
  const loc = (t: string) => localizeNotes(t, 'C', 'C', iv);
  const pasos = useMemo(() => estadoPasos(mastery), [mastery]);
  const sig = proximoPaso(pasos);
  return (
    <div className="page lineas">
      <section className="card">
        <h2>Camino de líneas</h2>
        <p className="muted">
          De la tríada de cada acorde a los pares de tríadas: cada paso se apoya en el anterior. En cada uno practicás por las doce tonalidades y marcás «Salió limpio» cuando sale limpia a tempo.
          Un paso queda firme con {TONALIDADES_FIRMES} tonalidades marcadas. El orden es una sugerencia: podés abrir cualquier lección cuando quieras.
        </p>
        {sig ? (
          <p>
            <b>Para seguir:</b> paso {sig.numero}, {sig.titulo}.{' '}
            <a className="button primary" href={`#/lecciones/${sig.lesson}${sig.siguiente ? `?k=${sig.siguiente.key}&ex=${sig.siguiente.ex}` : ''}`}>
              {sig.estado === 'nuevo' ? 'Empezar' : 'Seguir'} →
            </a>
          </p>
        ) : (
          <p><b>Completaste el camino.</b> Repasá las tonalidades que peor salen desde Progreso.</p>
        )}
      </section>

      <ol className="pasos">
        {pasos.map((p) => (
          <li key={p.lesson} className={`card paso ${p.estado}${sig?.lesson === p.lesson ? ' actual' : ''}`}>
            <header>
              <span className="num">{p.numero}</span>
              <h3>{p.titulo}</h3>
              <span className="estado" data-estado={p.estado}>{ROTULO[p.estado]}</span>
            </header>
            <p>{loc(p.que)}</p>
            <p className="muted small">{loc(p.porque)}</p>
            <div className="claves" role="group" aria-label={`Tonalidades marcadas en ${p.titulo}: ${p.marcadas} de 12`}>
              {KEY_ORDER.map((k) => (
                <span key={k} className={p.claves[k] ? 'on' : ''} title={`${keyLabel(k)}: ${p.claves[k] ? 'marcada' : 'sin marcar'}`}>{keyLabel(k)}</span>
              ))}
            </div>
            <p className="muted small">
              {p.marcadas} de 12 tonalidades{p.recorridos > 0 ? ` · ${p.recorridos} ${p.recorridos === 1 ? 'ejercicio por las doce' : 'ejercicios por las doce'} marcado${p.recorridos === 1 ? '' : 's'}` : ''}
            </p>
            <p>
              <a className="button" href={`#/lecciones/${p.lesson}${p.siguiente ? `?k=${p.siguiente.key}&ex=${p.siguiente.ex}` : ''}`}>
                {p.estado === 'nuevo' ? 'Abrir la lección' : p.estado === 'firme' ? 'Repasar' : 'Seguir'} →
              </a>
            </p>
          </li>
        ))}
      </ol>

      <EjercicioPorAcorde />
    </div>
  );
}
