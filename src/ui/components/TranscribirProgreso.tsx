import { useEffect, useState } from 'react';
import { listTracks } from '../../transcribe/audioStore';
import { hace, resumenTranscribir, type ResumenTranscribir } from '../../transcribe/resumen';

/** Lo trabajado en Transcribir: audios, pasajes guardados, acordes y apuntes, y qué retomar. Sólo lee las fichas guardadas. */
export function TranscribirProgreso() {
  const [r, setR] = useState<ResumenTranscribir | null>(null);
  useEffect(() => {
    let vivo = true;
    listTracks()
      .then((t) => vivo && setR(resumenTranscribir(t, Date.now())))
      .catch(() => vivo && setR(resumenTranscribir([], Date.now())));
    return () => {
      vivo = false;
    };
  }, []);
  if (!r) return null;
  return (
    <section className="card" id="transcribir-progreso">
      <h3>Transcribir</h3>
      {r.audios === 0 ? (
        <p className="muted">Todavía no abriste ningún audio. Sacar un tema de oído (pasajes, notas, acordes) es de lo que más suma: empezá en <a href="#/transcribir">Transcribir</a>.</p>
      ) : (
        <>
          <p>
            {r.audios} {r.audios === 1 ? 'audio' : 'audios'} · {r.pasajes} {r.pasajes === 1 ? 'pasaje guardado' : 'pasajes guardados'} · {r.conAcordes} con acordes · {r.conApuntes} con apuntes · {r.estaSemana} abierto{r.estaSemana === 1 ? '' : 's'} esta semana.
          </p>
          {r.retomar.length > 0 && (
            <>
              <h4>Para retomar</h4>
              <ul className="small">
                {r.retomar.slice(0, 5).map((f) => (
                  <li key={f.id}>
                    <a href="#/transcribir">{f.name}</a> · lo abriste {hace(f.dias)}
                    {f.pasajes > 0 ? ` · ${f.pasajes} ${f.pasajes === 1 ? 'pasaje' : 'pasajes'}` : ''}
                    {f.acordes ? ' · con acordes' : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
          <details className="more">
            <summary>Todos los audios</summary>
            <ul className="small">
              {r.lista.map((f) => (
                <li key={f.id}>
                  {f.name} · {hace(f.dias)} · {f.pasajes} {f.pasajes === 1 ? 'pasaje' : 'pasajes'}
                  {f.acordes ? ' · acordes' : ''}
                  {f.apuntes ? ' · apuntes' : ''}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
