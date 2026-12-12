import { CADENCIAS, citaInfo, FRASES_CITADAS_LICKS } from '../../content/frasesCitadas';

/** «Frases reales en contexto»: citas cortas de solos del Weimar Jazz Database sobre cadencias típicas, con su cifrado. */
export function FrasesCitadas({ activa }: { activa: string | null }) {
  return (
    <section className="card corpus">
      <h2>Frases reales en contexto</h2>
      <p className="muted">
        Frases de solos grabados (Miles Davis, Clifford Brown, Fats Navarro, Woody Shaw, Wynton Marsalis, Chet Baker…) transcriptas en el Weimar Jazz Database,
        tocadas sobre un ii–V, un ii–V–I o una cadena de dominantes. Cada una trae el cifrado que tenía el solo en ese lugar. Abrila, tocala con el acompañamiento y llevala
        a otras tonalidades.
      </p>
      <p className="muted small">
        Son citas cortas de solos de intérpretes, tomadas del Weimar Jazz Database 2.1 (Jazzomat Research Project, licencia ODbL 1.0) con fines de estudio; el crédito de cada una
        está en su ficha. Las de trompeta y corneta van primero.
      </p>
      {CADENCIAS.map((c) => {
        const items = FRASES_CITADAS_LICKS.filter((l) => citaInfo(l.id)?.kind === c.id);
        if (!items.length) return null;
        return (
          <div key={c.id} className="lickgroup">
            <h3>{c.titulo}</h3>
            <p className="muted small">{c.ayuda}</p>
            <div className="lick-list">
              {items.map((l) => {
                const i = citaInfo(l.id)!;
                return (
                  <a key={l.id} href={`#/vocabulario/${l.id}`} className={l.id === activa ? 'on' : ''} title={`${i.perf} · ${i.inst}`}>
                    {i.perf} <span className="muted small">({i.inst}, {i.notes} notas)</span>
                  </a>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
