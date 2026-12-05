import { useMemo } from 'react';
import type { AcordesGuardados } from '../../../transcribe/audioStore';
import { funciones, tramosDeAcordes } from '../../../transcribe/funciones';
import type { Grid } from '../../../transcribe/grid';
import type { DetectedNote } from '../../../transcribe/pitch';
import { fmtTime } from '../../../transcribe/regions';

const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Qué hace cada nota detectada sobre los acordes del audio (los de «Acordes del audio», ya corregidos). */
export function NotasSobreAcordes({ notes, grid, acordes, nm, onIr }: { notes: DetectedNote[]; grid: Grid | null; acordes: AcordesGuardados | null; nm: (midi: number) => string; onIr: (t: number) => void }) {
  const r = useMemo(() => {
    if (!grid || !acordes || acordes.filas.length === 0) return null;
    const tramos = tramosDeAcordes(acordes.filas, grid, acordes.lectura === 'Bb' ? 2 : 0);
    return funciones(notes, tramos, grid);
  }, [notes, grid, acordes]);
  if (!grid || !acordes || acordes.filas.length === 0) {
    return (
      <details className="totune ideas">
        <summary>Notas sobre los acordes</summary>
        <p className="muted small">Primero detectá los acordes del audio (panel «Acordes del audio») y corregilos: acá se ve qué hace cada nota sobre ellos.</p>
      </details>
    );
  }
  if (!r || r.resumen.analizadas === 0) {
    return (
      <details className="totune ideas">
        <summary>Notas sobre los acordes</summary>
        <p className="muted small">Ninguna de las notas cae en los compases con acordes.</p>
      </details>
    );
  }
  const s = r.resumen;
  return (
    <details className="totune ideas">
      <summary>Notas sobre los acordes</summary>
      <p className="muted small">Depende de que los acordes estén bien: corregilos arriba y esto se recalcula. Las notas se miran en altura real y los grados salen respecto de cada acorde.</p>
      <ul className="small">
        <li>
          {s.analizadas} notas: {pct(s.porRol.chord)} del acorde, {pct(s.porRol.tension)} tensiones, {pct(s.porRol.scale)} de la escala, {pct(s.porRol.chromatic)} cromáticas.
        </li>
        {s.fuerteDelAcorde !== null && (
          <li>
            En tiempos fuertes (1 y 3): {pct(s.fuerteDelAcorde)} son del acorde ({s.fuertes} notas).
          </li>
        )}
        {s.cambios.total > 0 && (
          <li>
            Al cambiar el acorde, {s.cambios.guias} de {s.cambios.total} empiezan en la 3.ª o la 7.ª.
          </li>
        )}
        {s.anticipaciones > 0 && <li>{s.anticipaciones} nota{s.anticipaciones === 1 ? '' : 's'} se adelanta{s.anticipaciones === 1 ? '' : 'n'} al acorde que viene.</li>}
        <li>Grados más usados: {s.grados.map((g) => `${g.grado} (${g.n})`).join(', ')}.</li>
      </ul>
      <ol className="small funciones">
        {r.notas.map((n) => (
          <li key={n.i}>
            <button onClick={() => onIr(n.t)} aria-label={`Ir a ${fmtTime(n.t)}`}>{fmtTime(n.t)}</button>{' '}
            {nm(n.midi)} sobre {n.acorde}: <b>{n.grado}</b>
            {n.guia ? ' (guide tone)' : ''}
            {n.rol === 'tension' ? ' · tensión' : n.rol === 'scale' ? ' · escala' : n.rol === 'chromatic' ? ' · cromática' : ''}
            {n.fuerte ? ' · tiempo fuerte' : ''}
            {n.anticipa ? ' · anticipa' : ''}
          </li>
        ))}
      </ol>
    </details>
  );
}
