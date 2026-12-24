import type { Avance } from '../../content/repertorio';
import { cuantosLogrados, RETOS } from '../../content/retosSolo';
import { useReading } from '../hooks';

/**
 * Los retos de solo de un tema de Mi repertorio: cuáles ya salieron (con el mejor tempo y la tonalidad) y un enlace para practicar cada uno
 * en el Play-along. Se anotan solos al evaluar una toma; no cambian los siete pasos.
 */
export function RetosTema({ id, name, avance }: { id: string; name: string; avance: Avance | undefined }) {
  const { keyLabel } = useReading();
  const retos = avance?.retos ?? {};
  return (
    <details className="retos-tema">
      <summary>Retos de solo: {cuantosLogrados(retos)} de {RETOS.length}</summary>
      <p className="muted small">
        Se anotan al evaluar una toma de la forma entera en el Play-along. No cambian los siete pasos: miden cómo improvisás sobre este tema.
      </p>
      <ul className="retos-filas">
        {RETOS.map((r) => {
          const h = retos[r.id];
          return (
            <li key={r.id}>
              <span>
                <span aria-hidden="true">{h ? '✓' : '○'}</span> {r.titulo}
                {h && (
                  <small className="muted">
                    Logrado{h.bpm !== undefined && ` a ${h.bpm} bpm`}{h.key && ` en ${keyLabel(h.key)}`}
                  </small>
                )}
              </span>
              <a className="button" href={`#/playalong?p=${encodeURIComponent(id)}&reto=${r.id}`} aria-label={`${h ? 'Repetir' : 'Practicar'} «${r.titulo}» en ${name}`}>
                {h ? 'Repetir' : 'Practicar'}
              </a>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
