import { useMemo, useState } from 'react';
import { type Entrenar, resumenSemana, tocaChequeo } from '../../content/entrenar';
import type { Flojos } from '../../content/flojos';
import type { Meta } from '../../content/meta';
import type { Caidas } from '../../content/partes';
import type { Repertorio } from '../../content/repertorio';
import { revisar, tocaRevisar } from '../../content/semana';
import { usePersistent } from '../../state/storage';

/** La revisión de la semana: se abre sola cada siete días y el resto del tiempo queda plegada. */
export function MiSemana({ meta, rep, tunes, hoy, onVista }: { meta: Meta; rep: Repertorio; tunes: readonly { id: string; name: string }[]; hoy: number; onVista: () => void }) {
  const [caidas] = usePersistent<Caidas>('caidas', {});
  const [flojos] = usePersistent<Flojos>('flojos', {});
  const [entrenado] = usePersistent<Entrenar>('entrenar', {});
  const sem = useMemo(() => resumenSemana(entrenado, hoy), [entrenado, hoy]);
  const toca = tocaRevisar(meta, hoy);
  const [abierta, setAbierta] = useState(toca);
  const r = useMemo(() => revisar(meta, rep, tunes, hoy, { caidas, flojos }), [meta, rep, tunes, hoy, caidas, flojos]);
  return (
    <details className="meta-lista" open={abierta} onToggle={(e) => setAbierta((e.target as HTMLDetailsElement).open)}>
      <summary>Mi semana</summary>
      <p className="small">
        {r.dias > 0 && <>En los últimos siete días tocaste {r.dias === 1 ? 'uno' : r.dias}. </>}
        {r.avances.map((a) => `${a.titulo}: lograste ${a.pasos.join(', ')}.`).join(' ')}
      </p>
      {r.trabado && <p className="small"><b>{r.trabado.titulo}</b> lleva {r.trabado.dias} días de práctica en «{r.trabado.paso}».</p>}
      {sem && <p className="small">Entrenaste: {sem}.</p>}
      <p>{r.consejo}</p>
      <div className="row">
        {r.href && r.href !== '#/hoy' && <a className="button" href={r.href}>Trabajar esto</a>}
        {!!entrenado.hist?.length && tocaChequeo(entrenado, hoy) && <a className="button" href="#/entrenar?que=chequeo">Hacer el chequeo del mes</a>}
        {toca && <button onClick={() => { onVista(); setAbierta(false); }}>Listo</button>}
      </div>
    </details>
  );
}
