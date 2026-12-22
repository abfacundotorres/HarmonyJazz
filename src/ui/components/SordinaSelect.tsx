import { AJUSTE_SORDINA, SORDINA_IDS } from '../../pitch/sordina';
import type { Sordina } from '../../pitch/timbres';
import { useSettings } from '../hooks';

/** «Sordina»: con cuál se toca. Cambia el volumen mínimo con el que el micrófono considera que estás tocando (en vivo, sin apagarlo). */
export function SordinaSelect({ compacto = false }: { compacto?: boolean }) {
  const [settings, setSettings] = useSettings();
  return (
    <>
      <label>
        Sordina{' '}
        <select value={settings.sordina} onChange={(e) => setSettings({ sordina: e.target.value as Sordina })} aria-label="Sordina de la trompeta">
          {SORDINA_IDS.map((id) => (
            <option key={id} value={id}>{AJUSTE_SORDINA[id].nombre}</option>
          ))}
        </select>
      </label>
      {!compacto && settings.sordina !== 'ninguna' && <p className="muted small">{AJUSTE_SORDINA[settings.sordina].ayuda}</p>}
    </>
  );
}
