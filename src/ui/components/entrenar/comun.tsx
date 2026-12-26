import type { Correccion } from '../../../content/corregir';
import { midi as aMidi, midiName, noteName, type Pitch, prettyAcc, simplify, transposePitch } from '../../../theory/notes';
import { useReading } from '../../hooks';
import type { Trompeta } from '../../useTrompeta';

export interface EjercicioProps {
  trompeta: Trompeta;
  /** En el chequeo mensual: nivel fijo, sin repeticiones, y avisa al terminar. */
  prueba?: boolean;
  onFin: (pct: number, nivel?: number) => void;
}

/** Nombres de nota en la lectura elegida. */
export function useNombres() {
  const { iv, view } = useReading();
  return {
    pitch: (p: Pitch) => noteName(simplify(transposePitch(p, iv)), true),
    midi: (m: number) => prettyAcc(midiName(m + (view === 'Bb' ? 2 : 0), false)),
  };
}

/** Cómo salió cada nota. Sin `nombres`, dice hacia dónde corregir pero no qué nota era: hay que encontrarla de oído. */
export function NotaPorNota({ notas, c, nombres }: { notas: readonly { pitch: Pitch }[]; c: Correccion; nombres: boolean }) {
  const n = useNombres();
  return (
    <ol className="porNota" aria-label="Nota por nota">
      {c.notas.map((x, i) => {
        const p = notas[i].pitch;
        const tarde = x.aTiempo === false;
        const bien = x.estado === 'bien' || x.estado === 'octava';
        const dif = x.tocada === undefined ? 0 : aMidi(p) - x.tocada;
        const texto = x.estado === 'falta' ? 'faltó' : x.estado === 'octava' ? 'otra octava' : bien ? (tarde ? 'corrida' : 'bien') : nombres ? `tocaste ${n.midi(x.tocada!)}` : dif > 0 ? 'más aguda' : 'más grave';
        return (
          <li key={i} className={bien ? (tarde ? 'casi' : 'bien') : 'mal'}>
            <b>{nombres ? n.pitch(p) : i + 1}</b>
            <small>{texto}</small>
          </li>
        );
      })}
    </ol>
  );
}

export const ErrorMic = ({ t }: { t: Trompeta }) => (t.error ? <p className="error" role="alert">{t.error}</p> : null);
