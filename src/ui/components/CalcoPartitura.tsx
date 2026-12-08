import { useEffect, useRef, useState } from 'react';
import { emptyBar, type ChartDoc } from '../../content/chartDoc';
import { MAX_BARS } from '../../theory/chart';
import { abrirArchivo, type Archivo } from '../../omr/cargar';
import { analizarPagina, type Gris, hallarCasillas, type Pagina } from '../../omr/pagina';
import type { Avance, PaginaLeida } from '../../omr/leer';
import { type Calco, canvasDeBin } from './Calco';
import { type Borrador, RevisionLectura } from './RevisionLectura';

const hayAcordes = (d: ChartDoc) => d.bars.some((b) => b.chords.some((c) => c.trim() !== ''));

/**
 * «Calcar de una partitura»: se elige un PDF o una foto, la app encuentra los pentagramas y los compases y arma la grilla vacía; al
 * editar cada compás se ve, arriba, el recorte de la partitura para ir copiando los acordes. No reconoce notas ni acordes.
 */
export interface ResumenLectura {
  nombre: string;
  compases: number;
  avisos: string[];
  dudas: string[];
}

const aPng = (g: Gris): Promise<Blob> => {
  const cv = document.createElement('canvas');
  cv.width = g.w;
  cv.height = g.h;
  const im = new ImageData(g.w, g.h);
  for (let i = 0; i < g.data.length; i++) im.data.set([g.data[i], g.data[i], g.data[i], 255], i * 4);
  cv.getContext('2d')!.putImageData(im, 0, 0);
  return new Promise((ok, mal) => cv.toBlob((b) => (b ? ok(b) : mal(new Error('No pude preparar la imagen'))), 'image/png'));
};

export function CalcoPartitura({ doc, onDoc, calco, onCalco, onLeido, onGuardarLectura }: { doc: ChartDoc; onDoc: (d: ChartDoc) => void; calco: Calco; onCalco: (c: Calco) => void; onLeido?: (r: PaginaLeida, nombre: string) => Borrador | string; onGuardarLectura?: (b: Borrador, doc: ChartDoc, soloAcordes: boolean) => ResumenLectura | string }) {
  const archivo = useRef<Archivo | null>(null);
  const [nombre, setNombre] = useState('');
  const [paginas, setPaginas] = useState(0);
  const [n, setN] = useState(1);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState('');
  const [res, setRes] = useState<{ p: Pagina; fuente: HTMLCanvasElement } | null>(null);
  const [reemplazar, setReemplazar] = useState(false);
  const [lectura, setLectura] = useState<Avance | null>(null);
  const [aviso, setAviso] = useState('');
  const [resumen, setResumen] = useState<ResumenLectura | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const vista = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => archivo.current?.cerrar(), []);

  const leer = async (a: Archivo, pag: number) => {
    setLeyendo(true);
    setError('');
    setReemplazar(false);
    try {
      const g = await a.pagina(pag);
      await new Promise((r) => setTimeout(r, 0)); // deja pintar «Leyendo…»
      const p = analizarPagina(g);
      setRes({ p, fuente: canvasDeBin(p.bin) });
    } catch (e) {
      setRes(null);
      setError(e instanceof Error ? e.message : 'No pude leer la página.');
    }
    setLeyendo(false);
  };

  const elegir = async (f: File | undefined) => {
    if (!f) return;
    archivo.current?.cerrar();
    archivo.current = null;
    setRes(null);
    setError('');
    setLeyendo(true);
    try {
      const a = await abrirArchivo(f);
      archivo.current = a;
      setNombre(a.nombre);
      setPaginas(a.paginas);
      setN(1);
      await leer(a, 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pude abrir el archivo.');
      setLeyendo(false);
    }
  };
  const irA = (k: number) => {
    if (!archivo.current || k < 1 || k > paginas) return;
    setN(k);
    void leer(archivo.current, k);
  };

  // vista previa de la página con los compases marcados y numerados
  useEffect(() => {
    const cv = vista.current;
    if (!cv || !res) return;
    const { fuente, p } = res;
    cv.width = fuente.width;
    cv.height = fuente.height;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(fuente, 0, 0);
    ctx.lineWidth = Math.max(2, fuente.width / 500);
    ctx.font = `${Math.round(fuente.width / 45)}px sans-serif`;
    p.compases.forEach((c, i) => {
      const pent = p.pentagramas[c.sistema];
      ctx.strokeStyle = 'rgba(200,60,40,.85)';
      ctx.strokeRect(c.x0 + 2, pent.lineas[0] - pent.sp * 0.5, c.x1 - c.x0 - 4, pent.lineas[4] - pent.lineas[0] + pent.sp);
      ctx.fillStyle = 'rgb(200,60,40)';
      ctx.fillText(String(i + 1), c.x0 + 6, pent.lineas[0] - pent.sp * 1.2);
    });
  }, [res]);

  const leerNotas = async () => {
    if (!archivo.current) return;
    setAviso('');
    setResumen(null);
    setBorrador(null);
    setLectura({ etapa: 'preparando', hecho: 0, total: 1 });
    try {
      const png = await aPng(await archivo.current.pagina(n));
      const { leerPartitura } = await import('../../omr/leer');
      const r = await leerPartitura(png, setLectura);
      if (typeof r === 'string') setAviso(r);
      else {
        // los corchetes de «1.» y «2.» no los lee el lector: se detectan en la imagen
        const casillas = res ? res.p.pentagramas.flatMap((pt) => hallarCasillas(res.p.bin, pt, res.p.pentagramas).map((c) => ({ y: c.y / res.p.bin.h, x0: c.x0 / res.p.bin.w, x1: c.x1 / res.p.bin.w }))) : [];
        const compasesVistos = res ? res.p.pentagramas.map((pt, i) => ({ y: pt.lineas[0] / res.p.bin.h, n: res.p.compases.filter((c) => c.sistema === i).length })) : [];
        const out = onLeido?.({ ...r, casillas, compasesVistos }, nombre);
        if (typeof out === 'string') setAviso(out);
        else if (out) setBorrador(out);
      }
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No pude leer la partitura.');
    }
    setLectura(null);
  };

  const nComp = res?.p.compases.length ?? 0;
  const items = res ? res.p.compases.map((c) => ({ fuente: res.fuente, c })) : [];
  const armar = (agregar: boolean) => {
    if (!res || !nComp) return;
    const base = agregar ? doc.bars : [];
    const cuantos = Math.min(nComp, MAX_BARS - base.length);
    if (cuantos <= 0) return;
    onDoc({ ...doc, bars: [...base, ...Array.from({ length: cuantos }, emptyBar)] });
    onCalco({ items: [...(agregar ? calco.items : []), ...items.slice(0, cuantos)], desfase: agregar ? calco.desfase : 0 });
    setReemplazar(false);
  };

  return (
    <div className="calco">
      <p className="muted small">
        Elegí un PDF o sacá una foto de la partitura (derecha, con buena luz). La app busca los pentagramas y los compases y arma la grilla; después, al tocar cada compás, ves arriba el recorte para copiar los acordes. Con «Leer notas y acordes» la app además intenta leer la melodía y los acordes sola (OCR): sale un borrador que corregís.
      </p>
      <label className="calco-archivo">
        <span className="lbl">Partitura (PDF o imagen)</span>
        <input type="file" accept="application/pdf,image/*" onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {leyendo && <p className="muted" role="status">Leyendo la partitura…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {res && !leyendo && (
        <>
          {paginas > 1 && (
            <div className="row" role="group" aria-label="Página">
              <button onClick={() => irA(n - 1)} disabled={n <= 1} aria-label="Página anterior">◀</button>
              <span>Página {n} de {paginas}</span>
              <button onClick={() => irA(n + 1)} disabled={n >= paginas} aria-label="Página siguiente">▶</button>
            </div>
          )}
          {nComp === 0 ? (
            <p className="notice" role="status">No encontré pentagramas en {nombre ? `«${nombre}»` : 'la imagen'}. Probá con una foto más derecha, con buena luz y que se vea el pentagrama entero.</p>
          ) : (
            <>
              <p role="status">
                Encontré <b>{nComp}</b> {nComp === 1 ? 'compás' : 'compases'} en {res.p.pentagramas.length} {res.p.pentagramas.length === 1 ? 'pentagrama' : 'pentagramas'}
                {Math.abs(res.p.angulo) >= 0.3 ? ` (enderecé la hoja ${Math.abs(res.p.angulo).toFixed(1)}°)` : ''}. Revisá que los números coincidan con los compases de la partitura.
              </p>
              <div className="row">
                <button className="primary" onClick={() => void leerNotas()} disabled={!!lectura}>Leer notas y acordes de esta página</button>
              </div>
              {lectura && <p className="muted" role="status">Leyendo con el lector de partituras… {lectura.etapa} {lectura.total > 1 ? `${lectura.hecho}/${lectura.total}` : ''} (la primera vez baja ~190 MB y tarda un par de minutos)</p>}
              {aviso && <p className="error" role="alert">{aviso}</p>}
              {borrador && res && (
                <RevisionLectura
                  borrador={borrador}
                  fuente={res.fuente}
                  onDescartar={() => setBorrador(null)}
                  onGuardar={(d, solo) => {
                    const out = onGuardarLectura?.(borrador, d, solo);
                    if (typeof out === 'string') return out;
                    if (out) setResumen(out);
                    setBorrador(null);
                  }}
                />
              )}
              {resumen && (
                <div className="notice" role="status">
                  <p>
                    Leí «{resumen.nombre}»: <b>{resumen.compases}</b> compases, con notas y acordes. Ya está guardado en Mis temas y abierto abajo para seguir corrigiéndolo.
                  </p>
                  <ul className="small">{resumen.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
                  {resumen.dudas.length > 0 && (
                    <details>
                      <summary className="small">Acordes que leí con dudas ({resumen.dudas.length})</summary>
                      <ul className="small">{resumen.dudas.map((a) => <li key={a}>{a}</li>)}</ul>
                    </details>
                  )}
                </div>
              )}
              <canvas ref={vista} className="calco-vista" role="img" aria-label="Página con los compases encontrados, numerados" />
              <div className="row">
                {!reemplazar ? (
                  <button className="primary" onClick={() => (hayAcordes(doc) ? setReemplazar(true) : armar(false))}>Armar la grilla con estos {nComp} compases</button>
                ) : (
                  <>
                    <span className="muted small">Se pierden los acordes que ya escribiste.</span>
                    <button className="primary" onClick={() => armar(false)}>Sí, reemplazar la grilla</button>
                    <button onClick={() => setReemplazar(false)}>No</button>
                  </>
                )}
                {calco.items.length > 0 && <button onClick={() => armar(true)}>Agregar al final de la grilla</button>}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
