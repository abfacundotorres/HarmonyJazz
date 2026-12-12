import { FRASES_ARBAN } from '../../content/arban';

/** «Técnica del método de Arban»: estudios del método original (1864, dominio público), transcriptos de la fuente. */
export function ArbanEstudios({ activa }: { activa: string | null }) {
  return (
    <section className="card corpus">
      <h2>Técnica del método de Arban</h2>
      <p className="muted">
        Estudios transcriptos del método de Arban (París, 1864; dominio público). Son ejercicios de técnica de verdad, no ideas mías: se tocan en las 12 tonalidades
        y con el tempo que sube de a poco. Se agregan a medida que se verifican contra el original.
      </p>
      <div className="lick-list">
        {FRASES_ARBAN.map((l) => (
          <a key={l.id} href={`#/vocabulario/${l.id}`} className={l.id === activa ? 'on' : ''}>{l.name}</a>
        ))}
      </div>
    </section>
  );
}
