import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { isoDate } from '../../content/plan';
import { monthActive } from '../../content/monthPlan';
import { dayNum, dueItems } from '../../state/progress';
import { useTemasDeRepertorio, useLog, useMastery, useMeta, useMonth, usePersistentLibrary, useSeen, useTemaEstudio } from '../hooks';
import { usePersistent } from '../../state/storage';
import type { PhraseLibrary } from '../../content/phrases';
import { phraseNames, showable } from '../progressItems';
import { MetaSesion } from '../components/MetaSesion';
import { SincronizarHoy } from '../components/Sincronizar';
import { TemaEnEstudio } from '../components/TemaEnEstudio';
import { usePasoActual } from '../sesionGuiada';
import { backupDue, useToday } from './PlanDelDia';

// la partitura y el reproductor se traen recién cuando hay un patrón elegido: Hoy abre liviana
const PatronSobreTema = lazy(() => import('../components/PatronSobreTema').then((m) => ({ default: m.PatronSobreTema })));

/**
 * Hoy: apenas se entra está el standard que se estudia y lo que se eligió tocar encima (tríadas, tríada + 1, 1-2-3-5…).
 * El plan del día de antes (tonalidad, repaso, tres bloques) está en «Plan del día».
 */
export function Today() {
  const today = useToday();
  const [due] = useState(backupDue);
  const [estudio] = useTemaEstudio();
  const [{ meta }] = useMeta();
  const paso = usePasoActual();
  const [verEstudio, setVerEstudio] = useState(false);
  // sin casilleros: con el plan del mes activo, un día cuenta como sesión si se abrió Hoy ese día
  const [mp] = useMonth();
  const [lib] = usePersistentLibrary();
  const [log, setLog] = useLog();
  const tunes = useMemo(() => phraseNames(lib.tunes as unknown[] | undefined), [lib]);
  const monthOn = monthActive(mp, today, tunes);
  const date = isoDate(today);
  useEffect(() => {
    if (monthOn && !(log[date]?.done.length > 0)) setLog((l) => ({ ...l, [date]: { done: ['hoy'], minutes: 0 } }));
  }, [monthOn, date, log, setLog]);

  // cuántos repasos esperan (se ven en Progreso); acá sólo un aviso corto
  const [mastery] = useMastery();
  const [seen] = useSeen();
  const [pl] = usePersistent<PhraseLibrary>('phrases', { phrases: [] });
  const temasRep = useTemasDeRepertorio();
  const pendientes = useMemo(() => showable(dueItems(mastery, seen, dayNum(today), 300), phraseNames(pl.phrases), temasRep).length, [mastery, seen, today, pl, temasRep]);

  // durante un paso que se hace acá (escuchar) alcanza con la barra de la sesión
  if (paso) return <div className="page today hoy-simple" />;

  return (
    <div className="page today hoy-simple">
      <SincronizarHoy />
      {due !== false && (
        <p className="notice" role="status">
          <span>{due === null ? 'Todavía no hiciste ninguna copia de seguridad de tus datos.' : `Hace ${due} días que no hacés una copia de seguridad.`}</span>{' '}
          <a className="button" href="#/mas">Ir a la copia</a>
        </p>
      )}
      {meta && <MetaSesion key={dayNum(today)} hoy={dayNum(today)} />}
      {estudio.id ? (
        // con meta, lo primero es la sesión: esto queda a un toque
        meta && !verEstudio ? <p><button onClick={() => setVerEstudio(true)}>Ver el tema en estudio y qué tocar encima</button></p> : (
          <>
            <TemaEnEstudio />
            <Suspense fallback={<p className="muted" role="status">Cargando…</p>}>
              <PatronSobreTema />
            </Suspense>
          </>
        )
      ) : meta ? null : (
        <section className="card vacio" aria-label="Sin tema elegido">
          <h2 className="h3like">¿Qué standard estás estudiando?</h2>
          <p className="muted">Elegí un tema para estudiar ahora y acá vas a ver, apenas abras la app, el tema y lo que tocás encima de él: tríadas, tríada + una nota, 1-2-3-5, pentatónicas…</p>
          <p className="row">
            <a className="button primary" href="#/repertorio">Elegir un tema</a>
            <a className="button" href="#/playalong">Ir al play-along</a>
          </p>
        </section>
      )}
      {!meta && <MetaSesion hoy={dayNum(today)} />}
      <p className="muted small hoy-links">
        {pendientes > 0 && (
          <>
            <a href="#/progreso">{pendientes === 1 ? '1 repaso pendiente' : `${pendientes} repasos pendientes`}</a>
            {' · '}
          </>
        )}
        <a href="#/plan">Plan del día</a> (tonalidad del día, repaso y los tres bloques de práctica)
      </p>
    </div>
  );
}
