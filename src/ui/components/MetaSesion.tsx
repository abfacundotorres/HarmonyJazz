import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  agregarTemaMeta, agregarVersion, diaConTema, DIAS_PARA_VOLVER, diasSinSesion, escuchado, escuchaDe, estadoMeta, faltanParaConcierto, ETAPAS_TEMA, etapaDe, type Item, type LargoSesion, largoSugerido, LARGOS_SESION, MAX_TEMAS_META,
  MAX_TEXTO_VERSION, MAX_VERSIONES, type Meta, metaNueva, notaDe, primeroMeta, quitarTemaMeta, reiniciarMeta, sinEstrenar, quitarVersion, RITMO_MINIMO, SEMANAS, SEMANAS_POR_TEMA, semanasSugeridas, VERSIONES,
} from '../../content/meta';
import { TEMAS_ESTUDIO } from '../../content/estudio';
import { PASOS } from '../../content/repertorio';
import { nuevaSesion, terminada, vigente } from '../../content/sesion';
import { plazoReal, registrar } from '../../content/semana';
import { MiSemana } from './MiSemana';
import { AvisosCalendario } from './AvisosCalendario';
import { useMeta, usePersistentLibrary, useRepertorio } from '../hooks';
import { useAnotar, useItemsSesion, useMoverSesion, useSesion } from '../sesionGuiada';
import { userTunes } from '../repertorioTemas';

/** Hoy → Mi meta: se dice cuánto tiempo hay y sale la sesión, sin nada que elegir. Sin meta, ofrece empezar una. */
export function MetaSesion({ hoy }: { hoy: number }) {
  const [guardada, setMeta] = useMeta();
  if (!guardada.meta) {
    return (
      <section className="card meta" aria-label="Mi meta">
        <h2 className="h3like">Una meta: ocho temas de memoria, tres semanas para cada uno</h2>
        <p className="muted">
          Decís cuánto tiempo tenés cada día y la app te arma la sesión: qué repasar sin mirar, qué escuchar, qué paso sigue del tema que estás aprendiendo y, si hay tiempo, un solo para grabar.
          La lista de temas viene propuesta y se cambia cuando quieras.
        </p>
        <p><button className="primary" onClick={() => setMeta({ meta: metaNueva(hoy) })}>Empezar la meta</button></p>
      </section>
    );
  }
  return <Sesion meta={guardada.meta} setMeta={(f) => setMeta((g) => (g.meta ? { meta: f(g.meta) } : g))} dejar={() => setMeta({})} hoy={hoy} />;
}

function Sesion({ meta, setMeta, dejar, hoy }: { meta: Meta; setMeta: (f: (m: Meta) => Meta) => void; dejar: () => void; hoy: number }) {
  const [lib] = usePersistentLibrary();
  const [rep] = useRepertorio();
  const [sinTrompeta, setSinTrompeta] = useState(false);
  // el largo sugerido se fija al abrir: empezar la sesión no tiene que cambiarla
  const [largo, setLargo] = useState<LargoSesion>(() => largoSugerido(meta, hoy));
  const [ausencia] = useState(() => diasSinSesion(meta, hoy));
  const [aviso, setAviso] = useState<string | null>(null);
  const tunes = useMemo(() => userTunes(lib), [lib]);
  const e = useMemo(() => estadoMeta(meta, rep, tunes, hoy), [meta, rep, tunes, hoy]);
  const items = useItemsSesion(meta, largo, sinTrompeta, hoy);
  // lo logrado desde cualquier pantalla queda con su día, para la revisión y el ritmo; en una meta de antes, la primera revisión espera a juntar una semana
  useEffect(() => {
    if (registrar(meta, rep, tunes) !== meta) setMeta((m) => ({ ...registrar(m, rep, tunes), ...(m.logros ? {} : { revision: hoy }) }));
  }, [meta, rep, tunes, setMeta, hoy]);
  const paraConcierto = faltanParaConcierto(meta, e);
  const dia = e.actual ? diaConTema(meta, e.actual.titulo, hoy) : null;

  const anotar = useAnotar(hoy);
  const abrir = anotar.abrir;
  const frio = (i: Item, salio: boolean) => {
    const dias = anotar.frio(i, salio);
    if (dias !== null) setAviso(salio ? `Bien. Volvés a probarlo en ${dias === 1 ? 'un día' : `${dias} días`}.` : 'Es normal, para eso se prueba. Mañana lo intentás de nuevo.');
  };
  const pasoListo = (i: Item) => {
    anotar.pasoListo(i);
    if (i.paso !== undefined) setAviso(`«${PASOS[i.paso].titulo}» quedó logrado en Mi repertorio.`);
  };
  // la sesión guiada: un botón y se recorre sola
  const [{ sesion }, setSesion] = useSesion();
  const reiniciar = () => {
    setMeta((m) => reiniciarMeta(m, hoy));
    setSesion({ sesion: undefined });
    setAviso('Listo: hoy es el día 1.');
  };
  const nada = sinEstrenar(meta, rep, tunes);
  const { ir } = useMoverSesion();
  const guiada = vigente(sesion, hoy, Date.now());
  const empezarSesion = () => ir(nuevaSesion(items, largo, hoy, Date.now()), 0);

  const total = e.temas.length;
  const real = plazoReal(meta, e, hoy);
  const avance = (
    <>
      <progress max={Math.max(1, total)} value={e.sabidos} aria-label="Temas de la meta que ya sabés" />
      {total > 0 && e.porTema !== null && (
        <p className="small">
          {e.diasQuedan === 0 ? 'Se cumplió el plazo. Podés sumar semanas más abajo y seguir donde estabas.'
            : real ? `Quedan ${e.diasQuedan} días. Un tema te lleva unos ${real.ritmo}: a ese ritmo ${real.entran >= real.faltan ? `entran los ${real.faltan} que faltan` : real.entran === 0 ? 'no llegás a cerrar otro' : `${real.entran === 1 ? 'entra uno' : `entran ${real.entran}`} de los ${real.faltan} que faltan`}.`
            : e.porTema >= RITMO_MINIMO ? `Quedan ${e.diasQuedan} días: un tema cada ${e.porTema}, más o menos.`
            : `Quedan ${e.diasQuedan} días y no alcanzan para los ${total - e.sabidos} que faltan. Mejor ${e.alcanzan <= 1 ? 'cerrar bien uno' : `cerrar bien ${e.alcanzan}`} que dejar todos a medias, o sumá semanas.`}
        </p>
      )}
      {real && real.entran < real.faltan && real.semanas > meta.semanas && <p><button onClick={() => setMeta((m) => ({ ...m, semanas: real.semanas }))}>Ajustar el plazo a mi ritmo ({real.semanas} semanas)</button></p>}
      {paraConcierto !== null && <p className="small">{paraConcierto === 1 ? 'Falta un tema' : `Faltan ${paraConcierto} temas`} para tu próximo miniconcierto.</p>}
    </>
  );
  return (
    <section className="card meta" aria-label="Mi meta">
      <span className="lbl">Mi meta</span>
      <h2 className="h3like">{e.actual?.titulo ?? (total === 0 ? 'La lista está vacía' : '¡Están todos!')}</h2>
      {e.actual ? (
        <p className="small">
          Etapa {etapaDe(rep, e.actual.id) + 1} de {ETAPAS_TEMA.length}: {ETAPAS_TEMA[etapaDe(rep, e.actual.id)].titulo}{dia !== null && <> · día {dia}</>}.
          {dia !== null && dia > SEMANAS_POR_TEMA * 7 && ' Pasaron las tres semanas: seguí hasta que salga o, si se trabó, elegí otro con «Ahora» y volvé después.'}
        </p>
      ) : <p className="small">{total === 0 ? 'Agregá un tema en «Mis temas de la meta».' : 'Ahora se trata de mantenerlos y tocarlos con otros.'}</p>}
      {nada && meta.inicio < hoy && <p className="small">Todavía no arrancaste. <button onClick={reiniciar}>Contar desde hoy</button></p>}
      <div className="meta-tiempo" role="group" aria-label="Cuánto tiempo tenés hoy">
        <span className="muted small">Hoy tengo</span>
        {LARGOS_SESION.map((n) => (
          <button key={n} className={largo === n ? 'on' : ''} aria-pressed={largo === n} onClick={() => { setLargo(n); setMeta((m) => ({ ...m, largo: n })); }}>{n} min</button>
        ))}
      </div>
      <p><button className={sinTrompeta ? 'on' : ''} aria-pressed={sinTrompeta} onClick={() => setSinTrompeta((v) => !v)}>Hoy sin trompeta</button></p>
      {ausencia >= DIAS_PARA_VOLVER && <p className="small">Volvés después de {ausencia} días: con una sesión corta alcanza para retomar.</p>}
      {aviso && <p role="status" className="quiz-ok">{aviso}</p>}
      {guiada && terminada(guiada) && <p role="status">Terminaste la sesión de hoy. Lo que sigue es para otro rato, si querés.</p>}
      {(!guiada || guiada.pausa || terminada(guiada)) && items.length > 0 && (
        <p className="row empezar-sesion">
          {guiada && !terminada(guiada) && <button className="primary" onClick={() => ir(guiada, guiada.i)}>Seguir la sesión (paso {guiada.i + 1} de {guiada.items.length})</button>}
          <button className={guiada ? '' : 'primary'} onClick={empezarSesion}>{!guiada ? 'Empezar la sesión' : terminada(guiada) ? 'Hacer otra sesión' : 'Empezar de nuevo'}</button>
        </p>
      )}
      {items.length > 0 && (
        <details className="meta-lista">
          <summary>Qué incluye la sesión ({items.length} {items.length === 1 ? 'paso' : 'pasos'})</summary>
          <ol className="sesion" aria-label="La sesión de hoy">
            {items.map((i) => (
              <li key={`${i.tipo}:${i.tema ?? ''}:${i.paso ?? ''}`}>
                <b>{i.titulo}</b>
                <p className="small">{i.que}</p>
                {notaDe(meta, i) && <p className="small">Quedó pendiente: «{notaDe(meta, i)}»</p>}
                {i.tipo === 'escuchar' && i.actual && <Versiones key={i.actual} titulo={i.actual} meta={meta} setMeta={setMeta} />}
                <div className="row">
                  {i.tipo === 'escuchar' && i.actual && (
                    escuchaDe(meta, i.actual).d.includes(hoy)
                      ? <span className="small">✓ Escuchado hoy</span>
                      : <button onClick={() => { setMeta((m) => escuchado(m, i.actual!, hoy)); setAviso(`Anotado: hoy escuchaste ${i.actual}.`); }}>Ya la escuché</button>
                  )}
                  {i.href && <a className="button" href={i.href} onClick={() => abrir(i)} aria-label={`${i.tipo === 'cargar' ? 'Buscar' : 'Abrir'}: ${i.titulo}`}>{i.tipo === 'cargar' ? 'Buscar' : 'Abrir'}</a>}
                  {i.tipo === 'frio' && (
                    <>
                      <button onClick={() => frio(i, true)}>Me salió</button>
                      <button onClick={() => frio(i, false)}>Me perdí</button>
                    </>
                  )}
                  {i.tipo === 'concierto' && <button onClick={() => { setMeta((m) => ({ ...m, sesion: hoy, concierto: e.sabidos })); setAviso('¡Bien! Anotá una sola cosa para mejorar y seguí con el tema que viene.'); }}>Lo hice</button>}
                  {i.paso !== undefined && <button onClick={() => pasoListo(i)}>Ya me sale</button>}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
      <MiSemana meta={meta} rep={rep} tunes={tunes} hoy={hoy} onVista={() => setMeta((m) => ({ ...m, revision: hoy }))} />
      <ListaMeta meta={meta} setMeta={setMeta} dejar={dejar} reiniciar={reiniciar} temas={e.temas} actual={e.actual?.titulo ?? null} avance={avance} />
      <AvisosCalendario minutos={largo} hasta={meta.inicio + meta.semanas * 7} />
    </section>
  );
}

/** Las versiones para escuchar de un tema: las elegidas, las sugeridas y agregar otra (texto o enlace). */
export function Versiones({ titulo, meta, setMeta }: { titulo: string; meta: Meta; setMeta: (f: (m: Meta) => Meta) => void }) {
  const [nueva, setNueva] = useState('');
  const { v } = escuchaDe(meta, titulo);
  const sugeridas = (VERSIONES[titulo] ?? []).filter((x) => !v.includes(x));
  return (
    <>
      {v.length > 0 && (
        <ul className="retos-filas" aria-label={`Versiones de ${titulo}`}>
          {v.map((x) => (
            <li key={x}>
              {/^https?:\/\/\S+$/i.test(x) ? <a href={x} target="_blank" rel="noopener noreferrer" className="version">{x}</a> : <span className="version">{x}</span>}
              <button onClick={() => setMeta((m) => quitarVersion(m, titulo, x))} aria-label={`Quitar la versión ${x}`}>Quitar</button>
            </li>
          ))}
        </ul>
      )}
      {v.length < MAX_VERSIONES && (
        <details className="versiones">
          <summary>{v.length ? 'Agregar otra versión' : 'Elegir versiones'}</summary>
          <div className="row">
            {sugeridas.map((x) => <button key={x} onClick={() => setMeta((m) => agregarVersion(m, titulo, x))}>+ {x}</button>)}
          </div>
          <form className="row" onSubmit={(ev) => { ev.preventDefault(); setMeta((m) => agregarVersion(m, titulo, nueva)); setNueva(''); }}>
            <input value={nueva} onChange={(ev) => setNueva(ev.target.value)} maxLength={MAX_TEXTO_VERSION} placeholder="Intérprete y disco, o un enlace" aria-label={`Otra versión de ${titulo}`} />
            <button disabled={!nueva.trim()}>Agregar versión</button>
          </form>
        </details>
      )}
    </>
  );
}

/** Los temas de la meta: cuál va ahora, agregar, quitar, plazo. */
function ListaMeta({ meta, setMeta, dejar, reiniciar, temas, actual, avance }: {
  meta: Meta; setMeta: (f: (m: Meta) => Meta) => void; dejar: () => void; reiniciar: () => void; temas: { titulo: string; id: string | null; sabido: boolean }[]; actual: string | null; avance: ReactNode;
}) {
  const [nuevo, setNuevo] = useState('');
  return (
    <details className="meta-lista">
      <summary>Mis temas de la meta ({temas.filter((t) => t.sabido).length} de {temas.length} de memoria)</summary>
      {avance}
      <ul className="retos-filas">
        {temas.map((t) => (
          <li key={t.titulo}>
            <span>
              {t.titulo}
              <small className="muted">{t.sabido ? '✓ De memoria' : t.titulo === actual ? 'Aprendiéndolo ahora' : t.id ? 'En espera' : 'Sin cargar en Mis temas'}</small>
            </span>
            <span className="row">
              {!t.sabido && t.titulo !== actual && <button onClick={() => setMeta((m) => primeroMeta(m, t.titulo))} aria-label={`Aprender ahora ${t.titulo}`}>Ahora</button>}
              <button onClick={() => setMeta((m) => quitarTemaMeta(m, t.titulo))} aria-label={`Quitar ${t.titulo} de la meta`}>Quitar</button>
            </span>
          </li>
        ))}
      </ul>
      {temas.length < MAX_TEMAS_META && (
        <form className="row" onSubmit={(ev) => { ev.preventDefault(); setMeta((m) => agregarTemaMeta(m, nuevo)); setNuevo(''); }}>
          <input value={nuevo} onChange={(ev) => setNuevo(ev.target.value)} list="meta-sugeridos" maxLength={80} placeholder="Título del tema" aria-label="Título del tema para la meta" />
          <datalist id="meta-sugeridos">{TEMAS_ESTUDIO.map((t) => <option key={t.titulo} value={t.titulo}>{t.autor}</option>)}</datalist>
          <button disabled={!nuevo.trim()}>Agregar a la meta</button>
        </form>
      )}
      <div className="row">
        <span className="small">Plazo: {meta.semanas} {meta.semanas === 1 ? 'semana' : 'semanas'}</span>
        <button disabled={meta.semanas <= SEMANAS.min} onClick={() => setMeta((m) => ({ ...m, semanas: m.semanas - 1 }))}>−1 semana</button>
        <button disabled={meta.semanas >= SEMANAS.max} onClick={() => setMeta((m) => ({ ...m, semanas: m.semanas + 1 }))}>+1 semana</button>
      </div>
      {meta.semanas < semanasSugeridas(temas.length) && (
        <p><button onClick={() => setMeta((m) => ({ ...m, semanas: semanasSugeridas(m.temas.length) }))}>Pasar a tres semanas por tema ({semanasSugeridas(temas.length)})</button></p>
      )}
      <p><button onClick={() => window.confirm('¿Contar los días desde hoy? El plazo vuelve a empezar entero; tu lista, los repasos y lo que ya lograste quedan.') && reiniciar()}>Volver a empezar hoy</button></p>
      <p><button onClick={() => window.confirm('¿Dejar la meta? Se borran la lista, las versiones y los repasos en frío; los pasos de tus temas quedan como están.') && dejar()}>Dejar la meta</button></p>
    </details>
  );
}
