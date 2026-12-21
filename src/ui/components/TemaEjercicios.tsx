import { useMemo, useState } from 'react';
import { admiteEjercicios, EJERCICIOS_TEMA, ejercicioTemaById, idEjercicioTema } from '../../content/ejerciciosTema';
import type { Progression } from '../../content/progressions';
import { aplicarRitmo, FORMAS, generatorById, RITMOS, type Forma, type Ritmo } from '../../exercises/generators';
import { CONCERT_KEYS, keyInterval, parseChart, transposeChart } from '../../theory/chart';
import { concertRange } from '../../state/storage';
import { useSettings } from '../hooks';
import { ExerciseCard } from './ExerciseCard';
import { ARTICULACIONES, MANERAS_DE_PRACTICAR, PRACTICA_FORMAS, SECUENCIA_DE_ESTUDIO } from '../../content/formasPractica';
import { LineBreakdown } from './LineBreakdown';
import { CerrarVentana } from './CerrarVentana';

/**
 * Ejercicios generados sobre los acordes de un tema de Mi repertorio: guide tones, arpegios, aproximaciones y el patrón
 * 1-2-3-5, en la tonalidad del tema o en cualquiera de las 12. Sólo arma la partitura del ejercicio elegido.
 */
export function TemaEjercicios({ prog, abierto = false, ejInicial = null, keyInicial = null }: { prog: Progression; abierto?: boolean; ejInicial?: string | null; keyInicial?: string | null }) {
  const base = useMemo(() => {
    try {
      return parseChart(prog.chart);
    } catch {
      return null;
    }
  }, [prog.chart]);
  const [open, setOpen] = useState(abierto);
  const [ex, setEx] = useState<string | null>(ejInicial && ejercicioTemaById(ejInicial) ? ejInicial : null);
  if (!base) return null;
  if (!admiteEjercicios(base)) {
    return <p className="muted small">Los ejercicios generados son de 4/4: este tema es de {base.meter}, así que no se ofrecen.</p>;
  }
  return (
    <details className="temaex" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Ejercicios sobre este tema</summary>
      <p className="muted small">
        Líneas armadas con los acordes de este tema, para trabajar sus guide tones y su armonía a tempo y en las 12 tonalidades. «Oír la línea» las toca sobre el acompañamiento.
      </p>
      <div className="row" role="group" aria-label="Ejercicio">
        {EJERCICIOS_TEMA.map((e) => (
          <button key={e.id} className={ex === e.id ? 'on' : ''} aria-pressed={ex === e.id} onClick={() => setEx(ex === e.id ? null : e.id)}>
            {e.titulo}
          </button>
        ))}
      </div>
      {open && ex && <Ejercicio key={ex} prog={prog} exId={ex} keyInicial={keyInicial} />}
    </details>
  );
}

export function Ejercicio({ prog, exId, keyInicial }: { prog: Progression; exId: string; keyInicial?: string | null }) {
  const [settings] = useSettings();
  const e = ejercicioTemaById(exId)!;
  // la tonalidad que viene en un enlace se valida: un valor suelto no puede romper la pantalla
  const [key, setKey] = useState(keyInicial && CONCERT_KEYS.includes(keyInicial) ? keyInicial : (prog.key ?? 'C'));
  const [seed, setSeed] = useState(0);
  const [forma, setForma] = useState<Forma | ''>('');
  const [ritmo, setRitmo] = useState<Ritmo>('corcheas');
  const ritmoInfo = RITMOS.find((r) => r.id === ritmo);
  const gen = generatorById(e.generator);
  const formaInfo = FORMAS.find((f) => f.id === forma);
  const range = concertRange(settings.register);
  const { chart, notes } = useMemo(() => {
    const g = generatorById(e.generator);
    const base = parseChart(prog.chart);
    const chart = prog.key ? transposeChart(base, keyInterval(prog.key, key)) : base;
    // la «variante» cambia el registro de arranque desplazando el rango, como en Lecciones
    const shift = [0, -3, 3][seed % 3];
    const linea = g.run(chart, { low: range.low + shift, high: range.high + shift, forma: gen.formas && forma ? forma : undefined });
    return { chart, notes: gen.formas ? aplicarRitmo(linea, ritmo, chart) : linea };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prog.chart, prog.key, e, key, seed, settings.register, forma, ritmo]);

  return (
    <>
      {gen.formas && (
        <label className="forma-elegir">
          <span className="lbl">Forma de recorrerlo</span>
          <select value={forma} onChange={(ev) => setForma(ev.target.value as Forma | '')}>
            <option value="">Clásica (la de siempre)</option>
            {FORMAS.filter((f) => gen.formas === true || (Array.isArray(gen.formas) && gen.formas.includes(f.id))).map((f) => (
              <option key={f.id} value={f.id}>{f.nombre}</option>
            ))}
          </select>
        </label>
      )}
      {gen.formas && (
        <label className="forma-elegir">
          <span className="lbl">Ritmo</span>
          <select value={ritmo} onChange={(ev) => setRitmo(ev.target.value as Ritmo)}>
            {RITMOS.map((r) => (
              <option key={r.id} value={r.id}>{r.nombre}</option>
            ))}
          </select>
        </label>
      )}
      <ExerciseCard
        id={idEjercicioTema(prog.id, e.id)}
        title={`${prog.name}: ${e.titulo}`}
        description={formaInfo && gen.formas ? `${gen.description} Forma «${formaInfo.nombre}»: ${formaInfo.texto}.` : gen.description}
        chart={chart}
        notes={notes}
        keyValue={prog.key ? key : null}
        mode={prog.mode}
        onKey={setKey}
        tempo={Math.min(prog.tempo, 100)}
        style={prog.style}
        onRegenerate={() => setSeed((s) => s + 1)}
      />
      {gen.formas && (
        <details className="forma-practica">
          <summary>{formaInfo && PRACTICA_FORMAS[formaInfo.id] ? `Cómo practicar «${formaInfo.nombre}»` : 'Cómo practicar las formas'}</summary>
          {formaInfo && PRACTICA_FORMAS[formaInfo.id] && (
            <>
              <p><strong>Qué trabaja:</strong> {PRACTICA_FORMAS[formaInfo.id].trabaja}</p>
              <p><strong>Para qué sirve:</strong> {PRACTICA_FORMAS[formaInfo.id].sirve}</p>
              <ol>{PRACTICA_FORMAS[formaInfo.id].pasos.map((p) => <li key={p}>{p}</li>)}</ol>
            </>
          )}
          <h4 className="h3like">Maneras de practicar cualquier forma</h4>
          <ul>{MANERAS_DE_PRACTICAR.map((m) => <li key={m.titulo}><strong>{m.titulo}.</strong> {m.texto}</li>)}</ul>
          <h4 className="h3like">Articulaciones para probar</h4>
          <ul>{ARTICULACIONES.map((m) => <li key={m.titulo}><strong>{m.titulo}.</strong> {m.texto}</li>)}</ul>
          <h4 className="h3like">Secuencia sugerida</h4>
          <ol>{SECUENCIA_DE_ESTUDIO.map((p) => <li key={p}>{p}</li>)}</ol>
        <CerrarVentana titulo="Ejercicios del tema" />
        </details>
      )}
      <LineBreakdown recipe={(formaInfo && gen.formas ? `${gen.recipe} En la forma «${formaInfo.nombre}» las 8 corcheas de cada acorde recorren la célula así: ${formaInfo.texto}.` : gen.recipe) + (gen.formas && ritmoInfo && ritmo !== 'corcheas' ? ` Ritmo «${ritmoInfo.nombre}»: ${ritmoInfo.texto}.` : '')} chart={chart} notes={notes} />
    </>
  );
}
