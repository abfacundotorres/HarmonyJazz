import { CORPUS } from '../../content/corpusReal';
import { CALIDAD, CELULAS_REALES, FRASES_REALES, ORDEN_CALIDADES } from '../../content/vocabularioReal';

const NOMBRE_Q: Record<string, string> = { maj: 'mayor', min: 'menor', dom: 'dominante', alt: 'dominante alterado', hdim: 'm7♭5', dim: 'disminuido' };

/** «Lo que tocan los maestros»: células y estadísticas sacadas de 435 solos reales (Weimar Jazz Database). */
export function CorpusReal({ activa }: { activa: string | null }) {
  const interp = CORPUS.interpretesTrompeta.map(([n]) => n).slice(0, 8).join(', ');
  return (
    <section className="card corpus">
      <h2>Lo que tocan los maestros</h2>
      <p className="muted">
        Datos reales, no ideas mías: se contaron las notas de {CORPUS.solos} solos transcriptos de grabaciones (Armstrong, Navarro, Gillespie, Miles Davis, Clifford Brown,
        Hubbard, Woody Shaw, Marsalis…), {CORPUS.solosTrompeta} de ellos de trompeta o corneta ({interp}…). Abajo están las células de corcheas que más se repiten
        en cada tipo de acorde: tocalas, llevalas a las 12 tonalidades y fijate en cuáles ya usás sin darte cuenta.
      </p>
      <p className="muted small">
        Fuente: Weimar Jazz Database 2.1 (Jazzomat Research Project, Hochschule für Musik Franz Liszt Weimar), licencia ODbL 1.0.
        Sólo se cuentan corcheas seguidas dentro de un mismo acorde en 4/4. «N solos» = en cuántos solos distintos aparece la célula; no es un ranking de belleza.
      </p>
      {ORDEN_CALIDADES.map((q) => {
        const items = FRASES_REALES.map((l, i) => ({ l, c: CELULAS_REALES[i] })).filter((x) => x.c.q === q);
        if (!items.length) return null;
        return (
          <div key={q} className="lickgroup">
            <h3>{CALIDAD[q].titulo}</h3>
            <div className="lick-list">
              {items.map(({ l, c }) => (
                <a key={l.id} href={`#/vocabulario/${l.id}`} className={l.id === activa ? 'on' : ''} title={`${c.solos} solos, ${c.interpretes} intérpretes`}>
                  {c.largo === 5 ? '5 notas · ' : ''}{c.grados.join('-')} <span className="muted small">({c.solos})</span>
                </a>
              ))}
            </div>
          </div>
        );
      })}

      <details className="corpus-stats">
        <summary>Qué dicen los números (arranque de frases, intervalos, cambios de acorde)</summary>
        <h3>Con qué tamaño de intervalo se mueven (corcheas seguidas)</h3>
        <table className="tabla-sm">
          <thead><tr><th scope="col">Solos</th><th>Repetida</th><th>1–2 semitonos</th><th>3–4</th><th>5–7</th><th>8 o más</th></tr></thead>
          <tbody>
            {([['Todos los solos', CORPUS.intervalos.todos], ['Sólo trompeta', CORPUS.intervalos.trompeta]] as const).map(([n, h]) => (
              <tr key={n}><th scope="row">{n}</th><td>{h['0']} %</td><td>{h['1-2']} %</td><td>{h['3-4']} %</td><td>{h['5-7']} %</td><td>{h['8+']} %</td></tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Más de la mitad de los movimientos son por grado conjunto; los saltos grandes son poco frecuentes. En trompeta, todavía menos.</p>

        <h3>Las frases</h3>
        <p>
          La frase típica tiene unas <strong>{CORPUS.frases.todos.mediana} notas</strong> (la mitad entre {CORPUS.frases.todos.p25} y {CORPUS.frases.todos.p75}); en trompeta,
          {' '}{CORPUS.frases.trompeta.mediana} (entre {CORPUS.frases.trompeta.p25} y {CORPUS.frases.trompeta.p75}).
          Empiezan en un contratiempo (el «y» del tiempo) el {CORPUS.frases.todos.contratiempo} % de las veces ({CORPUS.frases.trompeta.contratiempo} % en trompeta): casi la mitad.
          No hace falta arrancar siempre en el tiempo fuerte.
        </p>

        <h3>A qué nota cae la línea cuando cambia el acorde</h3>
        <p className="muted small">La primera nota del acorde nuevo, cuando entra en el tiempo, según el grado de ese acorde.</p>
        <table className="tabla-sm">
          <thead><tr><th>Acorde nuevo</th><th>Más frecuentes</th></tr></thead>
          <tbody>
            {(['maj', 'min', 'dom', 'hdim', 'alt'] as const).map((q) => {
              const r = (CORPUS.llegada as Record<string, { total: number; grados: readonly (readonly [string, number])[] }>)[q];
              return r ? (
                <tr key={q}>
                  <th scope="row">{NOMBRE_Q[q]} <span className="muted small">({r.total})</span></th>
                  <td>{r.grados.slice(0, 5).map(([g, p]) => `${g} ${p} %`).join(' · ')}</td>
                </tr>
              ) : null;
            })}
          </tbody>
        </table>
        <p className="muted small">
          Sobre un acorde mayor, la línea cae en la 5.ª o la 3.ª en cuatro de cada diez cambios; en el menor, en la ♭3 o la fundamental. Es el apoyo en notas del acorde
          que enseñan los guide tones, ahora medido. La distancia con la última nota del acorde anterior: {CORPUS.saltoEntreAcordes['1']} % por semitono, {CORPUS.saltoEntreAcordes['2']} % por tono,
          {' '}{CORPUS.saltoEntreAcordes['3-4']} % por tercera y {CORPUS.saltoEntreAcordes['5+']} % por un salto mayor.
        </p>
      </details>
    </section>
  );
}
