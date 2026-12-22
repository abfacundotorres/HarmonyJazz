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
