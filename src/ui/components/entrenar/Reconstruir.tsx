import { useMemo, useState } from 'react';
import { partesDeTema } from '../../../content/fichaJam';
import { anotarForma, claveParte, type Formas, paleta, parteQueToca, partesForma, RECORDADA } from '../../../content/reconstruir';
import { dayNum } from '../../../state/progress';
import { usePersistent } from '../../../state/storage';
import { parseChart } from '../../../theory/chart';
import { type Chord, chordSymbol } from '../../../theory/chords';
import type { TemaEntrenar } from '../../pages/Entrenar';
import { ChordText } from '../ChordInfo';

const cuando = (d: number) => (d <= 0 ? 'toca hoy' : d === 1 ? 'vuelve mañana' : `vuelve en ${d} días`);

/** Completar los acordes de una parte del tema sin mirar la grilla. No hace falta la trompeta. */
export function Reconstruir({ temas, tema = '' }: { temas: TemaEntrenar[]; tema?: string }) {
  const [formas, setFormas] = usePersistent<Formas>('formas', {});
  const hoy = dayNum();
  const [id, setId] = useState(() => (temas.some((t) => t.id === tema) ? tema : (temas[0]?.id ?? '')));
  const t = temas.find((x) => x.id === id);
  const partes = useMemo(() => (t ? partesForma(parseChart(t.prog.chart), partesDeTema(t.prog)) : []), [t]);
  const [k, setK] = useState<number | null>(null);
  const [colores, setColores] = useState<Chord[]>([]);
  /** Errores por casilla ya contestada, y los de la que se está contestando. */
  const [hechas, setHechas] = useState<number[]>([]);
  const [errores, setErrores] = useState<string[]>([]);

  if (!temas.length) return <section className="card"><h2>Reconstruir la forma</h2><p>Primero cargá un tema en <a href="#/repertorio?cargar=1">Temas</a>.</p></section>;

  const abrir = (i: number) => {
    setK(i);
    setColores(paleta(partes[i]));
    setHechas([]);
    setErrores([]);
  };
  const p = k === null ? null : partes[k];
  const fin = !!p && hechas.length >= p.casillas.length;
  const pct = p && fin ? Math.round((100 * hechas.filter((e) => e === 0).length) / p.casillas.length) : 0;
  const elegir = (c: Chord) => {
    if (!p || fin) return;
    const va = p.casillas[hechas.length];
    if (chordSymbol(va.chord) !== chordSymbol(c)) {
      setErrores((e) => [...e, chordSymbol(c)]);
      return;
    }
    const h = [...hechas, errores.length];
    setHechas(h);
    setErrores([]);
    if (h.length === p.casillas.length) setFormas((f) => anotarForma(f, id, claveParte(p), Math.round((100 * h.filter((e) => e === 0).length) / h.length), hoy));
  };
  const toca = parteQueToca(formas, id, partes, hoy);
  const compases = p ? [...new Set(p.casillas.map((c) => c.bar))] : [];
  return (
    <section className="card">
      <h2>Reconstruir la forma</h2>
      {!p && (
        <>
          <p className="muted small">Completá los acordes de una parte, de memoria. Cuando sale, vuelve a pedirla cada vez más espaciada: así es como queda.</p>
          <label>
            Tema
            <select value={id} onChange={(e) => setId(e.target.value)}>{temas.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </label>
          <ul className="partesForma">
            {partes.map((x, i) => {
              const f = formas[id]?.[claveParte(x)];
              return (
                <li key={claveParte(x)}>
                  <button className={toca === i ? 'primary' : ''} onClick={() => abrir(i)}>{x.nombre} · compases {x.desde + 1} a {x.hasta + 1}</button>
                  <small className="muted">{f ? cuando(f.d + f.i - hoy) : 'sin probar'}</small>
                </li>
              );
            })}
          </ul>
          {toca === null && <p role="status">Por hoy este tema está. Volvé otro día.</p>}
        </>
      )}
      {p && (
        <>
          <p className="muted small">{t!.name} · {p.nombre}</p>
          <ol className="formaGrilla" aria-label="Compases">
            {compases.map((b) => (
              <li key={b}>
                <small className="muted">{b + 1}</small>
                {p.casillas.map((c, i) => (c.bar !== b ? null : (
                  <span key={i} className={i < hechas.length ? (hechas[i] ? 'mal' : 'bien') : i === hechas.length ? 'va' : 'tapado'}>
                    {i < hechas.length ? <ChordText chord={c.chord} /> : '?'}
                  </span>
                )))}
              </li>
            ))}
          </ol>
          {fin ? (
            <>
              <p role="status"><b>{pct} %</b> a la primera. {pct >= RECORDADA ? 'La sabés: vuelve más adelante.' : 'Mañana vuelve. Antes, tocá las fundamentales de esta parte.'}</p>
              <div className="row">
                <button className="primary" onClick={() => setK(null)}>Listo</button>
                <button onClick={() => abrir(k!)}>Otra vez</button>
                <a className="button" href={`#/playalong?p=${encodeURIComponent(id)}&memo=gradual`}>Tocarlo</a>
              </div>
            </>
          ) : (
            <>
              <p role="status">Compás {p.casillas[hechas.length].bar + 1}: ¿qué acorde va?{errores.length > 0 && ' Ése no.'}</p>
              <div className="paletaForma">
                {colores.map((c) => {
                  const s = chordSymbol(c);
                  // después de dos errores se muestra cuál era
                  const era = errores.length >= 2 && s === chordSymbol(p.casillas[hechas.length].chord);
                  return <button key={s} disabled={errores.includes(s)} className={era ? 'primary' : ''} onClick={() => elegir(c)}><ChordText chord={c} /></button>;
                })}
              </div>
              <button onClick={() => setK(null)}>Dejar</button>
            </>
          )}
        </>
      )}
    </section>
  );
}
