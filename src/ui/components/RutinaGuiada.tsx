import { useEffect, useRef, useState } from 'react';
import { secuenciaGuiada, type PasoRutina } from '../../content/tecnica';
import { useWakeLock } from '../wakeLock';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.ceil(s) % 60)).padStart(2, '0')}`;

/** Un pitido corto al cambiar de tramo (si el navegador no deja, sólo vibra). */
function avisar(ctx: AudioContext | null, fin: boolean) {
  try {
    navigator.vibrate?.(fin ? [200, 100, 200] : 150);
  } catch {
    /* sin vibración */
  }
  if (!ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = fin ? 880 : 660;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (fin ? 0.7 : 0.3));
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (fin ? 0.8 : 0.35));
  } catch {
    /* sin audio */
  }
}

/** Temporizador de la rutina: avisa cuando se cumple cada paso y espera; los descansos sí pasan solos. */
export function RutinaGuiada({ pasos }: { pasos: PasoRutina[] }) {
  const tramos = secuenciaGuiada(pasos);
  const [idx, setIdx] = useState(0);
  const [resta, setResta] = useState(tramos[0]?.segundos ?? 0);
  const [corre, setCorre] = useState(false);
  const [fin, setFin] = useState(false);
  // se cumplió el tiempo de un paso: no se corta, espera a que decidas
  const [cumplido, setCumplido] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const hasta = useRef(0);
  const clave = tramos.map((t) => `${t.id}:${t.segundos}`).join('|');
  useWakeLock(corre);

  // si cambia la rutina (otros minutos), se vuelve a empezar
  useEffect(() => {
    setIdx(0);
    setResta(tramos[0]?.segundos ?? 0);
    setCorre(false);
    setFin(false);
    setCumplido(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  useEffect(() => {
    if (!corre) return;
    const t = setInterval(() => {
      const falta = (hasta.current - Date.now()) / 1000;
      if (falta > 0) return setResta(falta);
      avisar(ctx.current, idx + 1 >= tramos.length);
      if (!tramos[idx].descanso) {
        setCorre(false);
        setCumplido(true);
        setResta(0);
        return;
      }
      hasta.current = Date.now() + tramos[idx + 1].segundos * 1000;
      setIdx(idx + 1);
      setResta(tramos[idx + 1].segundos);
    }, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corre, idx, clave]);

  const empezar = () => {
    try {
      ctx.current ??= new AudioContext();
      void ctx.current.resume();
    } catch {
      ctx.current = null;
    }
    const base = fin ? 0 : idx;
    const r = fin ? tramos[0].segundos : resta;
    if (fin) {
      setIdx(0);
      setFin(false);
    }
    hasta.current = Date.now() + r * 1000;
    setResta(r);
    setCorre(true);
    void base;
  };
  const correr = (segundos: number) => {
    hasta.current = Date.now() + segundos * 1000;
    setResta(segundos);
    setCumplido(false);
    setCorre(true);
  };
  const pasar = () => {
    if (idx + 1 >= tramos.length) {
      setCumplido(false);
      setFin(true);
      return;
    }
    setIdx(idx + 1);
    correr(tramos[idx + 1].segundos);
  };
  const saltar = () => {
    if (cumplido) return pasar();
    if (idx + 1 >= tramos.length) return;
    setIdx(idx + 1);
    setResta(tramos[idx + 1].segundos);
    hasta.current = Date.now() + tramos[idx + 1].segundos * 1000;
  };
  const reiniciar = () => {
    setCorre(false);
    setFin(false);
    setCumplido(false);
    setIdx(0);
    setResta(tramos[0].segundos);
  };

  const t = tramos[idx];
  const total = tramos.reduce((a, x) => a + x.segundos, 0);
  return (
    <div className="rutina-guiada">
      <h3>Temporizador guiado</h3>
      <p className="muted small">
        Avisa con un pitido y vibración cuando se cumple el tiempo, pero no te corta: seguís con cinco minutos más o pasás al siguiente. {tramos.some((x) => x.descanso) && <>Entre pasos hay {tramos.find((x) => x.descanso)?.segundos} s de descanso (en total {mmss(total)}).</>}
      </p>
      {fin ? (
        <p role="status"><b>Terminaste la rutina.</b> Buen trabajo: descansá los labios.</p>
      ) : (
        <>
          <p aria-live="polite"><b>{t.titulo}</b> · paso {idx + 1} de {tramos.length}</p>
          <p className="timer" role="timer" aria-label="Tiempo que falta del tramo" style={{ fontSize: '2.2rem', margin: '.2rem 0' }}>{mmss(resta)}</p>
          {cumplido && <p role="status">Se cumplió el tiempo. Si todavía no sale como querés, quedate.</p>}
          <p className="muted small">{t.que}</p>
        </>
      )}
      <div className="row">
        {cumplido ? (
          <>
            <button className="primary" onClick={() => correr(300)}>5 minutos más</button>
            <button onClick={pasar}>{idx + 1 >= tramos.length ? 'Terminar' : 'Pasar al siguiente'}</button>
          </>
        ) : !corre ? <button className="primary" onClick={empezar}>{fin ? 'Empezar de nuevo' : resta < tramos[idx].segundos ? 'Seguir' : 'Empezar la rutina'}</button> : <button onClick={() => setCorre(false)}>Pausar</button>}
        {!cumplido && <button onClick={saltar} disabled={fin || idx + 1 >= tramos.length}>Saltar este tramo</button>}
        <button onClick={reiniciar}>Reiniciar</button>
      </div>
    </div>
  );
}
