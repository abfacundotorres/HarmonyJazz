import { useMemo, useState } from 'react';
import { flexEn, FOCOS_RUTINA, POSICIONES, anotarGrave, anotarRegistro, EJERCICIOS_PEDAL, MAX_FILAS_REGISTRO, pedalLick, PATRONES_FLEX, resumenGrave, resumenRegistro, rutina, type FilaRegistro } from '../../content/tecnica';
import { parseLine } from '../../content/licks';
import { parseChart } from '../../theory/chart';
import { usePersistent } from '../../state/storage';
import { dayNum } from '../../state/progress';
import { midiName, prettyAcc } from '../../theory/notes';
import { ExerciseCard } from '../components/ExerciseCard';
import { RutinaGuiada } from '../components/RutinaGuiada';
import { useMastery, useReading, useRoute } from '../hooks';
import { usePasoActual } from '../sesionGuiada';

const MINUTOS = [5, 10, 15, 20, 30, 45, 60];
// concierto: de Do5 a Do7 (en la trompeta en Si♭ se lee un tono más arriba)
const NOTAS_REGISTRO = Array.from({ length: 25 }, (_, i) => 72 + i);
// la más grave: de Mi1 a Mi3 de concierto (de los contrapedales a la nota más baja normal)
const NOTAS_GRAVES = Array.from({ length: 37 }, (_, i) => 28 + i);

/** Técnica: rutina de calentamiento a medida, flexibilidad por armónicos y registro. */
export function Tecnica() {
  const { view } = useReading();
  const { query } = useRoute();
  // Mi meta la abre con lo que corresponde al largo de la sesión (?min=…)
  const [minutos, setMinutos] = useState(() => MINUTOS.find((m) => String(m) === query.get('min')) ?? 20);
  // el foco cambia solo cada día; se puede elegir otro
  const enSesion = !!usePasoActual();
  const [todo, setTodo] = useState(false);
  const corta = enSesion && !todo;
  // en la sesión, calentar es notas largas y flexibilidad: el resto del tiempo es para el tema
  const [foco, setFoco] = useState(() => (enSesion ? 0 : dayNum() % FOCOS_RUTINA.length));
  const [hechos, setHechos] = useState<Record<string, boolean>>({});
  const pasos = useMemo(() => rutina(minutos, foco), [minutos, foco]);
  const [patron, setPatron] = useState(PATRONES_FLEX[0].id);
  const [posicion, setPosicion] = useState(0);
  const [mastery] = useMastery();
  const [reg, setReg] = usePersistent<{ rows: FilaRegistro[] }>('registro', { rows: [] });
  const [nota, setNota] = useState(84);
  const [grave, setGrave] = useState(46);
  const p = PATRONES_FLEX.find((x) => x.id === patron) ?? PATRONES_FLEX[0];
  const pos = POSICIONES[posicion];
  const { chart, notes } = useMemo(() => flexEn(p, pos), [p, pos]);
  const marcas = mastery[`tecnica:${p.id}`] ?? {};
  const [pedal, setPedal] = useState(EJERCICIOS_PEDAL[0].id);
  const ep = EJERCICIOS_PEDAL.find((x) => x.id === pedal) ?? EJERCICIOS_PEDAL[0];
  // los pedales van en concierto, tal cual: ni se transportan ni se acomodan al registro
  const pedalChart = useMemo(() => parseChart(pedalLick(ep).chart), [ep]);
  const pedalNotas = useMemo(() => parseLine(ep.line), [ep]);
  const hoy = dayNum();
  const res = resumenRegistro(reg.rows, hoy);
  const resG = resumenGrave(reg.rows, hoy);
  const nombre = (m: number) => prettyAcc(midiName(m + (view === 'Bb' ? 2 : 0)));
  return (
    <div className="page tecnica">
      <section className="card">
        <h2>Rutina de calentamiento</h2>
        {!corta && <p className="muted small">Pocas cosas y con tiempo para hacerlas bien: notas largas y un foco. Desde media hora entra otro. Lo que hoy no va, va otro día.</p>}
        {!corta && <label>
          Tiempo disponible
          <select value={minutos} onChange={(e) => { setMinutos(Number(e.target.value)); setHechos({}); }}>
            {MINUTOS.map((m) => <option key={m} value={m}>{m} minutos</option>)}
          </select>
        </label>}
        {!corta && <div className="row" role="group" aria-label="Foco de hoy">
          {FOCOS_RUTINA.map((f, i) => (
            <button key={f.id} className={foco === i ? 'on' : ''} aria-pressed={foco === i} disabled={minutos <= 5} onClick={() => { setFoco(i); setHechos({}); }}>{f.titulo}</button>
          ))}
        </div>}
        <ol className="rutina">
          {pasos.map((s) => (
            <li key={s.id}>
              <label className="check">
                <input type="checkbox" checked={!!hechos[s.id]} onChange={(e) => setHechos({ ...hechos, [s.id]: e.target.checked })} /> <b>{s.titulo}</b> · {s.minutos} min
              </label>
              <p className="muted small">{s.que} {s.href !== '#/tecnica' && <a href={s.href}>Abrir →</a>}</p>
            </li>
          ))}
        </ol>
        {corta ? <details><summary>Temporizador</summary><RutinaGuiada pasos={pasos} /></details> : <RutinaGuiada pasos={pasos} />}
      </section>

      <section className="card">
        <h2>Flexibilidad: ligaduras por armónicos</h2>
        <p className="muted small">Los pistones quedan quietos todo el ejercicio: sólo cambia el armónico, ligado. Hacelo al aire y después bajá de a semitono por las siete posiciones. Los ejercicios van de más fácil a más difícil.</p>
        <label>
          Ejercicio
          <select value={patron} onChange={(e) => setPatron(e.target.value)}>
            {PATRONES_FLEX.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </label>
        <ExerciseCard
          key={p.id}
          id={`tecnica:${p.id}`}
          title={p.nombre}
          description={p.ayuda}
          chart={chart}
          notes={notes}
          keyValue={pos.key}
          mode="major"
          tempo={60}
          ligado
          selector={
            <>
              <div className="keys pistones" role="radiogroup" aria-label="Pistones">
                {POSICIONES.map((x, i) => (
                  <button key={x.pistones} role="radio" aria-checked={i === posicion} className={`key ${i === posicion ? 'on' : ''} ${marcas[x.key] ? 'done' : ''}`} onClick={() => setPosicion(i)}>
                    {x.pistones === '0' ? '0 (al aire)' : x.pistones}
                    {marcas[x.key] ? <small>{marcas[x.key]}</small> : null}
                  </button>
                ))}
              </div>
              <p className="muted small">
                {POSICIONES.filter((x) => marcas[x.key]).length}/7 posiciones logradas
                {pos.baja >= 5 && '. Con esta digitación todo sale alto: sacá un poco la bomba del 3.º'}
              </p>
            </>
          }
        />
      </section>

      <section className="card">
        <h2>Pedales y contrapedales</h2>
        <p className="muted small">Ejercicios en el registro grave, más abajo de la nota más baja normal. Las notas se escriben tal cual (no se transportan). El afinador las reconoce hasta unos 28 Hz, pero si tu celular corta los graves, pegá el micrófono a la campana.</p>
        <label>
          Serie de pedales
          <select value={pedal} onChange={(e) => setPedal(e.target.value)}>
            {EJERCICIOS_PEDAL.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </label>
        <ExerciseCard key={ep.id} id={`pedal:${ep.id}`} title={ep.nombre} description={ep.ayuda} chart={pedalChart} notes={pedalNotas} keyValue={null} mode="major" tempo={ep.tempo} />
      </section>

      {corta && <p><button onClick={() => setTodo(true)}>Ver toda la pantalla de Técnica</button></p>}
      {!corta && <section className="card">
        <h2>Registro</h2>
        <p className="muted small">Anotá la nota más aguda (y más abajo la más grave) que te salió <b>limpia y sin forzar</b> hoy. Sirve para ver cómo evoluciona, no para competir con vos: un día malo no cuenta en contra.</p>
        <label>
          Nota más aguda de hoy ({view === 'Bb' ? 'como se lee en Si♭' : 'concierto'})
          <select value={nota} onChange={(e) => setNota(Number(e.target.value))}>
            {NOTAS_REGISTRO.map((m) => <option key={m} value={m}>{nombre(m)}</option>)}
          </select>
        </label>
        <button className="primary" onClick={() => setReg({ rows: anotarRegistro(reg.rows, hoy, nota).slice(-MAX_FILAS_REGISTRO) })}>Anotar hoy</button>
        <p role="status" aria-live="polite">
          {res.mejor === null ? 'Todavía no anotaste nada.' : <>Mejor de siempre: <b>{nombre(res.mejor)}</b>{res.reciente !== null ? <> · últimos 14 días: <b>{nombre(res.reciente)}</b></> : null}.</>}
        </p>
        {reg.rows.some((r) => !r.grave) && (
          <ul className="muted small" aria-label="Últimos registros">
            {reg.rows.filter((r) => !r.grave).slice(-8).reverse().map((r) => (
              <li key={r.day}>{hoy - r.day === 0 ? 'Hoy' : hoy - r.day === 1 ? 'Ayer' : `Hace ${hoy - r.day} días`}: {nombre(r.midi)}</li>
            ))}
          </ul>
        )}
        <h3>Nota más grave</h3>
        <label>
          Nota más grave de hoy ({view === 'Bb' ? 'como se lee en Si♭' : 'concierto'})
          <select value={grave} onChange={(e) => setGrave(Number(e.target.value))}>
            {NOTAS_GRAVES.map((m) => <option key={m} value={m}>{nombre(m)}</option>)}
          </select>
        </label>
        <button className="primary" onClick={() => setReg({ rows: anotarGrave(reg.rows, hoy, grave).slice(-MAX_FILAS_REGISTRO) })}>Anotar la más grave de hoy</button>
        <p role="status" aria-live="polite">
          {resG.mejor === null ? 'Todavía no anotaste ninguna nota grave.' : <>Más grave de siempre: <b>{nombre(resG.mejor)}</b>{resG.reciente !== null ? <> · últimos 14 días: <b>{nombre(resG.reciente)}</b></> : null}.</>}
        </p>
        {reg.rows.some((r) => r.grave) && (
          <ul className="muted small" aria-label="Últimas notas graves">
            {reg.rows.filter((r) => r.grave).slice(-8).reverse().map((r) => (
              <li key={r.day}>{hoy - r.day === 0 ? 'Hoy' : hoy - r.day === 1 ? 'Ayer' : `Hace ${hoy - r.day} días`}: {nombre(r.midi)}</li>
            ))}
          </ul>
        )}
      </section>}
    </div>
  );
}
