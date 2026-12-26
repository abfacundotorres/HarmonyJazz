import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { engine } from '../../../audio/engine';
import { type Correccion, corregir } from '../../../content/corregir';
import { type Entrenar, NIVEL_CHEQUEO } from '../../../content/entrenar';
import { generarLectura, type Lectura, type NivelLectura, NIVELES_LECTURA } from '../../../content/lectura';
import { toAbc } from '../../../exercises/abc';
import { usePersistent } from '../../../state/storage';
import { midi, type Pitch } from '../../../theory/notes';
import { useReading } from '../../hooks';
import { Notation } from '../Notation';
import { NumberField } from '../NumberField';
import { ErrorMic, type EjercicioProps, NotaPorNota } from './comun';

type Fase = 'quieto' | 'cuenta' | 'toca' | 'fin';

/** Ocho compases nuevos. Se leen una sola vez de corrido; después se ve qué compás se cayó. */
export function LecturaVista({ trompeta, prueba, onFin }: EjercicioProps) {
  const { iv } = useReading();
  const [guardado, setGuardado] = usePersistent<Entrenar>('entrenar', {});
  const nivel: NivelLectura = prueba ? NIVEL_CHEQUEO.lectura : (guardado.lectura ?? 1);
  const [l, setL] = useState<Lectura>(() => generarLectura(nivel));
  const [bpm, setBpm] = useState(l.tempo);
  const [clic, setClic] = useState(false);
  const [fase, setFase] = useState<Fase>('quieto');
  const [pulso, setPulso] = useState(0);
  const [res, setRes] = useState<Correccion | null>(null);
  /** Ya se tocó: lo que venga después no es a primera vista. */
  const [vista, setVista] = useState(false);
  const reloj = useRef<number | undefined>(undefined);
  const vuelta = useRef(0);

  const { escuchar } = trompeta;
  const cortar = useCallback(() => {
    vuelta.current++;
    window.clearTimeout(reloj.current);
    escuchar(null);
    engine.stopLocal();
  }, [escuchar]);
  useEffect(() => cortar, [cortar]);

  const nueva = (n: NivelLectura = nivel) => {
    cortar();
    const x = generarLectura(n, Math.random, l.key);
    setL(x);
    setBpm(x.tempo);
    setRes(null);
    setVista(false);
    setFase('quieto');
  };
  const notas = useMemo(() => l.notas.filter((n): n is typeof n & { pitch: Pitch } => n.pitch !== null), [l]);

  const empezar = async () => {
    if (!(await trompeta.encender())) return;
    cortar();
    const v = vuelta.current;
    setRes(null);
    setFase('cuenta');
    setPulso(0);
    const negra = 60000 / bpm;
    const ok = await engine.playMetronome(() => ({ tempo: bpm, beats: 4, sub: 1, accent: true, backbeat: false, sound: 'wood' }), ({ bar, beat }) => {
      if (v !== vuelta.current) return;
      if (bar === 0) setPulso(beat + 1);
      // desde la mitad del último pulso de la cuenta: el que entra apenas antes también cuenta
      if (bar === 0 && beat === 3) reloj.current = window.setTimeout(() => v === vuelta.current && oir(v, negra), negra / 2);
      if (bar === 1 && beat === 0 && !clic) engine.stopLocal();
    });
    if (!ok && v === vuelta.current) setFase('quieto');
  };
  const oir = (v: number, negra: number) => {
    setFase('toca');
    const desde = performance.now();
    const largo = 32 * negra;
    trompeta.escuchar((a, _n, t) => {
      if (v !== vuelta.current) return;
      const k = a.notas.length;
      const mudo = a.callado(t);
      const listo = t - desde > largo * 1.35 + 1500 || (k >= notas.length && mudo > 900) || (k > 0 && mudo > negra * 5) || (!k && t - desde > 9000);
      if (!listo) return;
      const c = corregir(notas.map((n) => ({ midi: midi(n.pitch), start: n.start })), a.notas);
      cortar();
      setRes(c);
      setFase('fin');
      if (!vista) onFin(c.total, nivel);
      setVista(true);
    });
  };

  const abc = useMemo(() => toAbc(l.chart, l.notas, { transpose: iv, key: l.key, mode: 'major', barsPerLine: 4 }), [l, iv]);
  const def = NIVELES_LECTURA[nivel - 1];
  const malos = useMemo(() => {
    if (!res) return [];
    const m = new Map<number, number[]>();
    res.notas.forEach((x, i) => {
      const b = Math.floor(notas[i].start / 8);
      if (x.estado === 'mal' || x.estado === 'falta' || x.aTiempo === false) m.set(b, [...(m.get(b) ?? []), i]);
    });
    return [...m.keys()].sort((a, b) => a - b);
  }, [res, notas]);
  const andando = fase === 'cuenta' || fase === 'toca';
  return (
    <section className="card">
      <h2>Lectura a primera vista</h2>
      {!andando && !res && <p className="muted small">Miralo un momento: tonalidad, ritmo y la nota más aguda. Después de un compás de cuenta, tocá de corrido: si te equivocás, seguí.</p>}
      {!prueba && !andando && (
        <label>
          Nivel
          <select value={nivel} onChange={(e) => { const n = Number(e.target.value) as NivelLectura; setGuardado((g) => ({ ...g, lectura: n })); nueva(n); }}>
            {NIVELES_LECTURA.map((n) => <option key={n.id} value={n.id}>{n.id}. {n.nombre}</option>)}
          </select>
        </label>
      )}
      <Notation abc={abc} seguir={false} />
      {andando ? (
        <>
          <p className="turno" role="status">{fase === 'cuenta' ? pulso || '…' : 'Tocá'}</p>
          <button onClick={() => { cortar(); setFase('quieto'); }}>Parar</button>
        </>
      ) : (
        <>
          {res && (
            <>
              <p role="status"><b>{res.total} %</b> · notas {res.alturas} %{res.ritmo !== null && ` · ritmo ${res.ritmo} %`}</p>
              {malos.length === 0 ? <p>Los ocho compases, limpios.</p> : malos.map((b) => {
                const is = notas.map((_, i) => i).filter((i) => Math.floor(notas[i].start / 8) === b);
                return (
                  <div key={b}>
                    <p className="small"><b>Compás {b + 1}</b></p>
                    <NotaPorNota notas={is.map((i) => notas[i])} c={{ ...res, notas: is.map((i) => res.notas[i]) }} nombres />
                  </div>
                );
              })}
            </>
          )}
          {!prueba && (
            <div className="row">
              <span>Tempo <NumberField label="Tempo" value={bpm} min={40} max={200} onCommit={setBpm} /></span>
              <label className="check"><input type="checkbox" checked={clic} onChange={(e) => setClic(e.target.checked)} /> Clic mientras leo</label>
            </div>
          )}
          <p className="muted small">{def.texto}</p>
          <div className="row">
            {res && !prueba && <button className="primary grande" onClick={() => nueva()}>Otra nueva</button>}
            {!(res && prueba) && <button className={res ? '' : 'primary grande'} onClick={() => void empezar()}>{res ? 'Repetir ésta' : 'Empezar'}</button>}
          </div>
        </>
      )}
      <ErrorMic t={trompeta} />
    </section>
  );
}
