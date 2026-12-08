import { describe, expect, it } from 'vitest';
import { analizarPagina, anguloDeGiro, binarizar, hallarBarras, hallarCasillas, hallarPentagramas, type Gris } from './pagina';

/** Una página en blanco (255) donde se dibuja con `tinta`. */
class Hoja {
  data: Uint8Array;
  constructor(public w: number, public h: number) {
    this.data = new Uint8Array(w * h).fill(235);
  }
  rect(x0: number, y0: number, x1: number, y1: number, v = 20) {
    for (let y = Math.max(0, Math.round(y0)); y <= Math.min(this.h - 1, Math.round(y1)); y++) for (let x = Math.max(0, Math.round(x0)); x <= Math.min(this.w - 1, Math.round(x1)); x++) this.data[y * this.w + x] = v;
  }
  elipse(cx: number, cy: number, rx: number, ry: number, v = 20) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = v;
  }
  gris(): Gris {
    return { w: this.w, h: this.h, data: this.data };
  }
}

/** Dibuja un pentagrama con barras en `barras` y notas en medio de cada compás. Devuelve la y de la primera línea. */
function pentagrama(h: Hoja, y: number, x0: number, x1: number, barras: number[], sp = 12) {
  for (let k = 0; k < 5; k++) h.rect(x0, y + k * sp - 1, x1, y + k * sp, 20);
  // clave de sol (mancha) a la izquierda
  h.elipse(x0 + 14, y + 2 * sp, 7, 2.2 * sp);
  const bordes = [x0, ...barras, x1];
  h.rect(x0, y - 1, x0 + 1, y + 4 * sp); // borde izquierdo
  for (const b of barras) h.rect(b - 1, y - 1, b, y + 4 * sp);
  h.rect(x1 - 1, y - 1, x1, y + 4 * sp);
  // notas: cabeza + plica, de manera que alguna plica cruce casi todo el pentagrama
  for (let i = 0; i + 1 < bordes.length; i++) {
    const a = bordes[i] + (i === 0 ? 40 : 14), z = bordes[i + 1] - 14;
    const n = Math.max(1, Math.floor((z - a) / 28));
    for (let j = 0; j < n; j++) {
      const cx = a + 10 + j * 28, cy = y + ((i + j) % 5) * sp + (j % 2 ? 0 : sp / 2);
      h.elipse(cx, cy, 7, 5);
      h.rect(cx + 6, cy - 3.5 * sp, cx + 7, cy); // plica hacia arriba
    }
  }
  // texto de acordes arriba del pentagrama
  for (let i = 0; i + 1 < bordes.length; i++) h.rect(bordes[i] + 20, y - 3 * sp, bordes[i] + 38, y - 1.4 * sp, 30);
}

describe('hallar pentagramas', () => {
  it('encuentra cada pentagrama con sus cinco líneas y su separación', () => {
    const h = new Hoja(900, 700);
    pentagrama(h, 100, 40, 860, [300, 560]);
    pentagrama(h, 300, 40, 860, [300, 560]);
    pentagrama(h, 500, 40, 860, [300]);
    const p = hallarPentagramas(binarizar(h.gris()));
    expect(p).toHaveLength(3);
    expect(p[0].sp).toBeCloseTo(12, 0);
    expect(Math.round(p[1].lineas[0])).toBeGreaterThanOrEqual(298);
    expect(p[0].x0).toBeLessThanOrEqual(42);
    expect(p[0].x1).toBeGreaterThanOrEqual(858);
  });
  it('una página sin pentagramas no da nada', () => {
    const h = new Hoja(500, 400);
    h.elipse(250, 200, 40, 30);
    expect(hallarPentagramas(binarizar(h.gris()))).toEqual([]);
  });
});

describe('hallar barras de compás', () => {
  it('encuentra las barras y los bordes, y no confunde las plicas con barras', () => {
    const h = new Hoja(900, 400);
    pentagrama(h, 150, 40, 860, [250, 450, 650]);
    const bin = binarizar(h.gris());
    const [p] = hallarPentagramas(bin);
    const xs = hallarBarras(bin, p);
    expect(xs).toHaveLength(5);
    [40, 250, 450, 650, 860].forEach((x, i) => expect(Math.abs(xs[i] - x)).toBeLessThanOrEqual(3));
  });
  it('una barra doble o de repetición cuenta como una sola', () => {
    const h = new Hoja(900, 400);
    pentagrama(h, 150, 40, 860, [250, 450]);
    h.rect(255, 149, 256, 150 + 48); // segunda barra pegada a la de 250
    const bin = binarizar(h.gris());
    const [p] = hallarPentagramas(bin);
    expect(hallarBarras(bin, p)).toHaveLength(4);
  });
});

describe('analizar página', () => {
  const armar = () => {
    const h = new Hoja(1000, 900);
    pentagrama(h, 150, 40, 960, [290, 500, 720]);
    pentagrama(h, 400, 40, 960, [300, 520, 740]);
    pentagrama(h, 650, 40, 960, [330, 640]);
    return h;
  };
  it('devuelve los compases en orden de lectura con su banda de recorte', () => {
    const r = analizarPagina(armar().gris(), { max: 1000 });
    expect(r.pentagramas).toHaveLength(3);
    expect(r.compases.map((c) => c.sistema)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2]);
    for (const c of r.compases) {
      expect(c.x1).toBeGreaterThan(c.x0);
      expect(c.y1).toBeGreaterThan(c.y0);
    }
    // la banda incluye el texto de acordes de arriba
    expect(r.compases[0].y0).toBeLessThan(150 - 12 * 3);
  });
  it('endereza una hoja inclinada (≈1,5°) y encuentra los mismos compases', () => {
    const h = armar();
    const t = Math.tan((1.5 * Math.PI) / 180);
    // se inclina la hoja: cada columna baja x·t
    const g = h.gris();
    const out = new Uint8Array(g.w * g.h).fill(235);
    for (let x = 0; x < g.w; x++) for (let y = 0; y < g.h; y++) {
      const yy = y - Math.round(x * t);
      if (yy >= 0 && yy < g.h) out[y * g.w + x] = g.data[yy * g.w + x];
    }
    const r = analizarPagina({ w: g.w, h: g.h, data: out }, { max: 1000 });
    expect(Math.abs(r.angulo - 1.5)).toBeLessThanOrEqual(0.4);
    expect(r.pentagramas).toHaveLength(3);
    expect(r.compases).toHaveLength(11);
  });
  it('con luz despareja (sombra a un lado) y algo de ruido sigue encontrando todo', () => {
    const h = armar();
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < h.h; y++) for (let x = 0; x < h.w; x++) {
      const sombra = 1 - 0.45 * (x / h.w); // se oscurece hacia la derecha
      const v = h.data[y * h.w + x] * sombra + (azar() - 0.5) * 24;
      h.data[y * h.w + x] = Math.max(0, Math.min(255, v));
    }
    const r = analizarPagina(h.gris(), { max: 1000, enderezar: false });
    expect(r.pentagramas).toHaveLength(3);
    expect(r.compases).toHaveLength(11);
  });
  it('una hoja derecha da ángulo ≈ 0', () => {
    expect(Math.abs(anguloDeGiro(binarizar(armar().gris())))).toBeLessThanOrEqual(0.1);
  });
});


describe('hallar casillas (corchetes de «1.» y «2.»)', () => {
  it('encuentra un corchete sobre el pentagrama y no confunde una ligadura o el texto', () => {
    const h = new Hoja(900, 500);
    pentagrama(h, 250, 40, 860, [250, 450, 650]);
    // corchete «1.»: trazo horizontal 6 espacios arriba y marca que baja en el extremo izquierdo
    const top = 250;
    h.rect(450, top - 6 * 12, 650, top - 6 * 12 + 1);
    h.rect(450, top - 6 * 12, 451, top - 3.5 * 12);
    // una ligadura: arco bajo y corto, no es un corchete
    for (let x = 100; x < 200; x++) h.rect(x, top - 2.5 * 12 - Math.round(((x - 150) / 50) ** 2 * 8), x, top - 2.5 * 12 - Math.round(((x - 150) / 50) ** 2 * 8));
    const bin = binarizar(h.gris());
    const [p] = hallarPentagramas(bin);
    const c = hallarCasillas(bin, p);
    expect(c).toHaveLength(1);
    expect(c[0].x0).toBeGreaterThanOrEqual(446);
    expect(c[0].x0).toBeLessThanOrEqual(454);
    expect(c[0].x1 - c[0].x0).toBeGreaterThanOrEqual(190);
  });
  it('sin corchetes no devuelve nada', () => {
    const h = new Hoja(900, 400);
    pentagrama(h, 200, 40, 860, [300, 560]);
    const bin = binarizar(h.gris());
    expect(hallarCasillas(bin, hallarPentagramas(bin)[0])).toEqual([]);
  });
});
