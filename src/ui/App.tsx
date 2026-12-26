import { lazy, Suspense, useEffect, useState } from 'react';
import { stopAll } from '../audio/stopAll';
import { applyTheme } from './themes';
import { useRoute, useSettings } from './hooks';
import { useWakeLock } from './wakeLock';
import { pageLabel } from './nav';
import { NavMenu } from './components/NavMenu';
import { SesionEnCurso } from './components/SesionEnCurso';
import { BarraFlotante } from './components/BarraFlotante';
import { Today } from './pages/Today';

// Cada pantalla viaja en su propio archivo: Hoy abre sin esperar al motor de audio ni a las partituras.
const PAGES = {
  progreso: () => import('./pages/Progress').then((m) => ({ default: m.Progress })),
  entrenar: () => import('./pages/Entrenar').then((m) => ({ default: m.Entrenar })),
  playalong: () => import('./pages/PlayAlong').then((m) => ({ default: m.PlayAlong })),
  lecciones: () => import('./pages/Lessons').then((m) => ({ default: m.Lessons })),
  escalas: () => import('./pages/Scales').then((m) => ({ default: m.Scales })),
  vocabulario: () => import('./pages/Vocab').then((m) => ({ default: m.Vocab })),
  transcribir: () => import('./pages/Transcribe').then((m) => ({ default: m.Transcribe })),
  oido: () => import('./pages/Ear').then((m) => ({ default: m.Ear })),
  escucha: () => import('./pages/Listen').then((m) => ({ default: m.Listen })),
  creditos: () => import('./pages/Credits').then((m) => ({ default: m.Credits })),
  mas: () => import('./pages/More').then((m) => ({ default: m.More })),
  tecnica: () => import('./pages/Tecnica').then((m) => ({ default: m.Tecnica })),
  metronomo: () => import('./pages/Metronome').then((m) => ({ default: m.Metronome })),
  curricula: () => import('./pages/Curricula').then((m) => ({ default: m.Curricula })),
  lineas: () => import('./pages/Lineas').then((m) => ({ default: m.Lineas })),
  repertorio: () => import('./pages/Repertorio').then((m) => ({ default: m.Repertorio })),
  concierto: () => import('./pages/Concierto').then((m) => ({ default: m.Concierto })),
  mes: () => import('./pages/Month').then((m) => ({ default: m.Month })),
  plan: () => import('./pages/PlanDelDia').then((m) => ({ default: m.PlanDelDia })),
};
const Progress = lazy(PAGES.progreso);
const Entrenar = lazy(PAGES.entrenar);
const PlayAlong = lazy(PAGES.playalong);
const Lessons = lazy(PAGES.lecciones);
const Scales = lazy(PAGES.escalas);
const Vocab = lazy(PAGES.vocabulario);
const Transcribe = lazy(PAGES.transcribir);
const Ear = lazy(PAGES.oido);
const Listen = lazy(PAGES.escucha);
const Credits = lazy(PAGES.creditos);
const More = lazy(PAGES.mas);
const Curricula = lazy(PAGES.curricula);
const Lineas = lazy(PAGES.lineas);
const Repertorio = lazy(PAGES.repertorio);
const Concierto = lazy(PAGES.concierto);
const Month = lazy(PAGES.mes);
const PlanDelDia = lazy(PAGES.plan);
const Metronome = lazy(PAGES.metronomo);
const Tecnica = lazy(PAGES.tecnica);



export function App() {
  const { path, query } = useRoute();
  // cada paso de la sesión guiada arranca su pantalla de cero
  const paso = query.get('paso');
  const page = path[0] ?? 'hoy';
  const [settings] = useSettings();
  // «Mantener la pantalla encendida» (Más → Ajustes): mientras la app esté abierta, suene algo o no
  useWakeLock(settings.keepAwake);
  const [updated, setUpdated] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    const f = () => setUpdated(true);
    const g = () => setSaveFailed(true);
    window.addEventListener('hj-update', f);
    window.addEventListener('hj-save-failed', g);
    return () => {
      window.removeEventListener('hj-update', f);
      window.removeEventListener('hj-save-failed', g);
    };
  }, []);

  // tema elegido; en automático, también cuando el celular cambia entre claro y oscuro
  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== 'auto' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const f = () => applyTheme('auto');
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [settings.theme]);

  // al cambiar de pantalla, cortar el audio
  const sub = path[1];
  useEffect(() => {
    stopAll();
    window.scrollTo(0, 0);
  }, [page, sub, paso]);

  // con la app ya dibujada, se traen de fondo las demás pantallas: el cambio de pestaña es inmediato
  useEffect(() => {
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 1500));
    idle(() => Object.values(PAGES).forEach((load) => void load().catch(() => undefined)));
  }, []);

  // en el celular las pestañas se desplazan: la activa queda a la vista
  useEffect(() => {
    document.querySelector('.top nav a.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [page]);

  return (
    <div className="app">
      {saveFailed && (
        <div className="updatebar warn" role="alert">
          No se pudo guardar el último cambio: el almacenamiento del navegador está lleno o bloqueado. Bajá una copia de tus datos (en Más) y liberá espacio.{' '}
          <button onClick={() => setSaveFailed(false)}>Entendido</button>
        </div>
      )}
      {updated && (
        <div className="updatebar" role="status">
          Hay una versión nueva de la app.{' '}
          <button onClick={() => window.location.reload()}>Recargar</button>
        </div>
      )}
      <header className="top">
        <a href="#/hoy" className="brand">
          <img src="./logo-192.png" alt="" width="38" height="38" /> <span className="brandname">HarmonyJazz</span>
        </a>
        <NavMenu page={page} />
      </header>
      <main>
        <h1 className="sr">{page === 'creditos' ? 'Créditos y licencias' : pageLabel(page)}</h1>
        <SesionEnCurso />
        <Suspense key={paso ?? 'libre'} fallback={<p className="muted" role="status">Cargando…</p>}>
          {page === 'hoy' && <Today />}
          {page === 'plan' && <PlanDelDia />}
          {page === 'progreso' && <Progress />}
          {page === 'mes' && <Month />}
          {page === 'curricula' && <Curricula />}
          {page === 'lineas' && <Lineas />}
          {page === 'entrenar' && <Entrenar />}
          {page === 'playalong' && <PlayAlong />}
          {page === 'repertorio' && <Repertorio />}
          {page === 'concierto' && <Concierto />}
          {page === 'lecciones' && <Lessons />}
          {page === 'escalas' && <Scales />}
          {page === 'vocabulario' && <Vocab />}
          {page === 'transcribir' && <Transcribe />}
          {page === 'oido' && <Ear />}
          {page === 'escucha' && <Listen />}
          {page === 'metronomo' && <Metronome />}
          {page === 'tecnica' && <Tecnica />}
          {page === 'creditos' && <Credits />}
          {page === 'mas' && <More />}
        </Suspense>
      </main>
      <BarraFlotante pantalla={page} />
    </div>
  );
}
