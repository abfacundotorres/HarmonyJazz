import { useCallback, useEffect, useRef, useState } from 'react';
import { engine } from '../../../audio/engine';
import { type Correccion, corregir } from '../../../content/corregir';
import { ajustarNivel, BIEN, type FraseEco, FRASES_POR_TANDA, fraseEco, type NivelEco, NIVELES_ECO } from '../../../content/eco';
import { type Entrenar, NIVEL_CHEQUEO } from '../../../content/entrenar';
import { midi } from '../../../theory/notes';
import { buildVoicing } from '../../../theory/voicings';
import { usePersistent } from '../../../state/storage';
import { ErrorMic, type EjercicioProps, NotaPorNota } from './comun';

type Fase = 'quieto' | 'suena' | 'toca' | 'resultado' | 'fin';
const INTENTOS = 3;

/** Escuchás una frase y la contestás. Las manos quedan en la trompeta: pasa sola de una a otra. */
export function Eco({ trompeta, prueba, onFin }: EjercicioProps) {
  const [guardado, setGuardado] = usePersistent<Entrenar>('entrenar', {});
  const nivel: NivelEco = prueba ? NIVEL_CHEQUEO.eco : (guardado.eco ?? 1);
  const [fase, setFase] = useState<Fase>('quieto');
  const [frase, setFrase] = useState<FraseEco | null>(null);
  const [res, setRes] = useState<Correccion | null>(null);
  const [intento, setIntento] = useState(1);
  const [puntajes, setPuntajes] = useState<number[]>([]);
  const [aviso, setAviso] = useState('');
  /** Lo que quedó agendado de una vuelta anterior se descarta. */
  const vuelta = useRef(0);
  const reloj = useRef<number | undefined>(undefined);
  const ahora = useRef({ puntajes, nivel, ultimas: [] as number[] });
  ahora.current.nivel = nivel;

  const { escuchar } = trompeta;
  const cortar = useCallback(() => {
    vuelta.current++;
    window.clearTimeout(reloj.current);
    escuchar(null);
    engine.stopLine();
  }, [escuchar]);
  useEffect(() => cortar, [cortar]);

  const sonar = (f: FraseEco, cual: number) => {
    cortar();
    const v = vuelta.current;
    setIntento(cual);
    setRes(null);
    setAviso('');
    setFase('suena');
    const c = 30 / f.tempo;
    const entrada = 1.5;
    const acorde = buildVoicing(f.chart.chords[0].chord, null).map((m) => ({ midi: m, start: 0, dur: 1.3, voice: 'piano' as const }));
    void engine.playEar([...acorde, ...f.notas.map((n) => ({ midi: midi(n.pitch), start: entrada + n.start * c, dur: n.dur * c, voice: 'horn' as const }))], () => {
      if (v !== vuelta.current) return;
      setFase('toca');
      const desde = performance.now();
      // el silencio que cierra la respuesta es más largo que cualquier hueco de la frase
      const hueco = f.notas.reduce((m, n, i) => (i ? Math.max(m, n.start - f.notas[i - 1].start - f.notas[i - 1].dur) : m), 0) * c * 1000;
      const cierra = Math.max(900, hueco * 1.6 + 400);
      trompeta.escuchar((a, _n, t) => {
        if (!a.notas.length) {
          if (t - desde > 12000) setAviso('No te escucho. Acercá el celular a la campana o revisá la sordina en Ajustes.');
          return;
        }
        if (a.callado(t) > cierra || t - a.notas[0].t > 20000) responder(f, cual, corregir(f.notas.map((n) => ({ midi: midi(n.pitch), start: n.start })), a.notas));
      });
    });
  };

  const responder = (f: FraseEco, cual: number, c: Correccion) => {
    trompeta.escuchar(null);
    setRes(c);
    setFase('resultado');
    const v = vuelta.current;
    // cuenta el primer intento: es el que dice si se oyó
    if (cual === 1) {
      ahora.current.puntajes = [...ahora.current.puntajes, c.total];
      ahora.current.ultimas = [...ahora.current.ultimas, c.total];
      setPuntajes(ahora.current.puntajes);
    }
    const listo = prueba || c.total >= BIEN || cual >= INTENTOS;
    reloj.current = window.setTimeout(() => {
      if (v !== vuelta.current) return;
      if (listo) siguiente();
      else sonar(f, cual + 1);
    }, prueba ? 1200 : listo ? 3000 : 2400);
  };

  const siguiente = () => {
    const x = ahora.current;
    if (x.puntajes.length >= (prueba ? 4 : FRASES_POR_TANDA)) {
      cortar();
      setFase('fin');
      onFin(Math.round(x.puntajes.reduce((a, b) => a + b, 0) / x.puntajes.length), x.nivel);
      return;
    }
    let n = x.nivel;
    if (!prueba) {
      n = ajustarNivel(x.nivel, x.ultimas, NIVELES_ECO.length);
      if (n !== x.nivel) {
        x.ultimas = [];
        x.nivel = n;
        setGuardado((g) => ({ ...g, eco: n }));
      }
    }
    const f = fraseEco(n);
    setFrase(f);
    sonar(f, 1);
  };

  const empezar = async () => {
    if (!(await trompeta.encender())) return;
    ahora.current.puntajes = [];
    ahora.current.ultimas = [];
    setPuntajes([]);
    siguiente();
  };
  const saltar = () => {
    if (fase !== 'resultado' && intento === 1) {
      ahora.current.puntajes = [...ahora.current.puntajes, 0];
      ahora.current.ultimas = [...ahora.current.ultimas, 0];
      setPuntajes(ahora.current.puntajes);
    }
    siguiente();
  };
  const parar = () => {
    cortar();
    setFase('quieto');
  };

  const def = NIVELES_ECO[nivel - 1];
  const media = puntajes.length ? Math.round(puntajes.reduce((a, b) => a + b, 0) / puntajes.length) : 0;
  const revelada = !!res && (res.total >= BIEN || intento >= INTENTOS || !!prueba);
  const quieto = fase === 'quieto' || fase === 'fin';
  return (
    <section className="card">
      <h2>Eco</h2>
      {quieto && (
        <>
          <p className="muted small">Suena un acorde y una frase corta. Contestala igual, sin mirar nada. No importa a qué tempo: sí las notas y el ritmo entre ellas.</p>
          {!prueba && (
            <label>
              Nivel
              <select value={nivel} onChange={(e) => setGuardado((g) => ({ ...g, eco: Number(e.target.value) as NivelEco }))}>
                {NIVELES_ECO.map((n) => <option key={n.id} value={n.id}>{n.id}. {n.nombre}</option>)}
              </select>
            </label>
          )}
          <p className="small">{def.texto}{!prueba && ' Sube solo cuando te salen tres seguidas.'}</p>
          {fase === 'fin' && <p role="status"><b>{media} %</b> de lo que sonó, contestado a la primera.</p>}
          {!(prueba && fase === 'fin') && <button className="primary grande" onClick={() => void empezar()}>{fase === 'fin' ? 'Otra tanda' : 'Empezar'}</button>}
        </>
      )}
      {!quieto && frase && (
        <>
          <p className="muted small">Frase {Math.min(puntajes.length + (intento === 1 && fase !== 'resultado' ? 1 : 0), prueba ? 4 : FRASES_POR_TANDA)} de {prueba ? 4 : FRASES_POR_TANDA} · {def.nombre}{intento > 1 && ` · intento ${intento}`}</p>
          <p className="turno" role="status">{fase === 'suena' ? 'Escuchá' : fase === 'toca' ? 'Tocá vos' : res!.total >= BIEN ? '¡Bien!' : revelada ? 'Era así' : 'Casi. Va de nuevo'}</p>
          {aviso && <p className="small">{aviso}</p>}
          {res && <NotaPorNota notas={frase.notas} c={res} nombres={revelada} />}
          {res && res.deMas > 0 && <p className="muted small">Y {res.deMas === 1 ? 'una nota' : `${res.deMas} notas`} de más.</p>}
          <div className="row">
            {!prueba && <button onClick={() => sonar(frase, fase === 'resultado' ? Math.min(INTENTOS, intento + 1) : intento)}>Oírla de nuevo</button>}
            <button onClick={saltar}>Siguiente frase</button>
            <button onClick={parar}>Parar</button>
          </div>
        </>
      )}
      <ErrorMic t={trompeta} />
    </section>
  );
}
