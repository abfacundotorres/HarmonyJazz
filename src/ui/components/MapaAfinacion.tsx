import { useMemo } from 'react';
import { consejoNota, CORRIDA, general, mapaAfinacion, MINIMO_NOTAS } from '../../content/afinacion';
import type { LongNote } from '../../state/longnotes';
import { midiName } from '../../theory/notes';
import { useReading } from '../hooks';
import { Plegable } from './Plegable';

/** Cuántos días para atrás se miran: la afinación cambia con la boquilla, la bomba y la embocadura. */
const DIAS = 90;
const TOPE = 30;
const signo = (x: number) => `${x > 0 ? '+' : ''}${Math.round(x)}`;

/** Hacia qué lado se corre cada nota, según las notas largas guardadas, y qué hacer con las que se repiten. */
export function MapaAfinacion({ rows, abierta }: { rows: readonly LongNote[]; abierta: boolean }) {
  const { view } = useReading();
  const mapa = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - DIAS);
    return mapaAfinacion(rows, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, [rows]);
  const g = general(mapa);
  const nombre = (m: number) => midiName(m + (view === 'Bb' ? 2 : 0));
  const consejos = mapa.flatMap((x) => {
    const c = consejoNota(x, g);
    return c ? [{ x, c }] : [];
  });
  return (
    <Plegable titulo="Mapa de afinación" abierta={abierta}>
      {mapa.length === 0 ? (
        <p className="muted small">Se arma con tus notas largas: hacen falta al menos {MINIMO_NOTAS} de una misma nota. Recorré el registro de a semitonos y volvé.</p>
      ) : (
        <>
          <p className="muted small">Desvío medio de cada nota en los últimos {DIAS} días, en cents. Hasta {CORRIDA} para cada lado es normal.</p>
          {g !== 0 && <p role="status">En general tocás <b>{Math.abs(Math.round(g))} cents {g > 0 ? 'alto' : 'bajo'}</b>: {g > 0 ? 'sacá' : 'poné'} un poco la bomba general antes de corregir nota por nota.</p>}
          {consejos.length > 0 && <ul className="small">{consejos.map(({ x, c }) => <li key={x.midi}><b>{nombre(x.midi)}</b>: {c}</li>)}</ul>}
          {consejos.length === 0 && g === 0 && <p role="status">Ninguna nota se corre más de lo normal.</p>}
          <table className="results mapaAf">
            <thead><tr><th scope="col">Nota</th><th scope="col">Desvío</th><th scope="col"><span className="sr">Baja o alta</span></th><th scope="col">Veces</th></tr></thead>
            <tbody>
              {[...mapa].reverse().map((x) => {
                const ancho = (Math.min(TOPE, Math.abs(x.desvio)) / TOPE) * 50;
                return (
                  <tr key={x.midi}>
                    <th scope="row">{nombre(x.midi)}</th>
                    <td>{signo(x.desvio)}</td>
                    <td className="barraAf" aria-hidden="true"><i className={Math.abs(x.desvio) < CORRIDA ? 'bien' : ''} style={{ width: `${ancho}%`, left: x.desvio < 0 ? `${50 - ancho}%` : '50%' }} /></td>
                    <td>{x.n}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </Plegable>
  );
}
