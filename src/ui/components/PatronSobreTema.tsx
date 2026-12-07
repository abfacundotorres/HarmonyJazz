import { useMemo } from 'react';
import { admiteEjercicios, EJERCICIOS_TEMA, ejercicioTemaById } from '../../content/ejerciciosTema';
import { parseChart } from '../../theory/chart';
import { progresionDeTema } from '../progresionDeTema';
import { usePersistentLibrary, useTemaEstudio } from '../hooks';
import { Ejercicio } from './TemaEjercicios';

/**
 * «Para tocar encima»: se elige el patrón (tríadas, tríada + 1, 1-2-3-5, arpegios…) y la app lo arma sobre los acordes del tema
 * en estudio, con partitura, play-along y la marca de cuántas tonalidades lo hiciste. La elección queda guardada.
 */
export function PatronSobreTema() {
  const [estudio, setEstudio] = useTemaEstudio();
  const [lib] = usePersistentLibrary();
  const prog = useMemo(() => (estudio.id ? progresionDeTema(estudio.id, lib) : null), [estudio.id, lib]);
  const base = useMemo(() => {
    if (!prog) return null;
    try {
      return parseChart(prog.chart);
    } catch {
      return null;
    }
  }, [prog]);
  const patron = estudio.patron && ejercicioTemaById(estudio.patron) ? estudio.patron : '';

  return (
    <section className="card patron-tema" id="patron" aria-label="Para tocar encima">
      <h2 className="h3like">Para tocar encima</h2>
      {!prog || !base ? (
        <p className="muted small">Este tema todavía no tiene un cifrado que se pueda armar: cargalo en el play-along (Mi colección o Mis temas) y vuelve acá.</p>
      ) : !admiteEjercicios(base) ? (
        <p className="muted small">Los patrones armados son de 4/4: este tema es de {base.meter}, así que no se ofrecen.</p>
      ) : (
        <>
          <label className="patron-elegir">
            <span className="lbl">Qué tocar encima del tema</span>
            <select value={patron} onChange={(e) => setEstudio((t) => ({ ...t, patron: e.target.value || undefined }))}>
              <option value="">Elegí un patrón…</option>
              {EJERCICIOS_TEMA.map((e) => (
                <option key={e.id} value={e.id}>{e.titulo}</option>
              ))}
            </select>
          </label>
          {patron ? <Ejercicio key={`${prog.id}:${patron}`} prog={prog} exId={patron} /> : <p className="muted small">Elegí qué querés tocar sobre los acordes del tema: la app arma la línea, la escribe en la partitura y la toca con el acompañamiento.</p>}
        </>
      )}
    </section>
  );
}
