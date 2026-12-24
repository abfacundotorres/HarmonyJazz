import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from './helpers';
import type { Page } from '@playwright/test';

// Hoy → Mi meta: ocho temas de memoria, con una sesión armada según el tiempo que hay.
const axeSrc = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const tema = (id: string, name: string) => ({ id, name, composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7 | Cmaj7 | Cmaj7', tempo: 120, style: 'swing' });
const HOY = Math.floor(Date.UTC(2026, 11, 28) / 86400000);
const preparar = async (page: Page, datos: Record<string, unknown>) => {
  await page.clock.setFixedTime(new Date(2026, 11, 28, 12));
  await page.addInitScript((d) => { for (const [k, v] of Object.entries(d)) if (!localStorage.getItem('harmonyjazz:' + k)) localStorage.setItem('harmonyjazz:' + k, JSON.stringify(v)); }, datos);
};
const meta = (page: Page) => page.getByRole('region', { name: 'Mi meta' });
const sesion = (page: Page) => meta(page).getByRole('list', { name: 'La sesión de hoy' });
const leer = (page: Page, k: string) => page.evaluate((c) => JSON.parse(localStorage.getItem('harmonyjazz:' + c)!), k);

test('se empieza con un toque, propone ocho temas y lo primero es cargar el que va', async ({ page }) => {
  await preparar(page, {});
  await page.goto('/#/hoy');
  await meta(page).getByRole('button', { name: 'Empezar la meta' }).click();
  await expect(meta(page).getByRole('heading', { name: '0 de 8 temas de memoria' })).toBeVisible();
  await expect(meta(page)).toContainText('Quedan 84 días: un tema cada 10');
  await meta(page).getByRole('button', { name: '10 min' }).click();
  await expect(sesion(page).locator('> li')).toHaveCount(1);
  await sesion(page).getByRole('link', { name: 'Buscar: Cargar My Ideal' }).click();
  await expect(page).toHaveURL(/#\/repertorio\?buscar=My%20Ideal/);
  await page.goto('/#/hoy');
  await expect(meta(page).getByRole('button', { name: '10 min' })).toHaveAttribute('aria-pressed', 'true');
});

test('la sesión: repaso en frío, paso que sigue, y el paso logrado avanza al siguiente', async ({ page }) => {
  await preparar(page, {
    library: { tunes: [tema('u:ideal', 'My Ideal'), tema('u:misty', 'Misty')] },
    repertorio: { 'u:ideal': { hechos: [0], ultimo: HOY - 2, inicio: HOY - 5 } },
    meta: { meta: { temas: ['My Ideal', 'Misty'], inicio: HOY - 5, semanas: 12, frio: {}, largo: 10 } },
  });
  await page.goto('/#/hoy');
  await expect(sesion(page).locator('> li')).toHaveCount(2);
  await expect(sesion(page)).toContainText('En frío: My Ideal');
  await expect(sesion(page)).toContainText('My Ideal: fundamentales');
  // abre el tema sin grilla para probarlo de memoria, sin cambiar el modo elegido en el Play-along
  await sesion(page).getByRole('link', { name: 'Abrir: En frío: My Ideal' }).click();
  await expect(page.getByText(/Modo de memoria: el acorde, la escala/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('harmonyjazz:memoria'))).toBeNull();
  await page.goto('/#/hoy');
  await sesion(page).getByRole('button', { name: 'Me perdí' }).click();
  await expect(meta(page).getByRole('status')).toContainText('Mañana lo intentás de nuevo');
  await expect(sesion(page).locator('> li')).toHaveCount(1);
  expect((await leer(page, 'meta')).meta.frio).toEqual({ 'u:ideal': { d: HOY, i: 1 } });
  await sesion(page).getByRole('button', { name: 'Ya me sale' }).click();
  await expect(sesion(page)).toContainText('My Ideal: guide tones');
  expect((await leer(page, 'repertorio'))['u:ideal'].hechos).toEqual([0, 1]);
});

test('la lista se cambia: cuál va ahora, agregar, quitar y el plazo; si no alcanza el tiempo lo dice', async ({ page }) => {
  await preparar(page, { meta: { meta: { temas: ['My Ideal', 'Misty', 'Oleo'], inicio: HOY, semanas: 2, frio: {} } } });
  await page.goto('/#/hoy');
  await expect(meta(page)).toContainText('no alcanzan para los 3 que faltan. Mejor cerrar bien 2');
  await meta(page).getByText('Mis temas de la meta').click();
  await meta(page).getByRole('button', { name: 'Aprender ahora Oleo' }).click();
  await expect(sesion(page)).toContainText('Cargar Oleo');
  await meta(page).getByRole('button', { name: 'Quitar Misty de la meta' }).click();
  await meta(page).getByLabel('Título del tema para la meta').fill('Solar');
  await meta(page).getByRole('button', { name: 'Agregar a la meta' }).click();
  await meta(page).getByRole('button', { name: '+1 semana' }).click();
  await expect(meta(page)).toContainText('Plazo: 3 semanas');
  expect((await leer(page, 'meta')).meta.temas).toEqual(['Oleo', 'My Ideal', 'Solar']);
  await meta(page).getByLabel('Título del tema para la meta').fill('There Will Never Be Another You');
  await meta(page).getByRole('button', { name: 'Agregar a la meta' }).click();
  const caja = (await meta(page).getByRole('button', { name: 'Quitar There Will Never Be Another You de la meta' }).boundingBox())!;
  expect(caja.x + caja.width).toBeLessThanOrEqual(380);
  // accesible y sin desbordar en el celular, con todo abierto
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const fallas = await page.evaluate(async (src) => {
    (0, eval)(src);
    const r = await (window as unknown as { axe: { run: (d: Document) => Promise<{ violations: { id: string }[] }> } }).axe.run(document);
    return r.violations.map((v) => v.id);
  }, axeSrc);
  expect(fallas).toEqual([]);
});

test('tras varios días sin tocar propone volver con una sesión corta', async ({ page }) => {
  await preparar(page, { meta: { meta: { temas: ['Misty'], inicio: HOY - 20, semanas: 12, frio: {}, largo: 60, sesion: HOY - 9 } } });
  await page.goto('/#/hoy');
  await expect(meta(page)).toContainText('Volvés después de 9 días');
  await expect(meta(page).getByRole('button', { name: '10 min' })).toHaveAttribute('aria-pressed', 'true');
});
