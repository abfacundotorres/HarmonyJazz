import { useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { FRASES_ARBAN } from '../../content/arban';
import { FRASES_CITADAS_LICKS } from '../../content/frasesCitadas';
import { corregirDictado, fraseDictado, type Correccion, type FraseDictado } from '../../ear/frases';
import { concertRange } from '../../state/storage';
import { midiName, prettyAcc } from '../../theory/notes';
import { userNotes } from '../../transcribe/compare';
import { useSettings } from '../hooks';
import { listen, type MicListener } from '../../pitch/mic';
import { minRmsDe } from '../../pitch/sordina';
import { NotePad } from './NotePad';

const POOL = [...FRASES_CITADAS_LICKS, ...FRASES_ARBAN];
const MARCA = { ok: '✓', octava: '≈ octava', falta: '✗' } as const;

/** «Dictado de frases reales»: suena una frase de un solo real sobre su armonía, en una tonalidad al azar, y se escribe de oído. */
export function DictadoFrases() {
  const [settings] = useSettings();
  const lee = settings.view === 'Bb' ? 'Bb' : 'C';
  const [q, setQ] = useState<FraseDictado | null>(null);
  const [line, setLine] = useState('');
  const [res, setRes] = useState<Correccion | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [verla, setVerla] = useState(false);
  const [suena, setSuena] = useState(false);
  const rng = useRef(Math.random);
  // «Tocala vos»: el micrófono junta las notas que tocás con la trompeta y se corrigen como lo escrito
  const [tocando, setTocando] = useState(false);
  const [tocadas, setTocadas] = useState<number[]>([]);
  const mic = useRef<MicListener | null>(null);
  const sordinaRef = useRef(settings.sordina);
  sordinaRef.current = settings.sordina;
  const apagar = () => {
    mic.current?.stop();
    mic.current = null;
    setTocando(false);
  };
  useEffect(
    () => () => {
      engine.stopLine();
      mic.current?.stop();
    },
    [],
  );
  const tocala = async () => {
    if (!q) return;
    setAviso(null);
    setRes(null);
    setTocadas([]);
    try {
      mic.current = await listen(() => {}, (m) => m !== null && setTocadas((l) => [...l, m]), { minRms: () => minRmsDe(sordinaRef.current) });
      setTocando(true);
    } catch {
      setAviso('No pude acceder al micrófono. Revisá los permisos del navegador.');
    }
  };
  const listo = () => {
    if (!q) return;
    apagar();
    setRes(corregirDictado(q.midis, tocadas));
  };

  const oir = (f: FraseDictado) => {
    setSuena(true);
    void engine.playEar(f.events, () => setSuena(false), undefined, settings.earVoz);
  };
  const nueva = () => {
    const f = fraseDictado(POOL, rng.current, concertRange(settings.register), q?.lick.id);
    setQ(f);
    setLine('');
    setRes(null);
    setAviso(null);
    setVerla(false);
    setTocadas([]);
    apagar();
    oir(f);
  };
  const corregir = () => {
    if (!q) return;
    const u = userNotes(line, lee);
    if (typeof u === 'string') return setAviso(u);
    setAviso(null);
    setRes(corregirDictado(q.midis, u.map((n) => n.midi)));
  };
  const nombre = (m: number) => prettyAcc(midiName(m + (lee === 'Bb' ? 2 : 0)));

  return (
    <section className="card" aria-labelledby="dict-frases">
      <h3 id="dict-frases">Dictado de frases reales</h3>
      <p className="muted small">
        Suena una frase de un solo real (de las del Vocabulario) sobre su armonía, en una tonalidad al azar. Escribí las notas que oís con el cuadro de abajo
        ({lee === 'Bb' ? 'como las leés en la trompeta en Si♭' : 'en concierto'}); el ritmo no se corrige, sólo las alturas. También podés tocarla de oído con la trompeta («Tocala con la trompeta»): la app te escucha y la corrige igual.
      </p>
      <div className="row">
        <button className="primary" onClick={nueva}>{q ? 'Otra frase' : 'Dictar una frase'}</button>
        {q && <button onClick={() => oir(q)} disabled={suena} aria-label="Escuchar la frase otra vez">▶ Escuchar</button>}
      </div>
      {q && (
        <>
          <div className="row">
            {tocando ? (
              <button className="primary" onClick={listo}>■ Listo ({tocadas.length} {tocadas.length === 1 ? 'nota' : 'notas'})</button>
            ) : (
              <button onClick={() => void tocala()} disabled={suena}>🎺 Tocala con la trompeta</button>
            )}
          </div>
          {tocando && <p className="muted small" role="status">Te escucho: tocá la frase y apretá «Listo». Usá auriculares para que el micrófono no capte la frase.</p>}
          <NotePad line={line} onLine={setLine} placeholder={lee === 'Bb' ? 'E4 G4 B4 …' : 'D4 F4 A4 …'} rows={2} />
          <div className="row">
            <button onClick={corregir} disabled={!line.trim()}>Corregir</button>
            <button onClick={() => setVerla(true)}>Ver la frase</button>
          </div>
          {aviso && <p role="alert" style={{ color: 'var(--bad)' }}>{aviso}</p>}
          {res && (
            <p role="status" aria-live="polite">
              {res.aciertos} de {q.midis.length} notas bien{res.sobran ? ` · ${res.sobran} de más` : ''}.
              {res.aciertos === q.midis.length && !res.sobran ? ' ¡Perfecta!' : ''}
            </p>
          )}
          {(res || verla) && (
            <ol className="chips" aria-label="La frase, nota por nota">
              {q.midis.map((m, i) => (
                <li key={i} className={res ? (res.marcas[i] === 'ok' ? 'ok' : res.marcas[i] === 'octava' ? '' : 'bad') : ''}>
                  {nombre(m)}{res ? ` ${MARCA[res.marcas[i]]}` : ''}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
