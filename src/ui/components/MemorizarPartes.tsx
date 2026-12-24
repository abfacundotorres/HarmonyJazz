import { useEffect, useRef, useState } from 'react';
import { rangoCompases } from '../../content/mapaArmonico';
import { caidasEn, type Parte, parteFloja, pasosDeParte, type PasoParte } from '../../content/partes';
import { Plegable } from './Plegable';

/** Vueltas de cada paso antes de pasar solo al siguiente. */
const VUELTAS = 2;

/** «Memorizar por partes»: la parte donde más hizo falta mirar, sola, unida a la anterior y en el tema entero. */
export function MemorizarPartes({ partes, caidas, vuelta, onPaso, onSalir, onSalio }: {
  partes: Parte[];
  /** Compases que suenan donde se miró la grilla o que están marcados como flojos. */
  caidas: number[];
  /** Vuelta que suena (−1 si no suena). */
  vuelta: number;
  onPaso: (p: PasoParte) => void;
  onSalir: () => void;
  /** La parte salió: se olvidan sus caídas. */
  onSalio: (p: Parte) => void;
}) {
  const [cual, setCual] = useState<number | null>(null);
  const [idx, setIdx] = useState(0);
  const listo = useRef(false);
  const pasos = cual === null ? [] : pasosDeParte(partes, cual);
  const ultimo = pasos.length - 1;

  // al completar las vueltas pasa al siguiente; el motor reinicia la cuenta al cambiar el tramo
  useEffect(() => {
    if (cual === null) return;
    if (vuelta < VUELTAS) {
      listo.current = true;
      return;
    }
    if (!listo.current || idx >= ultimo) return;
    ir(cual, idx + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelta]);

  const ir = (k: number, i: number) => {
    listo.current = false;
    setCual(k);
    setIdx(i);
    onPaso(pasosDeParte(partes, k)[i]);
  };
  const salir = () => { setCual(null); setIdx(0); onSalir(); };
  if (partes.length < 2) return null;
  const floja = parteFloja(partes, caidas);
  const p = cual === null ? null : partes[cual];
  const paso = pasos[idx];
  return (
    <Plegable titulo="Memorizar por partes">
      {!p || !paso ? (
        <>
          <p className="muted small">Tocá el tema sin la grilla. Cuando te pierdas, tocá «Mirar» (👁 en el atril): queda anotado dónde fue, y acá trabajás esa parte y su unión con la anterior.</p>
          {floja !== null && (
            <>
              <p>Donde más te perdés: <b>{partes[floja].nombre}</b> ({caidasEn(partes[floja], caidas)} {caidasEn(partes[floja], caidas) === 1 ? 'marca' : 'marcas'}).</p>
              <p><button className="primary" onClick={() => ir(floja, 0)}>Trabajar esa parte</button></p>
            </>
          )}
          <div className="row" role="group" aria-label="Elegir una parte">
            {partes.map((x, k) => <button key={x.desde} onClick={() => ir(k, 0)}>{x.nombre}</button>)}
          </div>
        </>
      ) : (
        <>
          <p role="status"><b>{p.nombre} · {idx + 1} de {pasos.length}</b>: {rangoCompases(paso.tramo[0], paso.tramo[1])}. {paso.texto}</p>
          <p className="muted small">{idx < ultimo ? `Dale play: a las ${VUELTAS} vueltas pasa sola a lo que sigue.` : 'Es el último paso.'}</p>
          <div className="row">
            <button disabled={idx === 0} onClick={() => ir(cual!, idx - 1)}>← Anterior</button>
            <button disabled={idx >= ultimo} onClick={() => ir(cual!, idx + 1)}>Siguiente →</button>
            <button onClick={salir}>Dejar esta parte</button>
          </div>
          {idx >= ultimo && (
            <div className="row">
              <button className="primary" onClick={() => { onSalio(p); salir(); }}>Me salió sin mirar</button>
              <button onClick={() => ir(cual!, 0)}>Repetirla desde el principio</button>
            </div>
          )}
        </>
      )}
    </Plegable>
  );
}
