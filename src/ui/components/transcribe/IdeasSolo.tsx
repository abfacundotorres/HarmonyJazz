import { useMemo } from 'react';
import type { Grid } from '../../../transcribe/grid';
import { analizar } from '../../../transcribe/ideas';
import type { DetectedNote } from '../../../transcribe/pitch';
import { fmtTime } from '../../../transcribe/regions';

const pct = (x: number) => `${Math.round(x * 100)} %`;
const num = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const iv = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}`;

/** Ideas melódicas y rítmicas del solo detectado: motivos que vuelven, células rítmicas, densidad, swing y forma de las frases. */
export function IdeasSolo({ notes, grid, nm, onIr }: { notes: DetectedNote[]; grid: Grid | null; nm: (midi: number) => string; onIr: (t: number) => void }) {
  const a = useMemo(() => analizar(notes, grid), [notes, grid]);
  if (!a) return null;
  const maxDens = Math.max(0.001, ...a.densidad.map((d) => d.porSegundo));
  const contornos = ['asciende', 'desciende', 'arco', 'valle', 'plano'] as const;
  return (
    <details className="totune ideas">
      <summary>Ideas del solo</summary>
      <p className="muted small">
        Se calcula con las notas que se ven (la sensibilidad cuenta). Si la detección tiene errores, aparecen motivos falsos o se esconden los reales: revisá primero las notas.
      </p>
      <ul className="small">
        <li>
          {a.notas} notas en {a.frases.length} frase{a.frases.length === 1 ? '' : 's'} · {num(a.porSegundo)} notas por segundo mientras toca · silencio {pct(a.silencio)} del tiempo.
        </li>
        <li>
          Registro: de {nm(a.rango.min)} a {nm(a.rango.max)} (centro en {nm(Math.round(a.rango.mediana))}).
        </li>
        <li>
          Intervalos: {pct(a.pasos.conjuntos)} de a un tono o semitono, {pct(a.pasos.terceras)} terceras y cuartas, {pct(a.pasos.saltos)} saltos mayores.
        </li>
        <li>
          Forma de las frases:{' '}
          {contornos
            .map((c) => [c, a.frases.filter((f) => f.contorno === c).length] as const)
            .filter(([, k]) => k)
            .map(([c, k]) => `${k} ${c === 'arco' ? 'en arco' : c === 'valle' ? 'en valle' : c === 'plano' ? 'quietas' : c === 'asciende' ? 'ascendentes' : 'descendentes'}`)
            .join(', ')}
          .
        </li>
        {a.swing && (
          <li>
            Swing: las corcheas están {num(a.swing.razon)} : 1 (
            {a.swing.razon >= 1.4 ? 'ternario, como en el swing' : a.swing.razon >= 1.15 ? 'un swing suave' : 'casi parejas'}); medido en {a.swing.pares} pares.
          </li>
        )}
        {a.ritmo && (
          <li>
            Ataques: {pct(a.ritmo.enTiempo)} en el tiempo, {pct(a.ritmo.contratiempo)} a contratiempo, {pct(a.ritmo.otro)} en otros lugares (tresillos, semicorcheas, anticipaciones).
          </li>
        )}
        {!grid && <li className="muted">Marcá el tempo y el primer tiempo en «Compases» para ver también ritmo, swing y densidad por compás.</li>}
      </ul>

      <h4>Cuánto toca</h4>
      <div className="dens" role="group" aria-label={`Notas por segundo a lo largo del solo; el máximo es ${num(maxDens)}`}>
        {a.densidad.map((d, i) => (
          <button key={i} className="link" aria-label={`${d.etiqueta}: ${num(d.porSegundo)} notas por segundo`} title={`${d.etiqueta}: ${num(d.porSegundo)} notas por segundo`} onClick={() => onIr(Math.max(0, d.desde))}>
            <span style={{ height: `${Math.max(4, (d.porSegundo / maxDens) * 100)}%` }} />
          </button>
        ))}
      </div>

      <h4>Motivos melódicos que vuelven</h4>
      {a.motivos.length === 0 ? (
        <p className="muted small">No encontré secuencias de al menos 4 notas que se repitan con los mismos intervalos.</p>
      ) : (
        <ul className="small">
          {a.motivos.map((m, i) => (
            <li key={i}>
              <b>{m.intervalos.map(iv).join(' ')}</b> semitonos, {m.apariciones.length} veces:{' '}
              {m.apariciones.map((x, k) => (
                <button key={k} className="link" onClick={() => onIr(x.t)}>
                  {nm(x.midi)} {fmtTime(x.t)}
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}

      {grid && (
        <>
          <h4>Células rítmicas que vuelven</h4>
          {a.celulas.length === 0 ? (
            <p className="muted small">No encontré un ritmo de al menos 4 ataques que se repita 3 veces o más.</p>
          ) : (
            <ul className="small">
              {a.celulas.map((c, i) => (
                <li key={i}>
                  <b>{c.texto}</b> ({c.apariciones.length} veces):{' '}
                  {c.apariciones.map((x, k) => (
                    <button key={k} className="link" onClick={() => onIr(x.t)}>
                      {fmtTime(x.t)}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  );
}
