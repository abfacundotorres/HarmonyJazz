import { useEffect, useState } from 'react';
import { DOMINIO_PUBLICO } from '../../content/dominioPublico';
import { FUENTES } from '../../content/estudio';
import { Plegable } from '../components/Plegable';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** Créditos y licencias de todo lo que no es de la app: sonidos, tipografía y programas. */
export function Credits() {
  const [full, setFull] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || full !== null) return;
    fetch('./samples/CREDITS.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('sin archivo'))))
      .then(setFull)
      .catch(() => setFull('No se pudo cargar el texto completo.'));
  }, [open, full]);

  return (
    <div className="page credits-page">
      <section className="card">
        <h2>Créditos y licencias</h2>
        <p className="muted">
          HarmonyJazz es una app personal para estudiar jazz en trompeta. Todo lo de abajo es obra de otras personas, usado según su licencia. Las melodías, letras y cifrados de los temas que estudiás los cargás vos: la app no incluye contenido de terceros, salvo los pocos temas de dominio público que se listan abajo.
        </p>
      </section>

      <Plegable titulo="Sonido">
        <ul>
          <li>
            <b>Piano:</b> Salamander Grand Piano V3, de Alexander Holm.{' '}
            <a href="https://creativecommons.org/licenses/by/3.0/" {...ext}>CC BY 3.0</a>. Se usa una selección de notas, convertida a MP3.
          </li>
          <li>
            <b>Batería:</b> The Salamander Drumkit, de Alexander Holm.{' '}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/" {...ext}>CC BY-SA 3.0</a>. Se recortó, se pasó a mono y se convirtió a MP3; las muestras adaptadas conservan esa licencia.
          </li>
          <li>
            <b>Contrabajo y trompeta:</b> FluidR3 SoundFont, de Frank Wen. Licencia MIT.
          </li>
          <li>
            <b>Contrabajo alternativo (Ajustes → Contrabajo):</b> cuerdas de Versilian Studios Chamber Orchestra 2, Community Edition (Sam Gossner, Simon Dalzell, Elan Hickler), CC0, tomadas del banco MuseScore General (MIT, de S. Christian Collins). Se generaron las notas en pizzicato, se recortaron y se igualó su nivel.
          </li>
          <li>
            <b>Contrabajo real (Ajustes → Contrabajo → F):</b> Otto Rubner double bass (1958), tocado y mapeado por D. Smolken. CC0, de{' '}
            <a href="https://github.com/sfzinstruments/dsmolken.double-bass" {...ext}>sfzinstruments</a>.
          </li>
          <li>
            <b>Batería de jazz real (Ajustes → Batería → E):</b> Virtuosity Drums, de Versilian Studios y Karoryfer Samples. CC0, de{' '}
            <a href="https://github.com/sfzinstruments/virtuosity_drums" {...ext}>sfzinstruments</a>. Se eligieron 43 golpes, se mezclaron tres micrófonos y se pasaron a MP3 mono.
          </li>
          <li>
            <b>Rhodes real (Ajustes → Piano → F):</b> jRhodes3, de Jeff Learman.{' '}
            <a href="https://creativecommons.org/licenses/by-nc/4.0/" {...ext}>CC BY-NC 4.0</a>: <b>sólo uso no comercial</b>.
          </li>
          <li>
            <b>Metrónomo mecánico:</b> "Sound Classic Metronome 96", de Olga Ernst (Wikimedia Commons).{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...ext}>CC BY-SA 4.0</a>. Se recortaron seis golpes, se les reconstruyó el pico recortado y se igualó el nivel; las muestras adaptadas conservan esa licencia.
          </li>
        </ul>
      </Plegable>

      <Plegable id="solos-reales" titulo="Solos reales (Vocabulario)">
        <p>
          «Lo que tocan los maestros» (Vocabulario) usa estadísticas del <b>Weimar Jazz Database</b> (WJazzD 2.1), del Jazzomat Research Project de la Hochschule für Musik
          Franz Liszt Weimar: transcripciones de 456 solos de grabaciones de jazz. La base se publica bajo la{' '}
          <a href="https://opendatacommons.org/licenses/odbl/1.0/" {...ext}>Open Database License 1.0</a>. De ahí se toman <b>conteos y células de cuatro y cinco corcheas</b> y, en «Frases reales en contexto», <b>citas cortas</b> (de 6 a 24 notas, hasta cuatro compases) de solos de
          intérpretes, con el cifrado que tenía el solo en ese lugar y su crédito (intérprete, instrumento y número de solo del Weimar Jazz Database). Los datos derivados que trae la app se distribuyen
          con la misma licencia (ODbL). Referencia: Pfleiderer, Frieler, Abeßer, Zaddach y Burkhart (eds.), <i>Inside the Jazzomat</i>, Schott Campus, 2017. El código que los calcula
          está en <code>tools/wjd/extraer.py</code> y <code>tools/wjd/frases.py</code>.
        </p>
      </Plegable>

      <Plegable id="arban" titulo="Estudios de Arban (Vocabulario)">
        <p>
          Los estudios de «Técnica del método de Arban» están transcriptos del <i>Grande méthode complète de cornet à pistons et de saxhorn</i> de Jean-Baptiste Arban
          (París, Léon Escudier, 1864; Arban murió en 1889, la obra es de dominio público). La transcripción se hizo del escaneo de la edición original (IMSLP, n.º 863916) y se
          escribe en do para llevarla a otras tonalidades. Sólo se incluyó lo que se pudo leer con certeza en el original.
        </p>
      </Plegable>

      <Plegable id="dominio-publico" titulo="Temas de dominio público">
        <p>
          En Play-along hay unos pocos temas tradicionales de dominio público: la composición es anónima y de más de un siglo, o es libre en EE. UU. (publicada hasta 1930)
          y sus autores murieron hace más de 70 años. Se incluye <b>sólo la armonía</b>, sin melodía ni letra, y es una <b>armonización propia, escrita de memoria y sin verificar</b>
          contra ninguna edición: no se copió de ningún libro. Contrastala de oído.
        </p>
        <ul>
          {DOMINIO_PUBLICO.map((t) => (
            <li key={t.id}>
              <b>{t.nombre}</b>: {t.autoria} ({t.epoca}). {t.base}
            </li>
          ))}
        </ul>
      </Plegable>

      <Plegable id="listas-de-estudio" titulo="Listas de temas para estudiar">
        <p>
          «Qué estudiar y en qué orden» (Mi repertorio) toma de estas cuatro listas publicadas <b>sólo los títulos y compositores</b> de los temas y cuántas listas coinciden en cada uno.
          No incluye acordes, melodías ni textos de esas páginas. El orden en etapas es criterio propio de la app.
        </p>
        <ul>
          {FUENTES.map((f) => (
            <li key={f.id}>
              <a href={f.url} {...ext}>{f.nombre}</a>
            </li>
          ))}
        </ul>
      </Plegable>

      <Plegable titulo="Transcripción con modelo de IA">
        <p>
          «Aislar solista con el modelo» (Transcribir) usa <b>Basic Pitch</b>, de Spotify (Copyright Spotify AB; paquete <code>@spotify/basic-pitch</code>), bajo la{' '}
          <a href="https://www.apache.org/licenses/LICENSE-2.0" {...ext}>licencia Apache 2.0</a>, con TensorFlow.js (Apache 2.0). El modelo se distribuye con la app y corre en este aparato:
          el audio no se envía a ningún lado. <a href="./licenses/BasicPitch-Apache-2.0.txt" {...ext}>Texto de la licencia</a>.
        </p>
      </Plegable>

      <Plegable titulo="Separar instrumentos">
        <p>
          «Separar instrumentos» (Transcribir) usa el motor <b>ONNX Runtime Web</b> (Microsoft, licencia MIT) y código adaptado de la librería <b>demucs-web</b> (Copyright 2024, licencia MIT; <a href="./licenses/demucs-web-MIT.txt" {...ext}>texto</a>), que ejecutan
          <b> HTDemucs</b> (Meta, licencia MIT). El modelo <b>no viene con la app</b>: lo elige el usuario y queda sólo en su navegador; todo corre en el aparato y el audio no
          se envía a ningún lado. También acepta los modelos <b>htdemucs_6s</b> y <b>htdemucs_ft</b> que publica StemSplit (proyecto «demucs-onnx», licencia MIT) en formato ONNX; igual que antes, los elige y los baja el usuario.
        </p>
        <p>
          «Sacar al solista de «Otros»» es código propio (sin modelo extra): sigue el tono del solista y deja pasar sólo sus armónicos. Funciona mejor con un solista claro y se confunde si otro instrumento toca la misma nota.
        </p>
      </Plegable>

      <Plegable titulo="Tipografía">
        <p>
          Los títulos usan <b>DM Serif Display</b>. Copyright 2014–2017 Adobe Systems Incorporated (nombre reservado "Source") y 2019 Google LLC, bajo la{' '}
          <a href="https://openfontlicense.org/" {...ext}>SIL Open Font License 1.1</a>. Se distribuye con la app a través del paquete <code>@fontsource/dm-serif-display</code>.{' '}
          <a href="./licenses/DM-Serif-Display-OFL.txt" {...ext}>Texto de la licencia</a>.
        </p>
        <p>
          Algunos temas usan otras tipografías, también bajo la <a href="https://openfontlicense.org/" {...ext}>SIL Open Font License 1.1</a> y distribuidas con la app:{' '}
          <b>Barlow Condensed</b> (Copyright 2017 The Barlow Project Authors; paquete <code>@fontsource/barlow-condensed</code>;{' '}
          <a href="./licenses/Barlow-Condensed-OFL.txt" {...ext}>licencia</a>) en los temas Blue Note, y <b>Libre Baskerville</b> (Copyright 2012 The Libre Baskerville Project Authors; paquete{' '}
          <code>@fontsource/libre-baskerville</code>; <a href="./licenses/Libre-Baskerville-OFL.txt" {...ext}>licencia</a>) en el tema Papel de partitura.
        </p>
      </Plegable>

      <Plegable titulo="Programas">
        <p>
          La app está hecha con React, Vite, Tone.js (síntesis y reproducción) y abcjs (partituras), todos de código abierto con licencia MIT.
        </p>
      </Plegable>

      <section className="card">
        <details onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
          <summary>Texto completo de las licencias de los sonidos</summary>
          <pre className="license">{full ?? 'Cargando…'}</pre>
        </details>
      </section>
    </div>
  );
}
