import { aGrises, type Gris } from './pagina';

/** Una partitura abierta: un PDF (varias páginas) o una imagen (una). */
export interface Archivo {
  nombre: string;
  paginas: number;
  /** Dibuja la página (1…n) y la devuelve en grises, con su lado mayor de unos 2400 px. */
  pagina: (n: number) => Promise<Gris>;
  cerrar: () => void;
}

const LADO = 2400;
export const MAX_BYTES = 40 * 1024 * 1024;
export const MAX_PAGINAS = 60;

function dePixeles(canvas: HTMLCanvasElement): Gris {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return aGrises(data, canvas.width, canvas.height);
}

/** Abre un PDF o una imagen (foto o escaneo). Lanza un Error con un mensaje para mostrar si no se puede. */
export async function abrirArchivo(f: File): Promise<Archivo> {
  if (f.size > MAX_BYTES) throw new Error('El archivo pesa más de 40 MB: probá con una sola página o una foto más chica.');
  const esPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  if (esPdf) {
    // el lector de PDF (y su worker) se traen recién ahora: no pesan en el resto de la app
    const pdfjs = await import('pdfjs-dist');
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = worker;
    const tarea = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) });
    let doc;
    try {
      doc = await tarea.promise;
    } catch {
      throw new Error('No pude abrir ese PDF (¿está protegido o dañado?).');
    }
    if (doc.numPages > MAX_PAGINAS) {
      void tarea.destroy();
      throw new Error(`El PDF tiene ${doc.numPages} páginas (máximo ${MAX_PAGINAS}): cortá las que necesitás.`);
    }
    return {
      nombre: f.name,
      paginas: doc.numPages,
      pagina: async (n) => {
        const p = await doc.getPage(n);
        const base = p.getViewport({ scale: 1 });
        const escala = LADO / Math.max(base.width, base.height);
        const vp = p.getViewport({ scale: escala });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await p.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
        return dePixeles(canvas);
      },
      cerrar: () => void tarea.destroy(),
    };
  }
  if (!f.type.startsWith('image/')) throw new Error('Elegí un PDF o una imagen (foto o escaneo).');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f); // respeta la orientación de la foto
  } catch {
    throw new Error('No pude abrir esa imagen.');
  }
  return {
    nombre: f.name,
    paginas: 1,
    pagina: async () => {
      const k = Math.min(1, LADO / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * k);
      canvas.height = Math.round(bmp.height * k);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      return dePixeles(canvas);
    },
    cerrar: () => bmp.close(),
  };
}
