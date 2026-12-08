/**
 * «Leer la partitura»: reconocimiento óptico de música (homr, vía homr-web) que corre en el navegador, sin servidor. Lee una página
 * (foto o escaneo) y devuelve el MusicXML de las notas y los textos que hay sobre cada pentagrama (los acordes). Se carga bajo demanda:
 * la biblioteca, OpenCV y los modelos (~190 MB, en `omr/`) no entran en la instalación; se bajan la primera vez y el navegador los guarda.
 */
import type { Recognizer } from 'homr-web';

export interface TextoLeido {
  staff: number;
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface PaginaLeida {
  musicXml: string;
  textos: TextoLeido[];
  /** Posición de cada `<note>` del MusicXML (x normalizada), o null. */
  columnas: (number | null)[];
  /** Cuántos compases vio mi propio detector en cada pentagrama (y = altura de su primera línea, 0–1). Sirve para repartir compases que el lector juntó. */
  compasesVistos?: { y: number; n: number }[];
  /** Corchetes de casilla («1.», «2.») detectados en la imagen, con coordenadas de la página (0–1). El lector no los lee. */
  casillas?: { y: number; x0: number; x1: number }[];
  /** Parte de la página que leyó el lector: las columnas y los pentagramas están normalizados por este recorte. */
  recorte: { x0: number; x1: number; y0: number; y1: number };
  /** Pentagramas (cx, cy, w, h normalizados por el recorte), de arriba abajo. */
  pentagramas: { cx: number; cy: number; w: number; h: number }[];
}
export interface Avance {
  etapa: string;
  hecho: number;
  total: number;
}

let reconocedor: Promise<Recognizer> | null = null;

async function obtener(): Promise<Recognizer> {
  if (!reconocedor) {
    reconocedor = (async () => {
      const { createRecognizer } = await import('homr-web');
      const base = new URL('omr/', document.baseURI);
      // sin WebGPU: los modelos fp16 no se hospedan (pesan el doble) y WebAssembly anda en cualquier celular
      return createRecognizer({ baseUrl: base, prefer: 'wasm-threads', wasmPaths: new URL('ort/', base) });
    })();
    reconocedor.catch(() => (reconocedor = null));
  }
  return reconocedor;
}

/** Lee una página. Devuelve el resultado o un mensaje de por qué no se pudo. */
export async function leerPartitura(imagen: Blob, alAvanzar?: (a: Avance) => void, senal?: AbortSignal): Promise<PaginaLeida | string> {
  let r: Recognizer;
  try {
    r = await obtener();
  } catch (e) {
    return `No pude iniciar el lector de partituras: ${(e as Error).message}`;
  }
  const res = await r.recognizePage(imagen, {
    minTextScore: 0.3,
    signal: senal,
    onProgress: (p) => alAvanzar?.({ etapa: p.stage, hecho: p.done, total: p.total }),
  });
  if (!res.ok) {
    const msg: Record<string, string> = {
      not_music: 'No encontré pentagramas ni notas en la imagen.',
      bad_input: 'No pude abrir la imagen.',
      tablature_only: 'La página es sólo tablatura: no tiene notas para leer.',
      engine_missing: `Faltan los archivos del lector de partituras (modelos). Probá de nuevo con conexión. ${String(res.log).slice(-300)}`,
      cancelled: 'Lectura cancelada.',
      busy: 'Ya estoy leyendo otra página.',
    };
    return msg[res.error] ?? `No pude leer la partitura (${res.error}): ${String(res.log).slice(-400)}`;
  }
  return {
    musicXml: res.musicXml,
    textos: res.texts.map((t) => ({ staff: t.staff, text: t.text, x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1 })),
    columnas: [...(res.noteColumns ?? [])],
    recorte: res.crop ? { x0: res.crop.x0, x1: res.crop.x1, y0: res.crop.y0, y1: res.crop.y1 } : { x0: 0, x1: 1, y0: 0, y1: 1 },
    pentagramas: res.staves.map((s) => ({ cx: s.cx, cy: s.cy, w: s.w, h: s.h })),
  };
}

export function liberarLector(): void {
  const p = reconocedor;
  reconocedor = null;
  void p?.then((r) => r.dispose()).catch(() => {});
}
