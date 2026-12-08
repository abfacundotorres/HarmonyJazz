import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChartDoc } from '../../content/chartDoc';
import type { UserTune } from '../../content/library';
import { sugerirAcordes } from '../../omr/armonia';
import type { Zona } from '../../omr/armar';

/** Lo que leyó el lector, antes de guardarlo: se revisa compás por compás contra el recorte de la partitura. */
export interface Borrador {
  tema: UserTune;
  doc: ChartDoc;
  zonas: Zona[];
  avisos: string[];
  dudas: string[];
  conMelodia: boolean;
}

function Recorte({ fuente, z }: { fuente: HTMLCanvasElement; z: Zona }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const sx = z.x0 * fuente.width, sy = z.y0 * fuente.height, sw = Math.max(8, (z.x1 - z.x0) * fuente.width), sh = Math.max(8, (z.y1 - z.y0) * fuente.height);
    cv.width = Math.round(sw);
    cv.height = Math.round(sh);
    cv.getContext('2d')?.drawImage(fuente, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  }, [fuente, z]);
  return <canvas ref={ref} className="rev-recorte" role="img" aria-label="Recorte de la partitura" />;
}

const aTexto = (acordes: string[]) => acordes.filter((c) => c.trim() !== '').join(' ');

export function RevisionLectura({ borrador, fuente, onGuardar, onDescartar }: {
  borrador: Borrador;
  fuente: HTMLCanvasElement | null;
  onGuardar: (doc: ChartDoc, soloAcordes: boolean) => string | void;
  onDescartar: () => void;
}) {
  const { tema, doc, zonas } = borrador;
  const [textos, setTextos] = useState(() => doc.bars.map((b) => aTexto(b.chords)));
  const [soloAcordes, setSoloAcordes] = useState(false);
  const [error, setError] = useState('');
  const acordes = useMemo(() => textos.map((t) => t.split(/\s+/).filter(Boolean)), [textos]);
  const sugerencias = useMemo(() => sugerirAcordes(acordes, tema.key, tema.mode), [acordes, tema.key, tema.mode]);
  const conZonas = !!fuente && zonas.length === doc.bars.length;

  const cambiar = (i: number, t: string) => setTextos((a) => a.map((x, j) => (j === i ? t : x)));
  const aplicar = (b: number, c: number, nuevo: string) => cambiar(b, acordes[b].map((x, k) => (k === c ? nuevo : x)).join(' '));
  const guardar = () => {
    const bars = doc.bars.map((b, i) => ({ ...b, chords: acordes[i].length ? acordes[i].slice(0, 4) : [''] }));
    const e = onGuardar({ ...doc, bars }, soloAcordes);
    if (typeof e === 'string') setError(e);
  };

  return (
    <div className="rev" role="region" aria-label="Revisar lo que leí">
      <p>
        Leí «{tema.name}»: <b>{doc.bars.length}</b> compases{tema.key ? `, en ${tema.key}${tema.mode === 'minor' ? ' menor' : ''}` : ''}. Revisá los acordes contra el recorte de cada compás antes de guardarlo.
      </p>
      {borrador.avisos.length > 0 && (
        <details>
          <summary className="small">Avisos ({borrador.avisos.length})</summary>
          <ul className="small">{borrador.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      )}
      {borrador.dudas.length > 0 && (
        <details>
          <summary className="small">Acordes que leí con dudas ({borrador.dudas.length})</summary>
          <ul className="small">{borrador.dudas.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      )}
      <ol className="rev-lista">
        {doc.bars.map((b, i) => {
          const sug = acordes[i].map((_, c) => ({ c, s: sugerencias.get(`${i}:${c}`) })).filter((x) => x.s);
          return (
            <li key={i} className={sug.length ? 'rev-compas dudoso' : 'rev-compas'}>
              <span className="rev-n">{i + 1}</span>
              <span className="rev-marcas small muted">{b.repeatStart ? '|: ' : ''}{b.ending ? `${b.ending}.ª casilla ` : ''}{b.repeatEnd ? ':|' : ''}</span>
              {conZonas && <Recorte fuente={fuente!} z={zonas[i]} />}
              <input value={textos[i]} onChange={(e) => cambiar(i, e.target.value)} aria-label={`Acordes del compás ${i + 1}`} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
              {sug.map(({ c, s }) => (
                <span key={c} className="rev-sug small">
                  ⚠ {s!.motivo}{' '}
                  <button onClick={() => aplicar(i, c, s!.a)}>Poner {s!.a}</button>
                </span>
              ))}
            </li>
          );
        })}
      </ol>
      {borrador.conMelodia && (
        <label className="check small">
          <input type="checkbox" checked={soloAcordes} onChange={(e) => setSoloAcordes(e.target.checked)} /> Solo acordes (no importar la melodía: con letra manuscrita las notas suelen salir mal)
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" onClick={guardar}>Guardar el tema</button>
        <button onClick={onDescartar}>Descartar</button>
      </div>
    </div>
  );
}
