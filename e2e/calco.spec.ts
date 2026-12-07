import { expect, test } from './helpers';
import type { Page } from '@playwright/test';
import path from 'node:path';

/** Dibuja una partitura (abcjs) y la devuelve como PNG: sirve de «foto» para probar la lectura. */
async function partituraPng(page: Page, abc: string, ancho = 1100): Promise<Buffer> {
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
async function partituraPdf(page: Page, abc: string): Promise<Buffer> {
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
async function fotoTorcida(page: Page, png: Buffer, grados: number): Promise<Buffer> {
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

const ABC = `X:1
M:4/4
L:1/8
K:C
"Dm7"D2 F2 A2 c2 | "G7"B2 d2 f2 g2 | "Cmaj7"e4 c2 A2 | "A7"^c2 e2 g2 a2 |
"Dm7"f2 d2 A2 F2 | "G7"G2 B2 d2 f2 | "Cmaj7"e2 c2 G2 E2 | C8 |]`;

async function abrirEditor(page: Page) {
  await page.goto('/#/repertorio');
  await page.locator('.library > details > summary').click();
}

test.describe('calcar de una partitura', () => {
  test('una foto de una partitura de 8 compases en 2 líneas arma una grilla de 8 y muestra el recorte de cada compás', async ({ page }) => {
    const png = await partituraPng(page, ABC);
    await abrirEditor(page);
    await page.locator('details.calco-det > summary').click();
    await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'partitura.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByText(/Encontré/)).toContainText('8 compases en 2 pentagramas', { timeout: 20_000 });
    await page.getByRole('button', { name: /Armar la grilla con estos 8 compases/ }).click();
    await expect(page.locator('.ced-bar:not(.add)')).toHaveCount(8);
    // al elegir un compás se ve su recorte; cambia al pasar a otro
    await page.locator('.ced-bar:not(.add)').nth(2).click();
    const barra = page.locator('.calco-barra');
    await expect(barra).toContainText('Compás 3 · imagen 3 de 8');
    await expect(barra.locator('canvas.calco-recorte')).toBeVisible();
    const a = await barra.locator('canvas.calco-recorte').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await page.locator('.ced-bar:not(.add)').nth(5).click();
    await expect(barra).toContainText('Compás 6 · imagen 6 de 8');
    const b = await barra.locator('canvas.calco-recorte').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    expect(a).not.toBe(b);
    // el recorte tiene tinta (no es una imagen en blanco)
    expect(await barra.locator('canvas.calco-recorte').evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 100) n++;
      return n;
    })).toBeGreaterThan(200);
  });

  test('una imagen sin pentagramas lo dice y no toca la grilla', async ({ page }) => {
    const png = await page.evaluate(() => {
      const cv = document.createElement('canvas');
      cv.width = 400; cv.height = 300;
      const c = cv.getContext('2d')!;
      c.fillStyle = '#fff'; c.fillRect(0, 0, 400, 300);
      c.fillStyle = '#000'; c.fillRect(100, 100, 200, 60);
      return cv.toDataURL('image/png');
    }).catch(() => null);
    expect(png).not.toBeNull();
    await abrirEditor(page);
    await page.locator('details.calco-det > summary').click();
    await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'nada.png', mimeType: 'image/png', buffer: Buffer.from(png!.split(',')[1], 'base64') });
    await expect(page.getByText(/No encontré pentagramas/)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.ced-bar:not(.add)')).toHaveCount(1);
  });

  test('un archivo que no es PDF ni imagen se rechaza con un mensaje', async ({ page }) => {
    await abrirEditor(page);
    await page.locator('details.calco-det > summary').click();
    await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'cosa.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    await expect(page.getByRole('alert')).toContainText('Elegí un PDF o una imagen');
  });

  test('un PDF se lee igual: encuentra los compases de la página', async ({ page }) => {
    const pdf = await partituraPdf(page, ABC);
    await abrirEditor(page);
    await page.locator('details.calco-det > summary').click();
    await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'tema.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(page.getByText(/Encontré/)).toContainText('8 compases', { timeout: 30_000 });
    await page.getByRole('button', { name: /Armar la grilla con estos 8 compases/ }).click();
    await expect(page.locator('.ced-bar:not(.add)')).toHaveCount(8);
  });

  test('una foto girada 2° y con sombra se endereza y da los mismos compases', async ({ page }) => {
    const png = await partituraPng(page, ABC);
    const foto = await fotoTorcida(page, png, 2);
    await abrirEditor(page);
    await page.locator('details.calco-det > summary').click();
    await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: foto });
    await expect(page.getByText(/Encontré/)).toContainText('8 compases en 2 pentagramas', { timeout: 30_000 });
    await expect(page.getByText(/enderecé la hoja/)).toBeVisible();
  });

  test('si falta un compás en la imagen se corrige: dividir un compás y correr la imagen', async ({ page }) => {
    const png = await partituraPng(page, ABC);
    await abrirEditor(page);
    await page.locator('details.calco-det > summary').click();
    await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'partitura.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByText(/Encontré/)).toContainText('8 compases', { timeout: 20_000 });
    await page.getByRole('button', { name: /Armar la grilla/ }).click();
    const barra = page.locator('.calco-barra');
    await page.locator('.ced-bar:not(.add)').nth(0).click();
    await expect(barra).toContainText('imagen 1 de 8');
    await barra.getByRole('button', { name: 'Dividir en dos' }).click();
    await expect(barra).toContainText('imagen 1 de 9');
    await barra.getByRole('button', { name: 'Unir con el siguiente' }).click();
    await expect(barra).toContainText('imagen 1 de 8');
    await barra.getByRole('button', { name: /Mostrar el compás siguiente/ }).click();
    await expect(barra).toContainText('imagen 2 de 8');
  });
});

