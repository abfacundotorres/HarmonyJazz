import { useState } from 'react';
import { Plegable } from '../components/Plegable';
import { ActualizarCard } from '../components/ActualizarCard';
import { BackupCard } from '../components/BackupCard';
import { SincronizarCard } from '../components/Sincronizar';
import { ThemeCard } from '../components/ThemeCard';
import { ATRIL_SIZE, clampAtrilSize } from '../../state/atril';
import { usePersistent } from '../../state/storage';
import { VOLUME } from '../../state/volume';
import { useReading, useSettings } from '../hooks';
import { SordinaSelect } from '../components/SordinaSelect';
import { BASS_KITS, DRUM_KITS, PIANO_KITS, type BassKit } from '../../audio/kits';

/** Ajustes: apariencia, sonido, lectura y copia de seguridad (antes repartidos entre Hoy y el reproductor). */
export function More() {
  const [settings, setSettings] = useSettings();
  const { view } = useReading();
  const [atril, setAtril] = usePersistent<{ size: number; tira?: boolean }>('atril', { size: ATRIL_SIZE.default });
  const size = clampAtrilSize(atril.size);
  const [probando, setProbando] = useState(false);
  const [probandoPiano, setProbandoPiano] = useState(false);
  const [probandoBat, setProbandoBat] = useState(false);
  const probarPiano = async () => {
    setProbandoPiano(true);
    try {
      const { engine } = await import('../../audio/engine');
      engine.setPianoKit(settings.piano);
      await engine.previewPiano(() => setProbandoPiano(false));
    } catch {
      setProbandoPiano(false);
    }
  };
  const probarBateria = async () => {
    setProbandoBat(true);
    try {
      const { engine } = await import('../../audio/engine');
      engine.setDrumKit(settings.drums);
      await engine.previewDrums(() => setProbandoBat(false));
    } catch {
      setProbandoBat(false);
    }
  };
  /** El motor (Tone.js) se carga recién al probar: Ajustes sigue abriendo liviana. */
  const probarBajo = async (kit: BassKit) => {
    setProbando(true);
    try {
      const { engine } = await import('../../audio/engine');
      engine.setBassKit(kit);
      await engine.previewBass(() => setProbando(false));
    } catch {
      setProbando(false);
    }
  };
  return (
    <div className="page more">
      <section className="card" id="lectura">
        <h2 className="h3like">Cómo se lee</h2>
        <div className="settingslist">
          <div>
            <div className="seg" role="group" aria-label="Transposición">
              <button className={settings.view === 'Bb' ? 'on' : ''} aria-pressed={settings.view === 'Bb'} onClick={() => setSettings({ view: 'Bb' })}>
                Si♭
              </button>
              <button className={settings.view === 'C' ? 'on' : ''} aria-pressed={settings.view === 'C'} onClick={() => setSettings({ view: 'C' })}>
                Concierto
              </button>
            </div>
            <p className="muted small">
              {view === 'Bb'
                ? 'Acordes, notas, escalas y partitura escritos para tu trompeta en Si♭ (un tono más arriba de lo que suena). Es lo que tocás.'
                : 'Todo en la altura real que suena (concierto). Útil para tocar con otros instrumentos o comparar con un cifrado de concierto.'}{' '}
              El acompañamiento suena igual en los dos casos: cambia sólo cómo se escribe.
            </p>
          </div>
          <SordinaSelect />
          <p className="muted small">Con la sordina elegida, el micrófono (afinador, Escucha) acepta volúmenes más bajos. En Transcribir, elegí «Trompeta con sordina» en «Aislar solista».</p>
          <label>
            Registro{' '}
            <select value={settings.register} onChange={(e) => setSettings({ register: e.target.value as typeof settings.register })} aria-label="Registro">
              <option value="pedal">Con pedales (de Fa♯2 a Fa♯4 escrito)</option>
              <option value="grave">Grave</option>
              <option value="medio">Medio</option>
              <option value="agudo">Agudo</option>
            </select>
          </label>
          <p className="muted small">Zona de la trompeta en la que se arman las frases y los ejercicios (Lecciones, Vocabulario y los ejercicios de cada tema). No cambia el Play-along.</p>
        </div>
      </section>

      <ThemeCard />

      <section className="card" id="sonido">
        <h2 className="h3like">Sonido y cifrado</h2>
        <div className="settingslist">
          <label>
            Volumen: {settings.volume > 0 ? '+' : ''}{settings.volume} dB
            <input type="range" min={VOLUME.min} max={VOLUME.max} step={1} value={settings.volume} onChange={(e) => setSettings({ volume: Number(e.target.value) })} />
          </label>
          <label>
            Swing: {settings.swing <= 0.52 ? 'recto' : settings.swing >= 0.66 ? 'tresillo' : `${Math.round(settings.swing * 100)} %`}
            <input type="range" min={0.5} max={0.72} step={0.01} value={settings.swing} onChange={(e) => setSettings({ swing: Number(e.target.value) })} />
          </label>
          <label>
            Salida
            <select value={settings.output} onChange={(e) => setSettings({ output: e.target.value as typeof settings.output })}>
              <option value="auto">Automática</option>
              <option value="phone">Altavoz del celular (más graves y presencia)</option>
              <option value="normal">Auriculares / parlantes</option>
            </select>
          </label>
          <div>
            <label>
              Contrabajo
              <select value={settings.bass} onChange={(e) => setSettings({ bass: e.target.value as typeof settings.bass })}>
                {BASS_KITS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <button disabled={probando} onClick={() => void probarBajo(settings.bass)}>{probando ? 'Sonando…' : 'Probar contrabajo'}</button>
            <p className="muted small">Cambialo y tocá «Probar»: suenan ocho notas de bajo caminante. La primera vez que elegís otro banco se descargan sus muestras (~200–300 KB).</p>
          </div>
          <div>
            <label>
              Piano
              <select value={settings.piano} onChange={(e) => setSettings({ piano: e.target.value as typeof settings.piano })}>
                {PIANO_KITS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <button disabled={probandoPiano} onClick={() => void probarPiano()}>{probandoPiano ? 'Sonando…' : 'Probar piano'}</button>
            <p className="muted small">Suenan cuatro acordes (ii–V–I). Los pianos B–E se descargan la primera vez que los elegís (~300 KB).</p>
          </div>
          <div>
            <label>
              Batería
              <select value={settings.drums} onChange={(e) => setSettings({ drums: e.target.value as typeof settings.drums })}>
                {DRUM_KITS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <button disabled={probandoBat} onClick={() => void probarBateria()}>{probandoBat ? 'Sonando…' : 'Probar batería'}</button>
            <p className="muted small">Suenan dos compases de swing. Los estilos con escobillas las usan siempre, elijas lo que elijas acá. El kit E (jazz real) se descarga la primera vez que lo elegís (~700 KB).</p>
          </div>
          <label>
            Estilo de cifrado
            <select value={settings.chordStyle} onChange={(e) => setSettings({ chordStyle: e.target.value as typeof settings.chordStyle })}>
              <option value="ireal">iReal (Δ7, -7, ø7)</option>
              <option value="full">Completo (maj7, m7, m7♭5)</option>
            </select>
          </label>
        </div>
        <label className="keepawake">
          <input type="checkbox" checked={settings.autoAtril} onChange={(e) => setSettings({ autoAtril: e.target.checked })} />
          {' '}Abrir el atril al dar play en el Play-along
        </label>
        <label className="keepawake">
          <input type="checkbox" checked={settings.keepAwake} onChange={(e) => setSettings({ keepAwake: e.target.checked })} />
          {' '}Mantener la pantalla encendida mientras la app esté abierta
        </label>
        <p className="muted small">
          La app ya evita que se apague mientras suena el play-along, el atril, las escalas, el metrónomo, el afinador, el oído y los audios de Transcribir.
          Esto lo extiende a toda la app (por ejemplo, al leer una lección o escribir una grilla); gasta más batería. Si tu teléfono está en ahorro de batería, puede que el navegador no lo conceda.
        </p>
        <p className="muted small">
          Todo se lee {view === 'Bb' ? 'escrito para trompeta en Si♭' : 'en concierto'} (se cambia en «Cómo se lee», arriba).
          El volumen, el swing y la salida valen para todo el audio de la app.
        </p>
      </section>

      <Plegable id="atril" titulo="Modo atril" nivel={2}>
        <div className="settingslist">
          <label>
            Tamaño de la letra del atril: {size.toFixed(1)}
            <input type="range" min={ATRIL_SIZE.min} max={ATRIL_SIZE.max} step={ATRIL_SIZE.step} value={size} onChange={(e) => setAtril({ size: Number(e.target.value) })} aria-label="Tamaño de la letra del atril" />
          </label>
          <label>
            <input type="checkbox" checked={atril.tira === true} onChange={(e) => setAtril({ tira: e.target.checked })} />
            {' '}Guide tones en una tira que se desplaza (la nota que suena queda fija)
          </label>
        </div>
        <div className="atril-preview" aria-hidden style={{ fontSize: `${size}rem` }}>
          <span>G7</span>
          <span>A-7</span>
        </div>
        <p className="muted small">Así se ven los acordes en el modo atril del Play-along (pantalla completa para leer a distancia). Cuanto más grande, menos compases entran.</p>
      </Plegable>

      <ActualizarCard />

      <SincronizarCard />

      <BackupCard />
    </div>
  );
}
