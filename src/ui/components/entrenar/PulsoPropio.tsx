import { useCallback, useEffect, useRef, useState } from 'react';
import { engine } from '../../../audio/engine';
import { NIVEL_CHEQUEO } from '../../../content/entrenar';
import { comentarioPulso, type MedidaPulso, medirPulso } from '../../../content/pulso';
import { NumberField } from '../NumberField';
import { ErrorMic, type EjercicioProps } from './comun';

type Fase = 'quieto' | 'clic' | 'solo' | 'fin';
const COMPASES = [4, 8, 16] as const;

/** Dos compases de metrónomo y después silencio: el tempo lo sostiene uno. */
export function PulsoPropio({ trompeta, prueba, onFin }: EjercicioProps) {
  const [bpm, setBpm] = useState(NIVEL_CHEQUEO.bpm);
  const [compases, setCompases] = useState<number>(8);
  const [sub, setSub] = useState<1 | 2>(1);
  const [dedo, setDedo] = useState(false);
  const [fase, setFase] = useState<Fase>('quieto');
  const [pulso, setPulso] = useState(0);
  const [van, setVan] = useState(0);
  const [m, setM] = useState<MedidaPulso | 'pocos' | null>(null);
  const vuelta = useRef(0);
  const reloj = useRef<number | undefined>(undefined);
  const toques = useRef<number[]>([]);

  const { escuchar } = trompeta;
  const cortar = useCallback(() => {
    vuelta.current++;
    window.clearTimeout(reloj.current);
    escuchar(null);
    engine.stopLocal();
  }, [escuchar]);
  useEffect(() => cortar, [cortar]);

  const tempo = prueba ? NIVEL_CHEQUEO.bpm : bpm;
  const largo = prueba ? 8 : compases;
  const subdiv = prueba ? 1 : sub;
  const terminar = () => {
    cortar();
    const x = medirPulso(toques.current, tempo, subdiv);
    setM(x ?? 'pocos');
    setFase('fin');
    if (x) onFin(x.puntos);
  };
  const empezar = async () => {
    if (!dedo && !(await trompeta.encender())) return;
    cortar();
    const v = vuelta.current;
    toques.current = [];
    setVan(0);
    setM(null);
    setPulso(0);
    setFase('clic');
    const negra = 60000 / tempo;
    const ok = await engine.playMetronome(() => ({ tempo, beats: 4, sub: 1, accent: true, backbeat: false, sound: 'wood' }), ({ bar, beat }) => {
      if (v !== vuelta.current) return;
      if (bar < 2) setPulso(beat + 1);
      if (bar !== 2 || beat !== 0) return;
      engine.stopLocal();
      setFase('solo');
      if (!dedo) trompeta.escuchar((_a, nueva) => {
        if (!nueva) return;
        toques.current.push(nueva.t);
        setVan(toques.current.length);
      });
      reloj.current = window.setTimeout(() => v === vuelta.current && terminar(), largo * 4 * negra);
    });
    if (!ok && v === vuelta.current) setFase('quieto');
  };
  const andando = fase === 'clic' || fase === 'solo';
  return (
    <section className="card">
      <h2>Pulso propio</h2>
      {!andando ? (
        <>
          <p className="muted small">Dos compases de metrónomo para tomar el tempo. Después se calla y seguís solo, con {subdiv === 2 ? 'corcheas' : 'negras'} picadas en una nota cómoda, hasta que la app avise.</p>
          {!prueba && (
            <>
              <div className="row">
                <span>Tempo <NumberField label="Tempo" value={bpm} min={40} max={240} onCommit={setBpm} /></span>
                <label>
                  Solo durante
                  <select value={compases} onChange={(e) => setCompases(Number(e.target.value))}>{COMPASES.map((c) => <option key={c} value={c}>{c} compases</option>)}</select>
                </label>
                <label>
                  Tocar
                  <select value={sub} onChange={(e) => setSub(Number(e.target.value) as 1 | 2)}><option value={1}>Negras</option><option value={2}>Corcheas con swing</option></select>
                </label>
              </div>
              <label className="check"><input type="checkbox" checked={dedo} onChange={(e) => setDedo(e.target.checked)} /> Marcar con el dedo, sin trompeta</label>
            </>
          )}
          {m === 'pocos' && <p role="status">Escuché muy pocas notas. Picá cada una, separada de la anterior.</p>}
          {m && m !== 'pocos' && (
            <div role="status">
              <p><b>{m.puntos} %</b> de firmeza (criterio de la app: tempo y regularidad).</p>
              <p>{comentarioPulso(m)}</p>
            </div>
          )}
          {!(prueba && m && m !== 'pocos') && <button className="primary grande" onClick={() => void empezar()}>{m ? 'Otra vez' : 'Empezar'}</button>}
        </>
      ) : (
        <>
          <p className="turno" role="status">{fase === 'clic' ? pulso || '…' : 'Seguí vos'}</p>
          {dedo && <button className="golpe" onPointerDown={() => { if (fase === 'solo') { toques.current.push(performance.now()); setVan(toques.current.length); } }}>Marcá el pulso acá</button>}
          {fase === 'solo' && <p className="muted small">{van} {van === 1 ? 'ataque' : 'ataques'}</p>}
          <button onClick={() => { cortar(); setFase('quieto'); }}>Parar</button>
        </>
      )}
      <ErrorMic t={trompeta} />
    </section>
  );
}
