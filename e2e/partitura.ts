import type { Page } from '@playwright/test';
import path from 'node:path';

/** Dibuja una partitura (abcjs) y la devuelve como PNG: sirve de «foto» para probar la lectura. */
export async function partituraPng(page: Page, abc: string, ancho = 1100): Promise<Buffer> {
  const ctx = page.context();
  const hoja = await ctx.newPage();
  await hoja.setContent('<div id="p" style="background:#fff"></div>');
  await hoja.addScriptTag({ path: path.resolve('node_modules/abcjs/dist/abcjs-basic-min.js') });
  const url = await hoja.evaluate(async ([abcTexto, w]) => {
    // @ts-expect-error abcjs se carga como global
    window.ABCJS.renderAbc('p', abcTexto, { staffwidth: w, scale: 1.4, paddingleft: 10, paddingright: 10, paddingtop: 10, paddingbottom: 10 });
    const svg = document.querySelector('#p svg')! as SVGSVGElement;
    const caja = svg.getBoundingClientRect();
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    await new Promise<void>((ok, mal) => { img.onload = () => ok(); img.onerror = () => mal(new Error('svg')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml); });
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(caja.width);
    cv.height = Math.ceil(caja.height);
    const c = cv.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/png');
  }, [abc, ancho] as const);
  await hoja.close();
  return Buffer.from(url.split(',')[1], 'base64');
}

/** La misma partitura como PDF (lo imprime Chromium). */
export async function partituraPdf(page: Page, abc: string): Promise<Buffer> {
  const hoja = await page.context().newPage();
  await hoja.setContent('<body style="margin:0"><div id="p" style="background:#fff"></div></body>');
  await hoja.addScriptTag({ path: path.resolve('node_modules/abcjs/dist/abcjs-basic-min.js') });
  await hoja.evaluate((t) => {
    // @ts-expect-error abcjs se carga como global
    window.ABCJS.renderAbc('p', t, { staffwidth: 700, scale: 1, paddingleft: 20, paddingright: 20, paddingtop: 20 });
  }, abc);
  const pdf = await hoja.pdf({ format: 'A4' });
  await hoja.close();
  return pdf;
}

/** Una «foto»: la misma partitura girada unos grados, con una sombra que oscurece un lado y algo de ruido. */
export async function fotoTorcida(page: Page, png: Buffer, grados: number): Promise<Buffer> {
  const hoja = await page.context().newPage();
  const url = await hoja.evaluate(async ([b64, g]) => {
    const img = new Image();
    await new Promise<void>((ok) => { img.onload = () => ok(); img.src = 'data:image/png;base64,' + b64; });
    const cv = document.createElement('canvas');
    cv.width = img.width + 120; cv.height = img.height + 160;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, cv.width, cv.height);
    c.translate(cv.width / 2, cv.height / 2);
    c.rotate((g * Math.PI) / 180);
    c.drawImage(img, -img.width / 2, -img.height / 2);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const sombra = c.createLinearGradient(0, 0, cv.width, 0);
    sombra.addColorStop(0, 'rgba(0,0,0,0)'); sombra.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = sombra; c.fillRect(0, 0, cv.width, cv.height);
    const d = c.getImageData(0, 0, cv.width, cv.height);
    for (let i = 0; i < d.data.length; i += 4) { const r = (Math.random() - 0.5) * 26; d.data[i] += r; d.data[i + 1] += r; d.data[i + 2] += r; }
    c.putImageData(d, 0, 0);
    return cv.toDataURL('image/jpeg', 0.8);
  }, [png.toString('base64'), grados] as const);
  await hoja.close();
  return Buffer.from(url.split(',')[1], 'base64');
}

