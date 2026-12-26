import { useState } from 'react';
import { type Chequeo, DIAS_CHEQUEO, type Entrenar, PRUEBAS, type Prueba, sumarChequeo } from '../../../content/entrenar';
import { dayNum } from '../../../state/progress';
import { usePersistent } from '../../../state/storage';
import type { Trompeta } from '../../useTrompeta';
import { Eco } from './Eco';
import { LecturaVista } from './LecturaVista';
import { PulsoPropio } from './PulsoPropio';
import { Reflejos } from './Reflejos';

const PANTALLA = { eco: Eco, reflejos: Reflejos, lectura: LecturaVista, pulso: PulsoPropio };
const fecha = (d: number) => new Date(d * 86400000).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', year: '2-digit', timeZone: 'UTC' });

/** Las cuatro pruebas, siempre al mismo nivel, una vez por mes. */
export function ChequeoMensual({ trompeta }: { trompeta: Trompeta }) {
  const [e, setE] = usePersistent<Entrenar>('entrenar', {});
  const [i, setI] = useState<number | null>(null);
  const [van, setVan] = useState<Partial<Record<Prueba, number>>>({});
  const lista = e.chequeos ?? [];
  const terminar = () => {
    if (Object.keys(van).length) setE((g) => sumarChequeo(g, { d: dayNum(), ...van } as Chequeo));
    setI(null);
  };
  if (i !== null) {
    const [id] = PRUEBAS[i];
    const P = PANTALLA[id];
    const ultima = i === PRUEBAS.length - 1;
    return (
      <>
        <p className="muted small">Chequeo · prueba {i + 1} de {PRUEBAS.length}</p>
        <P key={id} trompeta={trompeta} prueba onFin={(pct) => setVan((x) => ({ ...x, [id]: pct }))} />
        <div className="row">
          <button className={van[id] !== undefined ? 'primary grande' : ''} onClick={() => (ultima ? terminar() : setI(i + 1))}>{van[id] === undefined ? 'Saltar esta prueba' : ultima ? 'Ver el resultado' : 'Siguiente prueba'}</button>
          {!ultima && <button onClick={() => setI(null)}>Dejar el chequeo</button>}
        </div>
      </>
    );
  }
  const [antes, ultimo] = [lista[lista.length - 2], lista[lista.length - 1]];
  const falta = ultimo ? ultimo.d + DIAS_CHEQUEO - dayNum() : 0;
  return (
    <section className="card">
      <h2>Chequeo mensual</h2>
      <p className="muted small">Cuatro pruebas cortas, unos diez minutos, siempre con la misma dificultad. Hacelo descansado y en el mismo lugar: es para compararte con vos.</p>
      {ultimo && (
        <table className="results">
          <caption className="sr">Resultados de los chequeos</caption>
          <thead><tr><th scope="col">Fecha</th>{PRUEBAS.map(([p, nombre]) => <th scope="col" key={p}>{nombre}</th>)}</tr></thead>
          <tbody>
            {[...lista].reverse().slice(0, 12).map((c) => (
              <tr key={c.d}><th scope="row">{fecha(c.d)}</th>{PRUEBAS.map(([p]) => <td key={p}>{c[p] === undefined ? '—' : `${c[p]} %`}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      {antes && (
        <p role="status">
          {PRUEBAS.flatMap(([p, nombre]) => {
            const dif = (ultimo[p] ?? NaN) - (antes[p] ?? NaN);
            // menos de diez puntos puede ser el día
            return Number.isNaN(dif) || Math.abs(dif) < 10 ? [] : [`${nombre}: ${Math.abs(dif)} puntos ${dif > 0 ? 'más' : 'menos'} que la vez pasada.`];
          }).join(' ') || 'Parecido a la vez pasada: las diferencias son chicas.'}
        </p>
      )}
      <button className="primary grande" onClick={() => { setVan({}); setI(0); }}>Empezar el chequeo</button>
      {falta > 0 && <p className="muted small">El próximo toca en {falta} {falta === 1 ? 'día' : 'días'}, pero podés hacerlo cuando quieras.</p>}
    </section>
  );
}
