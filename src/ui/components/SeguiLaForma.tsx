import { type LargoSilencio, LARGOS_SILENCIO } from '../../audio/arreglo';
import { Plegable } from './Plegable';

/** «Seguí la forma»: la banda se calla por sorpresa y vos seguís; cuando vuelve, se sabe si llegaste con ella. */
export function SeguiLaForma({ largo, onLargo, corta }: { largo: LargoSilencio | null; onLargo: (l: LargoSilencio | null) => void; /** La forma o el tramo no da para callar a la banda. */ corta: boolean }) {
  return (
    <Plegable titulo="Seguí la forma">
      <p className="muted small">
        La banda se calla sin avisar y vos seguís contando y tocando. Cuando vuelve, tenés que estar en el mismo compás que ella. La primera vuelta va entera; después se calla más o menos una vez cada dieciséis compases, siempre en otro lugar.
      </p>
      {corta && <p>Este tramo es muy corto: sacá el loop o elegí un tema de ocho compases o más.</p>}
      <div className="row" role="group" aria-label="Cuánto se calla la banda">
        <button className={largo === null ? 'on' : ''} aria-pressed={largo === null} onClick={() => onLargo(null)}>No se calla</button>
        {LARGOS_SILENCIO.map((l) => <button key={l.id} className={largo === l.id ? 'on' : ''} aria-pressed={largo === l.id} onClick={() => onLargo(l.id)}>{l.nombre}</button>)}
      </div>
      {largo && <p className="small">Dale play. Empezá tocando sólo la fundamental de cada compás; cuando no te pierdas, improvisá. Si volvés corrido, no pares: escuchá el bajo y reenganchá.</p>}
    </Plegable>
  );
}
