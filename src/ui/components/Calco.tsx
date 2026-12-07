import { useEffect, useRef } from 'react';
import type { Bin, Compas } from '../../omr/pagina';

/** Un compás de la partitura escaneada, listo para mostrarse: la imagen de su página (ya enderezada) y el rectángulo que le toca. */
export interface ItemCalco {
  fuente: HTMLCanvasElement;
  c: Compas;
}
export interface Calco {
  items: ItemCalco[];
  /** Cuántos lugares se corre la imagen respecto de los compases de la grilla (si la detección se salteó o inventó uno). */
  desfase: number;
}
export const CALCO_VACIO: Calco = { items: [], desfase: 0 };

/** Dibuja la imagen binarizada (tinta negra sobre papel blanco) en un canvas. */
export function canvasDeBin(b: Bin): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = b.w;
  cv.height = b.h;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(b.w, b.h);
  for (let i = 0; i < b.data.length; i++) {
    const v = b.data[i] ? 20 : 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

/** Une dos compases consecutivos de la imagen en uno. */
export const unirItems = (items: ItemCalco[], i: number): ItemCalco[] => {
  const a = items[i], b = items[i + 1];
  if (!a || !b || a.fuente !== b.fuente || a.c.sistema !== b.c.sistema) return items;
  const c = { ...a.c, x1: b.c.x1 };
  return [...items.slice(0, i), { fuente: a.fuente, c }, ...items.slice(i + 2)];
};
/** Parte un compás de la imagen en dos mitades. */
export const dividirItem = (items: ItemCalco[], i: number): ItemCalco[] => {
  const a = items[i];
  if (!a) return items;
  const mid = Math.round((a.c.x0 + a.c.x1) / 2);
  return [...items.slice(0, i), { fuente: a.fuente, c: { ...a.c, x1: mid } }, { fuente: a.fuente, c: { ...a.c, x0: mid } }, ...items.slice(i + 1)];
};

/** Muestra el recorte de un compás de la partitura escaneada. */
export function RecorteCompas({ item, etiqueta }: { item: ItemCalco | undefined; etiqueta: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !item) return;
    const { fuente, c } = item;
    const pad = 6;
    const x0 = Math.max(0, c.x0 - pad), x1 = Math.min(fuente.width, c.x1 + pad);
    const y0 = Math.max(0, c.y0), y1 = Math.min(fuente.height, c.y1);
    cv.width = Math.max(1, x1 - x0);
    cv.height = Math.max(1, y1 - y0);
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(fuente, x0, y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
  }, [item]);
  return item ? <canvas ref={ref} className="calco-recorte" role="img" aria-label={etiqueta} /> : <p className="muted small">No hay más compases en la imagen.</p>;
}
