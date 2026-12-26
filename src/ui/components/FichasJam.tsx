import { useMemo } from 'react';
import { fichaJam } from '../../content/fichaJam';
import { type Flojos, textoFlojos } from '../../content/flojos';
import type { Progression } from '../../content/progressions';
import { sabido } from '../../content/meta';
import { usePersistent } from '../../state/storage';
import { useReading, useRepertorio } from '../hooks';
import { ChordText } from './ChordInfo';
import { ImprimirBoton } from './ImprimirBoton';
import { Plegable } from './Plegable';

/** Lo que hay que saber decir antes de contar: en qué tono pedirlo, la forma, cómo empieza y cómo vuelve. */
export function FichasJam({ temas, abierta }: { temas: readonly Progression[]; abierta: boolean }) {
  const { keyLabel, view } = useReading();
  const [rep] = useRepertorio();
  const [flojos] = usePersistent<Flojos>('flojos', {});
  // primero los que se saben de memoria: son los que se pueden pedir
  const fichas = useMemo(() => temas.flatMap((p) => {
    const f = fichaJam(p);
    return f ? [{ ...f, sabido: sabido(rep, p.id) }] : [];
  }).sort((a, b) => Number(b.sabido) - Number(a.sabido) || a.nombre.localeCompare(b.nombre)), [temas, rep]);
  return (
    <Plegable titulo="Fichas para la jam" nivel={2} abierta={abierta} id="fichas-jam">
      {!fichas.length ? <p className="muted small">Aparecen con los temas que cargues en <a href="#/repertorio?cargar=1">Temas</a>.</p> : (
        <>
          <p className="muted small">Al piano y al bajo se les dice el tono de concierto, no el que leés vos. Salen del cifrado que cargaste: si la jam lo toca en otro tono, manda la jam.</p>
          <ul className="fichas">
            {fichas.map((f) => (
              <li key={f.id}>
                <b>{f.nombre}</b> {f.sabido && <span className="badge">de memoria</span>}
                {f.key && <p>Pedilo en <b>{keyTxt(f.key)}{f.menor ? ' menor' : ''}</b>{view === 'Bb' && <> · vos leés en {keyLabel(f.key)}{f.menor ? ' menor' : ''}</>}</p>}
                <p className="small">{f.forma ?? 'Sin partes escritas'} · {f.compases} compases · {f.tempo} bpm</p>
                <p className="small">Empieza en <ChordText chord={f.primero} />{f.enTonica === false && ' (no es la tónica: avisalo)'}. Vuelve al comienzo con {f.final.map((c, i) => <span key={i}>{i > 0 && ' – '}<ChordText chord={c} /></span>)}.</p>
                {(flojos[f.id]?.length ?? 0) > 0 && <p className="small">Ojo con los {textoFlojos(flojos[f.id])}.</p>}
              </li>
            ))}
          </ul>
          <ImprimirBoton />
        </>
      )}
    </Plegable>
  );
}
const keyTxt = (k: string) => k.replace('b', '♭').replace('#', '♯');
