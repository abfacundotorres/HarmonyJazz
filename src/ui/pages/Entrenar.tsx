import { useEffect, useMemo } from 'react';
import { type Entrenar as Guardado, type Prueba, pruebaQueToca, sumarTanda, tocaChequeo } from '../../content/entrenar';
import type { Progression } from '../../content/progressions';
import { dayNum } from '../../state/progress';
import { usePersistent } from '../../state/storage';
import { ChequeoMensual } from '../components/entrenar/ChequeoMensual';
import { Eco } from '../components/entrenar/Eco';
import { LecturaVista } from '../components/entrenar/LecturaVista';
import { PulsoPropio } from '../components/entrenar/PulsoPropio';
import { Reconstruir } from '../components/entrenar/Reconstruir';
import { Reflejos } from '../components/entrenar/Reflejos';
import { usePersistentLibrary, useRoute, useSettings } from '../hooks';
import { progresionDeTema } from '../progresionDeTema';
import { userTunes } from '../repertorioTemas';
import { useSonido } from '../sonido';
import { useTrompeta } from '../useTrompeta';
import { useWakeLock } from '../wakeLock';

export interface TemaEntrenar {
  id: string;
  name: string;
  prog: Progression;
}
const LISTA: { id: Prueba | 'forma' | 'chequeo'; nombre: string; texto: string }[] = [
  { id: 'eco', nombre: 'Eco', texto: 'La app toca una frase, vos la contestás de oído.' },
  { id: 'reflejos', nombre: 'Reflejos', texto: 'Aparece un acorde: tocá la nota, sin pensarla.' },
  { id: 'lectura', nombre: 'Lectura a primera vista', texto: 'Ocho compases nuevos, corregidos nota por nota.' },
  { id: 'pulso', nombre: 'Pulso propio', texto: 'El metrónomo se calla y el tempo lo llevás vos.' },
  { id: 'forma', nombre: 'Reconstruir la forma', texto: 'Los acordes de tus temas, de memoria. Sin trompeta.' },
  { id: 'chequeo', nombre: 'Chequeo mensual', texto: 'La misma prueba cada mes, para ver el avance.' },
];

/** Ejercicios cortos que se contestan tocando: la app escucha la trompeta y corrige. */
export function Entrenar() {
  const { query } = useRoute();
  const [settings] = useSettings();
  useSonido(settings);
  useWakeLock(true);
  const trompeta = useTrompeta();
  const [g, setG] = usePersistent<Guardado>('entrenar', {});
  const [lib] = usePersistentLibrary();
  const temas = useMemo(() => userTunes(lib).flatMap((t): TemaEntrenar[] => {
    const prog = progresionDeTema(t.id, lib);
    return prog ? [{ ...t, prog }] : [];
  }), [lib]);
  const que = LISTA.find((x) => x.id === query.get('que'))?.id;
  const { apagar } = trompeta;
  // en la lista no se escucha nada: el micrófono se apaga
  useEffect(() => {
    if (!que) apagar();
  }, [que, apagar]);
  const tema = query.get('t') ?? '';
  const fin = (p: Prueba) => (pct: number, n?: number) => setG((e) => sumarTanda(e, { d: dayNum(), que: p, pct, ...(n ? { n } : {}) }));

  if (!que) {
    const toca = pruebaQueToca(g);
    return (
      <div className="page entrenar">
        <section className="card">
          <h2>Entrenar</h2>
          <p className="muted small">Ejercicios de pocos minutos. La app te escucha con el micrófono y te dice qué nota salió y cuál no. El audio no se guarda ni sale del equipo.</p>
          <ul className="entrenarLista">
            {LISTA.map((x) => {
              const u = (g.hist ?? []).filter((t) => t.que === x.id).pop();
              const marca = x.id === toca ? 'Te toca éste' : x.id === 'chequeo' && (g.hist?.length ?? 0) > 0 && tocaChequeo(g, dayNum()) ? 'Toca este mes' : null;
              return (
                <li key={x.id}>
                  <a href={`#/entrenar?que=${x.id}`}>
                    <b>{x.nombre}</b>
                    <span className="muted small">{x.texto}</span>
                    {(marca || u) && <span className="small">{marca && <em>{marca}</em>}{marca && u && ' · '}{u && `última tanda: ${u.pct} %`}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    );
  }
  return (
    <div className="page entrenar">
      {!query.get('paso') && <p><a href="#/entrenar">← Todos los ejercicios</a></p>}
      {que === 'eco' && <Eco trompeta={trompeta} onFin={fin('eco')} />}
      {que === 'reflejos' && <Reflejos trompeta={trompeta} onFin={fin('reflejos')} temas={temas} tema={tema} />}
      {que === 'lectura' && <LecturaVista trompeta={trompeta} onFin={fin('lectura')} />}
      {que === 'pulso' && <PulsoPropio trompeta={trompeta} onFin={fin('pulso')} />}
      {que === 'forma' && <Reconstruir temas={temas} tema={tema} />}
      {que === 'chequeo' && <ChequeoMensual trompeta={trompeta} />}
    </div>
  );
}
