import { useMemo, useState } from 'react';
import { escalasEnContexto } from '../../content/escalaContexto';
import { textoCompases } from '../../content/fichaAcordes';
import type { DocLayout } from '../../content/chartDoc';
import type { Chart } from '../../theory/chart';
import { degreeNote, noteName, pc, parseNote, simplify, transposeNote } from '../../theory/notes';
import { SCALES } from '../../theory/scales';
import { ChordText } from './ChordInfo';
import { useReading } from '../hooks';
import { CerrarVentana } from './CerrarVentana';

/**
 * «Escalas según el contexto»: para cada acorde del tema, la escala que más conviene según adónde va y en qué tonalidad está, con el motivo.
 * Se lee en la vista elegida (Si♭ o concierto).
 */
export function EscalaContexto({ chart, layout, keyValue, minor }: { chart: Chart; layout?: DocLayout | null; keyValue: string | null; minor: boolean }) {
  const { iv } = useReading();
  const [open, setOpen] = useState(false);
  const orden = layout && layout.order.length === chart.bars ? layout.order : undefined;
  const lista = useMemo(
    () => (open ? escalasEnContexto(chart, { orden, tonica: keyValue ? { pc: pc(parseNote(keyValue)), menor: minor } : undefined }) : []),
    [open, chart, orden, keyValue, minor],
  );
  const notas = (raiz: Parameters<typeof degreeNote>[0], id: string) =>
    SCALES[id].degrees.map((d) => noteName(simplify(transposeNote(degreeNote(raiz, d), iv)), true)).join(' ');
  return (
    <details className="escala-ctx" open={open} onToggle={(e) => e.target === e.currentTarget && setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Escalas según el contexto</summary>
      <p className="muted small">
        La escala que más conviene en cada acorde depende de adónde va y de la tonalidad. Es una guía por reglas sobre el cifrado (no mira la melodía): casi siempre hay
        más de una opción buena, y por eso va con el motivo y, cuando hay, una alternativa.
      </p>
      <ul className="ficha-lista">
        {lista.map((s, i) => (
          <li key={i} className="ficha-acorde">
            <div className="ficha-cab">
              <span className="sym"><ChordText chord={s.chord} /></span>
              <span className="muted small">{textoCompases(s.compases)}</span>
            </div>
            <div className="facts">
              <div>
                <span className="lbl">{SCALES[s.escala].name}</span>
                {notas(s.chord.root, s.escala)}
              </div>
              <div>
                <span className="lbl">Tensiones</span>
                {s.tensiones}
              </div>
              {s.alternativa && (
                <div>
                  <span className="lbl">También</span>
                  {SCALES[s.alternativa].name}
                </div>
              )}
            </div>
            <p className="muted small">{s.motivo}</p>
          </li>
        ))}
      </ul>
    <CerrarVentana titulo="Escalas según el contexto" />
    </details>
  );
}
