import { useState } from 'react';
import { archivoIcs, type Aviso, DIAS, enlaceGoogle } from '../../content/avisos';

/** Avisos para practicar, en el calendario del celular: la app no manda notificaciones, las manda el calendario. */
export function AvisosCalendario({ minutos, hasta }: { minutos: number; hasta: number }) {
  const [dias, setDias] = useState<number[]>([1, 3, 5]);
  const [hora, setHora] = useState('19:00');
  const listo = dias.length > 0 && /^\d{2}:\d{2}$/.test(hora);
  const aviso = (): Aviso => ({ dias, hora, minutos, hasta, url: `${window.location.href.split('#')[0]}#/hoy` });
  const bajar = () => {
    const url = URL.createObjectURL(new Blob([archivoIcs(aviso(), new Date())], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'practica-harmonyjazz.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <details className="meta-lista">
      <summary>Avisos en el calendario</summary>
      <p className="small">Un evento que se repite, con el enlace a esta pantalla, hasta que termine el plazo de la meta. Mejor pocos días que puedas cumplir.</p>
      <div className="avisos-dias" role="group" aria-label="Días">
        {DIAS.map((d) => (
          <button key={d.n} className={dias.includes(d.n) ? 'on' : ''} aria-pressed={dias.includes(d.n)} title={d.nombre} onClick={() => setDias((l) => (l.includes(d.n) ? l.filter((x) => x !== d.n) : [...l, d.n]))}>{d.corto}</button>
        ))}
      </div>
      <p><label>Hora <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label> <span className="small">({minutos} min)</span></p>
      {listo ? (
        <div className="row">
          <a className="button primary" href={enlaceGoogle(aviso(), new Date())} target="_blank" rel="noopener noreferrer">Agregar a Google Calendar</a>
          <button onClick={bajar}>Bajar para otro calendario</button>
        </div>
      ) : <p className="small">Elegí al menos un día y una hora.</p>}
      <p className="muted small">Se abre el evento ya armado para que lo guardes vos. La app no guarda ni lee tu calendario; para cambiarlo o borrarlo, hacelo ahí.</p>
    </details>
  );
}
