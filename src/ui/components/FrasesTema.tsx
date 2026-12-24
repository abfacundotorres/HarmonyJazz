import { useMemo, useState } from 'react';
import { fraseEn, frasesParaTema, type FraseEnTema, MAX_FRASES_TEMA, ponerFrases } from '../../content/frasesTema';
import { FRASES_CITADAS_LICKS } from '../../content/frasesCitadas';
import type { Lick } from '../../content/licks';
import { rangoCompases } from '../../content/mapaArmonico';
import type { PhraseLibrary } from '../../content/phrases';
import { validatePhrase } from '../../content/phrases';
import { esFraseReal, FRASES_REALES } from '../../content/vocabularioReal';
import type { MelNote } from '../../exercises/generators';
import { toAbc } from '../../exercises/abc';
import { concertRange, usePersistent } from '../../state/storage';
import type { Chart } from '../../theory/chart';
import { useReading, useSettings } from '../hooks';
import { Notation } from './Notation';
import { Plegable } from './Plegable';

const PAGINA = 5;
/** Las células del Vocabulario llevan un acorde de ejemplo en el nombre («1-2-♭3-4 · Cm7»): acá se lleva a otros, así que queda sólo el tipo. */
const nombreDe = (l: Lick) => (esFraseReal(l.id) ? l.name.replace(/ · [A-G][b♭#♯]?/, ' · ') : l.name);

/** «Frases para este tema»: del Vocabulario, las que entran en la armonía del tema, en qué compases y ya transportadas. Se eligen pocas. */
export function FrasesTema({ id, chart, tempo, orden, sonando, onOir, onLoop }: {
  id: string;
  /** La forma completa en la tonalidad en que suena. */
  chart: Chart;
  /** El del tema: a tempo rápido no se ofrecen frases al doble. */
  tempo: number;
  /** Compás escrito de cada compás que suena (si hay repeticiones). */
  orden?: readonly number[];
  sonando: boolean;
  onOir: (n: MelNote[] | null) => void;
  onLoop: (desde: number, hasta: number) => void;
}) {
  const { iv, keyLabel } = useReading();
  const [settings] = useSettings();
  const [propias] = usePersistent<PhraseLibrary>('phrases', { phrases: [] });
  const [guardadas, setGuardadas] = usePersistent<Record<string, string[]>>('frasestema', {});
  const [ver, setVer] = useState(PAGINA);
  const licks = useMemo(() => [...(propias.phrases ?? []).map((p) => validatePhrase(p)).filter((p): p is Lick => typeof p !== 'string'), ...FRASES_CITADAS_LICKS, ...FRASES_REALES], [propias]);
  const todas = useMemo(() => frasesParaTema(chart, licks, tempo), [chart, licks, tempo]);
  const mias = guardadas[id] ?? [];
  const elegidas = todas.filter((f) => mias.includes(f.lick.id));
  const otras = todas.filter((f) => !mias.includes(f.lick.id));
  const rango = concertRange(settings.register);
  const cambiar = (l: string[]) => {
    if (sonando) onOir(null);
    setGuardadas((g) => {
      const { [id]: _antes, ...resto } = g;
      return l.length ? { ...resto, [id]: l } : resto;
    });
  };
  const fila = (f: FraseEnTema, elegida: boolean) => (
    <li key={f.lick.id}>
      <Frase f={f} abierta={elegida} iv={iv} rango={rango} />
      <p className="small">
        Entra en {f.lugares.length === 1 ? 'un lugar' : `${f.lugares.length} lugares`}:{' '}
        {f.lugares.slice(0, 6).map((l) => {
          const a = orden ? orden[l.compas] : l.compas;
          const b = orden ? orden[l.compas + l.compases - 1] : l.compas + l.compases - 1;
          return (
            <button key={l.compas} onClick={() => onLoop(l.compas, l.compas + l.compases - 1)} aria-label={`Practicar ${nombreDe(f.lick)} en loop: ${rangoCompases(a, b)}`}>
              {rangoCompases(a, b)} ({keyLabel(l.key)}{l.doble ? ', al doble' : ''})
            </button>
          );
        })}
        {f.lugares.length > 6 && ` y ${f.lugares.length - 6} más`}
      </p>
      {f.lugares.some((l) => l.doble) && <p className="muted small">Al doble: en semicorcheas, porque ahí el tema pasa por esos acordes en la mitad de compases. Empezala muy lento.</p>}
      {elegida
        ? <button onClick={() => cambiar(mias.filter((x) => x !== f.lick.id))} aria-label={`Sacar ${nombreDe(f.lick)}`}>Sacar</button>
        : <button disabled={elegidas.length >= MAX_FRASES_TEMA} onClick={() => cambiar([...elegidas.map((x) => x.lick.id), f.lick.id])} aria-label={`Usar ${nombreDe(f.lick)} en este tema`}>Usar en este tema</button>}
    </li>
  );

  return (
    <Plegable titulo="Frases para este tema">
      <p className="muted small">
        Del Vocabulario y de tus frases, las que coinciden con la armonía de este tema, ya transportadas. Elegí una o dos (hasta {MAX_FRASES_TEMA}) y metelas en tus solos hasta que salgan sin pensar.
      </p>
      {todas.length === 0 && <p>Ninguna coincide con los acordes de este tema. Podés cargar las tuyas en Vocabulario.</p>}
      {elegidas.length > 0 && (
        <>
          <h4>Las que estás usando</h4>
          <ul className="frases-tema">{elegidas.map((f) => fila(f, true))}</ul>
          <p><button className={sonando ? 'on' : 'primary'} aria-pressed={sonando} onClick={() => onOir(sonando ? null : ponerFrases(elegidas, chart, rango))}>{sonando ? '■ Dejar de oírlas' : 'Oírlas en su lugar'}</button></p>
          {sonando && <p className="small">Dale play: suenan donde entran. Primero escuchalas, después tocalas encima y al final apagalas.</p>}
        </>
      )}
      {otras.length > 0 && (
        <>
          <h4>{elegidas.length ? 'Otras que entran' : `Entran ${otras.length}`}</h4>
          <ul className="frases-tema">{otras.slice(0, ver).map((f) => fila(f, false))}</ul>
          {otras.length > ver && <button onClick={() => setVer((v) => v + PAGINA)}>Ver más frases ({otras.length - ver})</button>}
        </>
      )}
    </Plegable>
  );
}

/** Nombre y, al abrirla, la partitura en la tonalidad del primer lugar donde entra. */
function Frase({ f, abierta, iv, rango }: { f: FraseEnTema; abierta: boolean; iv: ReturnType<typeof useReading>['iv']; rango: { low: number; high: number } }) {
  const [open, setOpen] = useState(abierta);
  const abc = useMemo(() => {
    if (!open) return '';
    const key = f.lugares[0].key;
    const { chart, notes } = fraseEn(f.lick, f.lugares[0], rango);
    return toAbc(chart, notes, { transpose: iv, key, mode: f.lick.mode ?? 'major', barsPerLine: 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, f, iv, rango.low, rango.high]);
  return (
    <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary><b>{nombreDe(f.lick)}</b></summary>
      {abc && <Notation abc={abc} seguir={false} />}
    </details>
  );
}
