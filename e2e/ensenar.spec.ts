import { abrirEstudio, expect, test } from './helpers';
import type { Page } from '@playwright/test';

// Lo que enseña a tocar: retos verificados por el micrófono, retos de solo, motivo, cuatros alternados y diagnóstico.
const TEMA = { id: 'u:ensenar', name: 'Tema de práctica', composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7', tempo: 120, style: 'swing' };
const conTema = (page: Page) => page.addInitScript((t) => localStorage.setItem('harmonyjazz:library', JSON.stringify({ tunes: [t] })), TEMA);
const abrir = async (page: Page) => {
  await conTema(page);
  await page.goto('/#/playalong?p=u:ensenar');
  await page.waitForSelector('.board');
};

test('el reto del micrófono se puede pedir con fundamentales o con guide tones', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Activar micrófono' }).click();
  const grupo = page.getByRole('group', { name: 'Qué tocar en el reto' });
  await expect(grupo.getByRole('button', { name: 'Guide tones' })).toHaveAttribute('aria-pressed', 'true');
  await grupo.getByRole('button', { name: 'Fundamentales' }).click();
  await expect(page.getByText('Reto fundamentales')).toBeVisible();
  await expect(page.getByText(/fundamental de cada acorde/)).toBeVisible();
});

test('retos de solo: muestra la consigna y pide una toma antes de evaluar', async ({ page }) => {
  await abrir(page);
  await abrirEstudio(page);
  const det = page.locator('section.plegable > details', { has: page.getByRole('heading', { name: 'Retos de solo' }) });
  if (!(await det.evaluate((d) => (d as HTMLDetailsElement).open))) await det.locator('> summary').click();
  await expect(page.getByText(/Reto 1: Frases con aire/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Evaluar mi última toma' })).toBeDisabled();
  await expect(page.getByText(/Todavía no hay una toma/)).toBeVisible();
  await page.getByRole('button', { name: 'Probar otro reto' }).click();
  await expect(page.getByText(/Reto 2: Aterrizar en la 3.ª o la 7.ª/)).toBeVisible();
});

const abrirPlegable = async (page: Page, titulo: string) => {
  const det = page.locator('section.plegable > details', { has: page.getByRole('heading', { name: titulo }) });
  if (!(await det.evaluate((d) => (d as HTMLDetailsElement).open))) await det.locator('> summary').click();
};

test('motivo y desarrollo: propone un motivo, se puede oír y cambiar', async ({ page }) => {
  await abrir(page);
  await abrirEstudio(page);
  await abrirPlegable(page, 'Motivo y desarrollo');
  const motivo = page.getByText(/Tu motivo \(como lo leés\)/);
  await expect(motivo).toBeVisible();
  const antes = await motivo.innerText();
  const oir = page.getByRole('button', { name: /Oírlo con el acompañamiento/ });
  await oir.click();
  await expect(page.getByRole('button', { name: /Dejar de oírlo/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Otro motivo' }).click();
  await expect(page.getByRole('button', { name: /Oírlo con el acompañamiento/ })).toBeVisible();
  await expect(motivo).not.toHaveText(antes);
  await expect(page.getByRole('button', { name: 'Evaluar mi última toma' }).first()).toBeDisabled();
});

test('cuatros con la app: se activan y avisan que hace falta una toma para evaluar', async ({ page }) => {
  await conTema(page);
  await page.goto('/#/playalong?p=u:ensenar');
  await page.waitForSelector('.board');
  await abrirEstudio(page);
  await abrirPlegable(page, 'Cuatros con la app');
  const btn = page.getByRole('button', { name: /Que la app toque sus cuatros/ });
  await btn.click();
  await expect(page.getByRole('button', { name: /Sin la app/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Dale play al acompañamiento/)).toBeVisible();
  // cambiar un ajuste no los apaga; cambiar de tonalidad sí (las frases ya no serían de esos acordes)
  await page.getByRole('group', { name: 'Largo de cada turno' }).getByRole('button', { name: '2 compases' }).click();
  await page.getByLabel('Frases de la app').selectOption('bebop');
  await expect(page.getByText(/llegan por semitono/)).toBeVisible();
  await page.getByRole('button', { name: 'Otras frases' }).click();
  await expect(page.getByRole('button', { name: /Sin la app/ })).toBeVisible();
  await page.evaluate(() => { window.location.hash = '/playalong?p=u:ensenar&k=F'; });
  await expect(page.getByRole('button', { name: /Que la app toque sus cuatros/ })).toBeVisible();
  await page.getByRole('button', { name: /Que la app toque sus cuatros/ }).click();
  // el motivo y los cuatros no suenan a la vez: encender uno apaga el otro
  await abrirPlegable(page, 'Motivo y desarrollo');
  await page.getByRole('button', { name: /Oírlo con el acompañamiento/ }).click();
  await expect(page.getByRole('button', { name: /Que la app toque sus cuatros/ })).toBeVisible();
});

test('tu solo en números: sin tomas explica cómo empezar y con tomas dice qué practicar primero', async ({ page }) => {
  await page.goto('/#/progreso');
  await abrirPlegable(page, 'Tu solo en números');
  await expect(page.getByText(/Todavía no hay tomas para analizar/)).toBeVisible();
  const reg = (d: number) => ({ d, n: 40, g: 20, f: 70, e: 80, c: 70, s: 40, a: 4, r: 20, p: 8 });
  await page.evaluate((r) => localStorage.setItem('harmonyjazz:solos', JSON.stringify({ 'u:x': r })), [reg(20000), reg(20001), reg(20002)]);
  await page.reload();
  await abrirPlegable(page, 'Tu solo en números');
  await expect(page.getByText('Qué practicar primero')).toBeVisible();
  await expect(page.getByText(/Aterrizar en guide tones/).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Aterrizar en la 3.ª o la 7.ª/ })).toBeVisible();
});

test('sordina: se elige en el afinador y en Más, y queda guardada', async ({ page }) => {
  await page.goto('/#/escucha');
  const sel = page.getByLabel('Sordina de la trompeta');
  await expect(sel).toHaveValue('ninguna');
  await sel.selectOption('practica');
  await expect(page.getByText(/Volumen muy bajo/)).toBeVisible();
  await page.goto('/#/mas');
  await expect(page.getByLabel('Sordina de la trompeta')).toHaveValue('practica');
  await page.reload();
  await expect(page.getByLabel('Sordina de la trompeta')).toHaveValue('practica');
});

test('prueba de auriculares: sin acompañamiento sonando, la prueba lo dice', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Activar micrófono' }).click();
  await page.getByRole('button', { name: /Probar si el micrófono capta el acompañamiento/ }).click();
  await expect(page.getByText(/no toques durante 6 segundos/)).toBeVisible();
  await expect(page.getByText(/No sonó el acompañamiento durante la prueba/)).toBeVisible({ timeout: 12_000 });
});

test('motivo: se ve en partitura', async ({ page }) => {
  await abrir(page);
  await abrirEstudio(page);
  await abrirPlegable(page, 'Motivo y desarrollo');
  await expect(page.locator('section.plegable', { has: page.getByRole('heading', { name: 'Motivo y desarrollo' }) }).locator('svg').first()).toBeVisible();
});

test('dictado: también se puede tocar la frase con la trompeta y se corrige', async ({ page }) => {
  await page.goto('/#/oido');
  await page.getByRole('button', { name: 'Dictar una frase' }).click();
  const tocala = page.getByRole('button', { name: /Tocala con la trompeta/ });
  await expect(tocala).toBeEnabled({ timeout: 30_000 });
  await tocala.click();
  await expect(page.getByText(/Te escucho: tocá la frase/)).toBeVisible();
  await page.getByRole('button', { name: /Listo/ }).click();
  await expect(page.getByText(/0 de \d+ notas bien/)).toBeVisible();
});

test('cuatros: el atril, que se abre al dar play, dice de quién es el turno', async ({ page }) => {
  await abrir(page);
  await abrirEstudio(page);
  await abrirPlegable(page, 'Cuatros con la app');
  await page.getByRole('group', { name: 'Largo de cada turno' }).getByRole('button', { name: '2 compases' }).click();
  await page.getByRole('group', { name: 'Quién empieza los cuatros' }).getByRole('button', { name: 'Yo' }).click();
  await page.getByRole('button', { name: /Que la app toque sus cuatros/ }).click();
  await page.locator('.player input[type="range"]').first().fill('200');
  await page.getByRole('button', { name: 'Reproducir' }).click();
  const consigna = page.locator('.atril-consigna');
  await expect(consigna).toHaveText('👉 Tu turno: contestá');
  await expect(consigna).toHaveText('🎺 Turno de la app: escuchá');
  await expect(consigna).toHaveText('👉 Tu turno: contestá');
  // la cabecera entra entera en la pantalla del celular
  const caja = await page.getByRole('button', { name: 'Cerrar el modo atril' }).boundingBox();
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(390);
});
