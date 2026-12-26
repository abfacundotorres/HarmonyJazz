import { useState } from 'react';
import { dejarEn, deTrabajo, type Item, MAX_NOTA, type Meta, tempoDe } from '../../content/meta';
import { rearmar, type SesionGuiada, terminada, vigente } from '../../content/sesion';
import { dayNum } from '../../state/progress';
import { useMeta, useRoute } from '../hooks';
import { useAnotar, useItemsSesion, useMoverSesion, useSesion } from '../sesionGuiada';
import { Versiones } from './MetaSesion';

/** Arriba de cada pantalla mientras dura la sesión: qué toca ahora, anotar cómo salió y pasar al que sigue. */
export function SesionEnCurso() {
  const [{ sesion }] = useSesion();
  const [{ meta }] = useMeta();
  const s = vigente(sesion, dayNum(), Date.now());
  if (!s || s.pausa || terminada(s) || !meta) return null;
  return <Paso key={s.i} s={s} item={s.items[s.i]} meta={meta} />;
}

function Paso({ s, item, meta }: { s: SesionGuiada; item: Item; meta: Meta }) {
  const { query } = useRoute();
  const { ir, dejar } = useMoverSesion();
  const [, setGuardada] = useMeta();
  const anotar = useAnotar(s.dia);
  const frescos = useItemsSesion(meta, s.largo, false, s.dia);
  const aca = query.get('paso') === String(s.i);
  const ultimo = s.i === s.items.length - 1;
  const seguir = () => {
    anotar.abrir(item);
    ir(item.tipo === 'cargar' ? rearmar(s, frescos) : s, s.i + 1);
  };
  const y = (f: () => unknown) => () => { f(); ir(s, s.i + 1); };
  const paso = item.paso !== undefined;
  const [notaAlLlegar] = useState(() => (item.tema && meta.donde?.[item.tema]?.nota) || '');
  // al tempo con que se llega: moverlo ahora no cambia el aviso
  const [bpm] = useState(() => (item.tema && item.tipo === 'paso' && paso ? tempoDe(meta, item.tema, item.paso!) : null));
  const propio = item.tipo === 'frio' || item.tipo === 'escuchar';
  return (
    <section className="card sesionbar" aria-label="Sesión en curso">
      <div className="sesionbar-pie">
        <span className="lbl">Paso {s.i + 1} de {s.items.length}</span>
        {s.i > 0 && <button onClick={() => ir(s, s.i - 1)}>← Anterior</button>}
        <button onClick={() => dejar(s)}>Dejar por ahora</button>
      </div>
      <h2 className="h3like">{item.titulo}</h2>
      <p className="small">{item.que}</p>
      {bpm && <p className="small">Seguís en {bpm} bpm, donde lo dejaste.</p>}
      {item.tipo === 'escuchar' && item.actual && <Versiones titulo={item.actual} meta={meta} setMeta={(f) => setGuardada((g) => (g.meta ? { meta: f(g.meta) } : g))} />}
      <div className="row">
        {!aca && item.href && <button className="primary" onClick={() => ir(s, s.i)}>Ir al paso</button>}
        {item.tipo === 'frio' && (
          <>
            <button onClick={y(() => anotar.frio(item, true))}>Me salió</button>
            <button onClick={y(() => anotar.frio(item, false))}>Me perdí</button>
          </>
        )}
        {item.tipo === 'escuchar' && <button className="primary" onClick={y(() => anotar.escuche(item))}>Ya la escuché</button>}
        {paso && <button onClick={y(() => anotar.pasoListo(item))}>Ya me sale</button>}
        <button className={aca && !propio ? 'primary' : ''} onClick={seguir}>{propio ? 'Saltar' : ultimo ? 'Terminar' : 'Siguiente'}</button>
      </div>
      {deTrabajo(item) && (
        <details className="sesionbar-nota" open={!!notaAlLlegar}>
          <summary>Anotar algo para la próxima</summary>
          <label className="small">
            Qué quedó para la próxima
            <input type="text" value={meta.donde?.[item.tema!]?.nota ?? ''} maxLength={MAX_NOTA} placeholder="Ej.: el puente se me va" onChange={(e) => { const nota = e.target.value; setGuardada((g) => (g.meta ? { meta: dejarEn(g.meta, item.tema!, { nota }, s.dia) } : g)); }} />
          </label>
        </details>
      )}
    </section>
  );
}
