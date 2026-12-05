import { useMemo, useState } from 'react';
import { validateTune, MAX_TUNES, type Library, type UserTune } from '../../../content/library';
import { monoDeArmonia } from '../../../separar/mono';
import type { Separado } from '../../../separar/mezcla';
import { aCifrado, detectarAcordes, type CompasAcordes } from '../../../transcribe/acordes';
import { barDurations, parseChart } from '../../../theory/chart';
import { estimarForma, type CompasForma } from '../../../transcribe/forma';
import { parseChord } from '../../../theory/chords';
import { barStart, type Grid } from '../../../transcribe/grid';
import type { Region } from '../../../transcribe/regions';

interface Fila {
  /** Número de compás de la grilla (desde 1). */
  n: number;
  texto: string;
  dudoso: boolean;
}

/** Estado: texto de cada compás (editable). Un compás es válido si cada acorde se entiende y entran en el compás. */
function problema(texto: string, beats: number): string | null {
  const syms = texto.trim().split(/\s+/).filter(Boolean);
  if (!syms.length) return 'vacío';
  if (!barDurations(syms.length, beats === 3 ? '3/4' : undefined)) return 'demasiados acordes para un compás';
  for (const s of syms) {
    try {
      parseChord(s);
    } catch (e) {
      return (e as Error).message;
    }
  }
  return null;
}

/** Acordes del audio sobre la grilla: se detectan, se corrigen a mano y se pasan como cifrado a un tema propio. */
export function Acordes({
  mono,
  sampleRate,
  sep,
  grid,
  region,
  duration,
  nombre,
  tunes,
  setTunes,
  onIr,
}: {
  mono: Float32Array | null;
  sampleRate: number;
  sep: Separado | null;
  grid: Grid | null;
  region: Region | null;
  duration: number;
  nombre: string;
  tunes: Library['tunes'];
  setTunes: (t: Library['tunes']) => void;
  onIr: (t: number) => void;
}) {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [rasgos, setRasgos] = useState<{ croma: Float64Array[]; acordes: string[][] } | null>(null);
  const [trabajando, setTrabajando] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [fuente, setFuente] = useState('');
  const [cents, setCents] = useState(0);
  const [titulo, setTitulo] = useState('');
  const beats = grid?.beats ?? 4;
  const num = (x: number) => x.toFixed(x % 1 ? 1 : 0).replace('.', ',');

  const detectar = async () => {
    if (!grid) return;
    setMsg('');
    setTrabajando(0);
    try {
      const usaPistas = !!sep;
      const fuenteAudio = usaPistas ? monoDeArmonia(sep!) : mono ? { mono, sampleRate } : null;
      if (!fuenteAudio) return setMsg('Hace falta el motor preciso.');
      const a = region ? region.start : 0;
      const b = region ? region.end : duration;
      const r = await detectarAcordes(fuenteAudio.mono, fuenteAudio.sampleRate, grid, a, b, async (h) => {
        setTrabajando(h);
        await new Promise((res) => setTimeout(res, 0));
      });
      if (typeof r === 'string') return setMsg(r);
      setFuente(usaPistas ? 'las pistas «Otros» y «Bajo» separadas (sin batería ni voz)' : 'la mezcla completa (si separás los instrumentos, sale más limpio)');
      setCents(r.cents);
      setRasgos({ croma: r.cromaCompas, acordes: r.acordesPorTiempo });
      setFilas(r.compases.map((c: CompasAcordes, i) => ({ n: r.primerCompas + i + 1, texto: c.acordes.join(' '), dudoso: c.confianza < 0.12 })));
      setTitulo((t) => t || `${nombre.replace(/\.[^.]+$/, '').slice(0, 60)} (acordes)`);
    } finally {
      setTrabajando(null);
    }
  };

  // la forma se calcula con el cromagrama detectado y los acordes tal como están ahora (con tus correcciones)
  const forma = useMemo(() => {
    if (!filas || !rasgos || !grid) return null;
    const meter = beats === 3 ? ('3/4' as const) : undefined;
    const compases: CompasForma[] = filas.map((f, i) => {
      const syms = f.texto.trim().split(/\s+/).filter(Boolean);
      const durs = barDurations(syms.length, meter);
      const acordes = durs ? syms.flatMap((s, k) => Array(Math.max(1, Math.round(durs[k] / 2))).fill(s) as string[]) : rasgos.acordes[i];
      return { croma: rasgos.croma[i], acordes };
    });
    return estimarForma(compases);
  }, [filas, rasgos, grid, beats]);

  const errores = filas?.map((f) => problema(f.texto, beats)) ?? [];
  const hayErrores = errores.some(Boolean);
  const pasarATemas = () => {
    if (!filas || !grid) return;
    const chart = aCifrado(filas.map((f) => ({ acordes: f.texto.trim().split(/\s+/) })), beats);
    try {
      parseChart(chart);
    } catch (e) {
      return setMsg((e as Error).message);
    }
    const nombreTema = titulo.trim() || `${nombre} (acordes)`;
    const lista = (tunes ?? []) as UserTune[];
    if (lista.length >= MAX_TUNES) return setMsg(`Llegaste al máximo de ${MAX_TUNES} temas en Mis temas.`);
    if (lista.some((t) => t.name.toLowerCase() === nombreTema.toLowerCase())) return setMsg(`Ya hay un tema que se llama «${nombreTema}»: cambiá el nombre.`);
    const r = validateTune({ name: nombreTema, composer: '', key: null, mode: 'major', chart, tempo: Math.round(grid.bpm), style: 'swing' });
    if (typeof r === 'string') return setMsg(r);
    setTunes([...lista, r]);
    setMsg(`Listo: «${nombreTema}» está en Mis temas con ${filas.length} compases. Abrilo en el Play-along para escucharlo y corregir lo que no coincida.`);
  };

  return (
    <div>
      {!grid && <p className="muted small">Primero marcá el tempo y el primer tiempo en «Compases y marcadores»: los acordes se buscan compás por compás.</p>}
      <p className="muted small">
        Se calcula con {sep ? 'las pistas «Otros» y «Bajo» (sin batería ni voz)' : 'la mezcla completa'}, sobre {region ? 'la selección' : 'todo el audio'}. Es una estimación: con
        extensiones, voicings abiertos o sustituciones se equivoca seguido. Los compases dudosos se marcan; corregí lo que oigas distinto.
      </p>
      <div className="row">
        <button className="primary" onClick={() => void detectar()} disabled={!grid || trabajando !== null || (!mono && !sep)}>
          {trabajando !== null ? `Analizando… ${Math.round(trabajando * 100)} %` : 'Detectar acordes'}
        </button>
      </div>
      {filas && grid && (
        <>
          <p role="status" className="muted small">
            Hecho con {fuente}.{Math.abs(cents) >= 8 ? ` El disco parece estar ${cents > 0 ? 'alto' : 'bajo'} (${cents > 0 ? '+' : ''}${cents}¢) y se compensó.` : ''} Los acordes están en tono de concierto.
          </p>
          <ol className="compases-acordes">
            {filas.map((f, i) => (
              <li key={f.n} className={f.dudoso ? 'dudoso' : ''}>
                <button className="link" onClick={() => onIr(Math.max(0, barStart(grid, f.n - 1)))} aria-label={`Ir al compás ${f.n}`}>
                  {f.n}
                </button>
                <input
                  value={f.texto}
                  aria-label={`Acordes del compás ${f.n}`}
                  aria-invalid={!!errores[i]}
                  title={errores[i] ?? (f.dudoso ? 'Dudoso: revisalo' : undefined)}
                  onChange={(e) => setFilas((fs) => fs!.map((x, k) => (k === i ? { ...x, texto: e.target.value, dudoso: false } : x)))}
                />
              </li>
            ))}
          </ol>
          <h4>Forma</h4>
          {forma ? (
            <>
              <p className="small" role="status">
                <b>{forma.texto}</b> · coro de {forma.periodo} compases, bloques de {forma.bloque} · {forma.coros >= 1.95 || !forma.medido ? `${num(forma.coros)} coro${forma.coros >= 1.95 ? 's' : ''}` : 'menos de dos coros'}.{' '}
                {forma.medido ? 'Se midió viendo cada cuántos compases se repite la música.' : 'No se vio repetirse la música: se supone que todo el tramo es un coro (la forma son sólo las partes parecidas dentro de él).'}
              </p>
              <div className="forma" role="group" aria-label="Forma del tema">
                {forma.inicios.map((ini, c) => (
                  <div key={c} className="coro">
                    <button className="link" onClick={() => onIr(Math.max(0, barStart(grid!, filas[ini].n - 1)))}>
                      Coro {c + 1} · c. {filas[ini].n}
                    </button>
                    <span className="secciones">
                      {forma.etiquetas.map((e, k) => (
                        <button key={k} className="link" onClick={() => onIr(Math.max(0, barStart(grid!, filas[Math.min(filas.length - 1, ini + k * forma.bloque)].n - 1)))} title={`compás ${filas[Math.min(filas.length - 1, ini + k * forma.bloque)].n}`}>
                          {e}
                        </button>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
              <p className="muted small">La forma se cuenta desde el primer compás del tramo: si hay una introducción, elegí la selección desde el primer compás del coro. Cambia al corregir los acordes.</p>
            </>
          ) : (
            <p className="muted small">
              {filas.length < 8
                ? 'No se ve una forma: hacen falta al menos 8 compases.'
                : 'No se ve una forma: la música no se repite de forma clara (hace falta un coro y medio) y el tramo no es un solo coro de 8, 12, 16 o 32 compases. Probá con una selección desde el primer compás del coro, hasta el final de un coro.'}
            </p>
          )}
          {hayErrores && <p className="muted small" role="alert">Hay compases con acordes que no se entienden (marcados en rojo): corregilos para poder pasarlos.</p>}
          <div className="row">
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} aria-label="Nombre del tema" maxLength={80} />
            <button onClick={pasarATemas} disabled={hayErrores}>
              Pasar a Mis temas
            </button>
          </div>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
