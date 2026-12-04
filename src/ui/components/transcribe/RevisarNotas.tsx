import { useMemo, useState } from 'react';
import type { DetectedNote } from '../../../transcribe/pitch';
import { aplicar, estimarTonalidad, revisar, type Sugerencia } from '../../../transcribe/revision';

const MOTIVO: Record<Sugerencia['tipo'], string> = {
  octava: 'está muy lejos de las notas de al lado; una octava más cerca encaja con la línea',
  ruido: 'es cortísima y floja: parece ruido, no una nota tocada',
  union: 'es la misma nota que la anterior con un huequito: probablemente es una sola',
  escala: 'es corta, floja y no pertenece a la tonalidad de la línea (en jazz puede ser un cromatismo a propósito)',
};

/** Revisión de lo detectado con el contexto del propio audio: propone cambios y la persona acepta o descarta cada uno. */
export function RevisarNotas({ notes, nm, onChange }: { notes: DetectedNote[]; nm: (midi: number) => string; onChange: (n: DetectedNote[]) => void }) {
  const [descartadas, setDescartadas] = useState<Set<string>>(() => new Set());
  const { ton, sugs } = useMemo(() => {
    const ton = estimarTonalidad(notes);
    return { ton, sugs: revisar(notes, ton).filter((s) => !descartadas.has(s.clave)) };
  }, [notes, descartadas]);
  const dice = (s: Sugerencia) => {
    const n = notes[s.indice];
    const t = `${n.start.toFixed(1).replace('.', ',')} s`;
    if (s.tipo === 'octava' || s.tipo === 'escala') return `${t}: ${nm(n.midi)} → ${nm(s.midi!)}. Esta nota ${MOTIVO[s.tipo]}.`;
    return `${t}: ${s.tipo === 'ruido' ? `quitar ${nm(n.midi)}` : `unir ${nm(n.midi)} con la anterior`}. Esta nota ${MOTIVO[s.tipo]}.`;
  };
  const nombres = ton?.tonicas.map((t) => `${nm(60 + t).replace(/\d+$/, '')} mayor (o su relativa menor)`).join(' / ');
  return (
    <details className="totune">
      <summary>Revisar con la tonalidad{sugs.length ? ` (${sugs.length} sugerencia${sugs.length === 1 ? '' : 's'})` : ''}</summary>
      <p className="muted small">
        {ton ? `La línea parece estar en ${nombres}.` : 'No se pudo estimar una tonalidad clara (pocas notas o muy cromáticas): sólo se revisan octavas, ruido y repeticiones.'} Son
        sugerencias: no se cambia nada sin tu OK.
      </p>
      {sugs.length === 0 ? (
        <p role="status">No encontré nada para corregir.</p>
      ) : (
        <>
          <ul className="sugs">
            {sugs.map((s) => (
              <li key={s.clave}>
                <span>{dice(s)}</span>{' '}
                <button onClick={() => onChange(aplicar(notes, [s]))}>Aplicar</button>{' '}
                <button onClick={() => setDescartadas((d) => new Set(d).add(s.clave))}>Descartar</button>
              </li>
            ))}
          </ul>
          <button onClick={() => onChange(aplicar(notes, sugs))}>Aplicar todas</button>
        </>
      )}
    </details>
  );
}
