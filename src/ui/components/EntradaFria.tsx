import { useState } from 'react';
import { entradaFria } from '../../content/entradaFria';
import { rangoCompases } from '../../content/mapaArmonico';

/** «Entrada sorpresa»: te manda a arrancar el tema desde un compás al azar (con la cuenta previa del Play-along). */
export function EntradaFria({ compases, partes, onEntrada }: { compases: number; partes: number[]; onEntrada: (desde: number, hasta: number) => void }) {
  const [actual, setActual] = useState<[number, number] | null>(null);
  const [cuantas, setCuantas] = useState(0);
  if (compases < 2) return null;
  const sortear = () => {
    const e = entradaFria(compases, partes, actual ? actual[0] : null);
    if (!e) return;
    setActual([e.desde, e.hasta]);
    setCuantas((n) => n + 1);
    onEntrada(e.desde, e.hasta);
  };
  return (
    <div className="row">
      <button onClick={sortear}>🎲 Entrada sorpresa</button>
      {actual && (
        <span className="muted small" role="status">
          Entrá en el compás {actual[0] + 1} ({rangoCompases(actual[0], actual[1])}) · {cuantas} {cuantas === 1 ? 'entrada' : 'entradas'}
        </span>
      )}
    </div>
  );
}
