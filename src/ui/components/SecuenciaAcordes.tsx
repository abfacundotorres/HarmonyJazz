import { useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import type { ChordSet } from '../../ear/core';
import { corregirSecuencia, secuenciaAcordes, type Secuencia } from '../../ear/secuencia';
import { useSettings } from '../hooks';

/** «Cuatro acordes seguidos»: suenan cuatro acordes con el piano y se reconoce la calidad de cada uno. */
export function SecuenciaAcordes({ onResultado }: { onResultado: (items: { id: string; right: boolean }[]) => void }) {
  const [settings] = useSettings();
  const [set, setSet] = useState<ChordSet>('sevenths');
  const [q, setQ] = useState<Secuencia | null>(null);
  const [resp, setResp] = useState<(string | undefined)[]>([]);
  const [res, setRes] = useState<ReturnType<typeof corregirSecuencia> | null>(null);
  const [suena, setSuena] = useState(false);
  const rng = useRef(Math.random);
  useEffect(() => () => engine.stopLine(), []);

  const oir = (s: Secuencia) => {
    setSuena(true);
    void engine.playEar(s.events, () => setSuena(false), undefined, settings.earVoz);
  };
  const nueva = () => {
    const s = secuenciaAcordes(set, rng.current);
    setQ(s);
    setResp([]);
    setRes(null);
    oir(s);
  };
  const corregir = () => {
    if (!q || res) return;
    const r = corregirSecuencia(q, resp);
    setRes(r);
    onResultado(r.items);
  };

  return (
    <section className="card" aria-labelledby="sec-acordes">
      <h3 id="sec-acordes">Cuatro acordes seguidos</h3>
      <p className="muted small">Suenan cuatro acordes en el piano, uno tras otro. Elegí la calidad de cada uno y corregí al final: como en una canción, donde nadie te los toca de a uno.</p>
      <div className="row">
        <label>
          Acordes{' '}
          <select value={set} onChange={(e) => { setSet(e.target.value as ChordSet); setQ(null); setRes(null); }}>
            <option value="sevenths">Con séptima (maj7, m7, 7, m7♭5)</option>
            <option value="triads">Tríadas (mayor, menor, disminuido, aumentado)</option>
          </select>
        </label>
        <button className="primary" onClick={nueva}>{q ? 'Otros cuatro' : 'Tocar cuatro acordes'}</button>
        {q && <button onClick={() => oir(q)} disabled={suena} aria-label="Escuchar los cuatro acordes otra vez">▶ Escuchar</button>}
      </div>
      {q && (
        <>
          <ol className="secuencia">
            {q.calidades.map((c, i) => (
              <li key={i}>
                <label>
                  Acorde {i + 1}{' '}
                  <select value={resp[i] ?? ''} disabled={!!res} onChange={(e) => setResp((r) => Object.assign([...r], { [i]: e.target.value || undefined }))}>
                    <option value="">¿Cuál es?</option>
                    {q.opciones.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
                {res && <span className={res.ok[i] ? 'ok' : 'bad'}> {res.ok[i] ? '✓' : `✗ era ${q.opciones.find((o) => o.id === c)?.label}`}</span>}
              </li>
            ))}
          </ol>
          <div className="row">
            <button onClick={corregir} disabled={!!res || resp.filter(Boolean).length < q.calidades.length}>Corregir</button>
          </div>
          {res && <p role="status" aria-live="polite">{res.aciertos} de {q.calidades.length} bien{res.aciertos === q.calidades.length ? ' ¡Perfecto!' : ''}.</p>}
        </>
      )}
    </section>
  );
}
