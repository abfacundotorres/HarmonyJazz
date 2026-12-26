import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, sinAtrilAutomatico, test, verSesion } from './helpers';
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
  await expect(meta(page).getByRole('heading', { name: 'My Ideal' })).toBeVisible();
  await expect(meta(page).getByRole('button', { name: 'Empezar la sesión' })).toBeInViewport();
  await expect(sesion(page)).toBeHidden();
  await meta(page).getByText('Mis temas de la meta (0 de 8 de memoria)').click();
  await expect(meta(page)).toContainText('Quedan 168 días: un tema cada 21');
  await verSesion(page);
  await meta(page).getByRole('button', { name: '10 min' }).click();
  await expect(sesion(page).locator('> li')).toHaveCount(2);
  // las versiones para escuchar: una sugerida y un enlace propio
  await sesion(page).getByText('Elegir versiones').click();
  await sesion(page).getByRole('button', { name: /Kenny Dorham, Quiet Kenny/ }).click();
  await sesion(page).getByLabel('Otra versión de My Ideal').fill('https://example.com/my-ideal');
  await sesion(page).getByRole('button', { name: 'Agregar versión' }).click();
  await expect(sesion(page).getByRole('link', { name: 'https://example.com/my-ideal' })).toHaveAttribute('rel', /noopener/);
  await sesion(page).getByRole('button', { name: 'Ya la escuché' }).click();
  await expect(sesion(page).locator('> li')).toHaveCount(1);
  await expect(meta(page)).toContainText('Etapa 1 de 3: melodía y forma · día 1');
  expect((await leer(page, 'meta')).meta.escucha['My Ideal'].v).toHaveLength(2);
  await meta(page).getByRole('button', { name: 'Hoy sin trompeta' }).click();
  await expect(sesion(page)).toContainText('✓ Escuchado hoy');
  await meta(page).getByRole('button', { name: 'Hoy sin trompeta' }).click();
  await sesion(page).getByRole('link', { name: 'Buscar: Cargar My Ideal' }).click();
  await expect(page).toHaveURL(/#\/repertorio\?buscar=My%20Ideal/);
  await page.goto('/#/hoy');
  await expect(meta(page).getByRole('button', { name: '10 min' })).toHaveAttribute('aria-pressed', 'true');
});

test('la sesión: repaso en frío, paso que sigue, y el paso logrado avanza al siguiente', async ({ page }) => {
  await preparar(page, {
    library: { tunes: [tema('u:ideal', 'My Ideal'), tema('u:misty', 'Misty')] },
    repertorio: { 'u:ideal': { hechos: [0, 3], ultimo: HOY - 2, inicio: HOY - 5 } },
    meta: { meta: { temas: ['My Ideal', 'Misty'], inicio: HOY - 5, semanas: 12, frio: {}, largo: 10, escucha: { 'My Ideal': { v: [], d: [1, 2, 3] } } } },
  });
  await page.goto('/#/hoy');
  await verSesion(page);
  await expect(sesion(page).locator('> li')).toHaveCount(2);
  await expect(sesion(page)).toContainText('En frío: My Ideal');
  await expect(sesion(page)).toContainText('My Ideal: fundamentales');
  // abre el tema sin grilla para probarlo de memoria, sin cambiar el modo elegido en el Play-along
  await sesion(page).getByRole('link', { name: 'Abrir: En frío: My Ideal' }).click();
  await expect(page.getByText(/Modo de memoria: el acorde, la escala/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('harmonyjazz:memoria'))).toBeNull();
  await page.goto('/#/hoy');
  await verSesion(page);
  await sesion(page).getByRole('button', { name: 'Me perdí' }).click();
  await expect(meta(page).getByRole('status')).toContainText('Mañana lo intentás de nuevo');
  await expect(sesion(page).locator('> li')).toHaveCount(1);
  expect((await leer(page, 'meta')).meta.frio).toEqual({ 'u:ideal': { d: HOY, i: 1 } });
  await sesion(page).getByRole('button', { name: 'Ya me sale' }).click();
  await expect(sesion(page)).toContainText('My Ideal: guide tones');
  expect((await leer(page, 'repertorio'))['u:ideal'].hechos).toEqual([0, 1, 3]);
});

test('la lista se cambia: cuál va ahora, agregar, quitar y el plazo; si no alcanza el tiempo lo dice', async ({ page }) => {
  await preparar(page, { meta: { meta: { temas: ['My Ideal', 'Misty', 'Oleo'], inicio: HOY, semanas: 3, frio: {} } } });
  await page.goto('/#/hoy');
  await expect(meta(page)).toContainText('no alcanzan para los 3 que faltan. Mejor cerrar bien 2');
  await meta(page).getByText('Mis temas de la meta').click();
  await meta(page).getByRole('button', { name: 'Aprender ahora Oleo' }).click();
  await verSesion(page);
  await expect(sesion(page)).toContainText('Cargar Oleo');
  await meta(page).getByRole('button', { name: 'Quitar Misty de la meta' }).click();
  await meta(page).getByLabel('Título del tema para la meta').fill('Solar');
  await meta(page).getByRole('button', { name: 'Agregar a la meta' }).click();
  await meta(page).getByRole('button', { name: '+1 semana' }).click();
  await expect(meta(page)).toContainText('Plazo: 4 semanas');
  await meta(page).getByRole('button', { name: 'Pasar a tres semanas por tema (9)' }).click();
  await expect(meta(page)).toContainText('Plazo: 9 semanas');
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

test('primera toma y toma de ahora: se guardan desde el Play-along y se comparan en Temas', async ({ page }) => {
  test.setTimeout(90_000);
  await sinAtrilAutomatico(page);
  await page.addInitScript((t) => localStorage.setItem('harmonyjazz:library', JSON.stringify({ tunes: [t] })), tema('u:ideal', 'My Ideal'));
  await page.goto('/#/playalong?p=u%3Aideal&toma=1');
  await page.waitForSelector('.player');
  await page.locator('.player input[type="range"]').first().fill('320');
  await page.getByRole('button', { name: /Empezar la toma/ }).click();
  await expect(page.locator('.tomaconsigna')).toContainText('Coro 1 de 3', { timeout: 15_000 });
  await page.getByRole('button', { name: /Cortar la toma/ }).click();
  await page.getByRole('button', { name: 'Guardar como primera toma' }).click();
  await expect(page.getByText(/Guardada como «primera toma»/)).toBeVisible();
  await page.goto('/#/repertorio?t=u%3Aideal');
  const card = page.getByRole('region', { name: 'My Ideal' });
  await card.getByText('Antes y ahora').click();
  await expect(card.getByLabel('Primera toma de My Ideal', { exact: true })).toHaveAttribute('src', /^blob:/);
  await expect(card).toContainText('Todavía no hay. Grabala en el Play-along');
  // sigue estando al recargar
  await page.reload();
  await card.getByText('Antes y ahora').click();
  await expect(card.getByLabel('Primera toma de My Ideal', { exact: true })).toHaveAttribute('src', /^blob:/);
  page.once('dialog', (d) => void d.accept());
  await card.getByRole('button', { name: 'Borrar la primera toma de My Ideal' }).click();
  await expect(card.getByText('Antes y ahora')).toHaveCount(0);
});

test('con dos temas aprendidos toca un miniconcierto, y al hacerlo queda anotado', async ({ page }) => {
  const sabido = { hechos: [0, 1, 2, 3, 4, 5, 6], ultimo: HOY, inicio: HOY - 30 };
  await preparar(page, {
    library: { tunes: [tema('u:ideal', 'My Ideal'), tema('u:misty', 'Misty')] },
    repertorio: { 'u:ideal': sabido, 'u:misty': sabido },
    meta: { meta: { temas: ['My Ideal', 'Misty', 'Oleo', 'Solar'], inicio: HOY - 40, semanas: 12, frio: {}, largo: 20 } },
  });
  await page.goto('/#/hoy');
  await verSesion(page);
  await expect(sesion(page)).toContainText('Miniconcierto: 2 temas');
  await sesion(page).getByRole('button', { name: 'Lo hice' }).click();
  await expect(sesion(page)).not.toContainText('Miniconcierto');
  await expect(meta(page)).toContainText('Faltan 2 temas para tu próximo miniconcierto');
  expect((await leer(page, 'meta')).meta.concierto).toBe(2);
});

test('si se empezó la meta y ese día no se estudió, se cuenta desde hoy sin perder la lista', async ({ page }) => {
  await preparar(page, { meta: { meta: { temas: ['Misty', 'Oleo'], inicio: HOY - 1, semanas: 6, frio: {}, largo: 20, sesion: HOY - 1, empezo: { Misty: HOY - 1 } } } });
  await page.goto('/#/hoy');
  await meta(page).getByText('Mis temas de la meta').click();
  await expect(meta(page)).toContainText('Quedan 41 días');
  await meta(page).getByRole('button', { name: 'Contar desde hoy' }).click();
  await expect(meta(page)).toContainText('Quedan 42 días');
  await expect(meta(page).getByRole('button', { name: 'Contar desde hoy' })).toHaveCount(0);
  expect((await leer(page, 'meta')).meta).toMatchObject({ temas: ['Misty', 'Oleo'], inicio: HOY });
  await expect(meta(page).getByRole('button', { name: 'Volver a empezar hoy' })).toBeVisible();
});

test('la revisión de la semana se abre sola, dice qué está trabado y qué hacer, y no vuelve hasta la otra', async ({ page }) => {
  await preparar(page, {
    library: { tunes: [tema('u:ideal', 'My Ideal')] },
    repertorio: { 'u:ideal': { hechos: [3], ultimo: HOY - 1, inicio: HOY - 10 } },
    caidas: { 'u:ideal': [1, 2, 2] },
    meta: { meta: { temas: ['My Ideal', 'Misty'], inicio: HOY - 10, semanas: 6, frio: {}, largo: 20, sesion: HOY - 1, empezo: { 'My Ideal': HOY - 10 }, dias: [7, 6, 5, 3, 1].map((d) => HOY - d), logros: { 'u:ideal': { 3: HOY - 8 } } } },
  });
  await page.goto('/#/hoy');
  await expect(meta(page)).toContainText('En los últimos siete días tocaste 4.');
  await expect(meta(page)).toContainText('My Ideal lleva 5 días de práctica en «la forma»');
  await expect(meta(page)).toContainText('entre los compases 1 y 4');
  await expect(meta(page).getByRole('link', { name: 'Trabajar esto' })).toHaveAttribute('href', /p=u%3Aideal/);
  const fallas = await page.evaluate(async (src) => {
    (0, eval)(src);
    const r = await (window as unknown as { axe: { run: (d: Document) => Promise<{ violations: { id: string }[] }> } }).axe.run(document);
    return r.violations.map((v) => v.id);
  }, axeSrc);
  expect(fallas).toEqual([]);
  await meta(page).getByRole('button', { name: 'Listo' }).click();
  await expect(meta(page).getByText('entre los compases 1 y 4')).toBeHidden();
  await page.reload();
  await expect(meta(page).getByRole('heading', { name: 'My Ideal' })).toBeVisible();
  await expect(meta(page).getByText('entre los compases 1 y 4')).toBeHidden();
  expect((await leer(page, 'meta')).meta.revision).toBe(HOY);
});

test('con dos temas terminados el plazo sale del ritmo real y se ajusta con un toque', async ({ page }) => {
  const listo = { hechos: [0, 1, 2, 3, 4, 5, 6], ultimo: HOY, inicio: HOY - 56 };
  await preparar(page, {
    library: { tunes: [tema('u:ideal', 'My Ideal'), tema('u:misty', 'Misty')] },
    repertorio: { 'u:ideal': listo, 'u:misty': listo },
    meta: { meta: { temas: ['My Ideal', 'Misty', 'Oleo', 'Solar'], inicio: HOY - 56, semanas: 12, frio: {}, largo: 20, logros: {}, tardo: { 'u:ideal': 26, 'u:misty': 30 } } },
  });
  await page.goto('/#/hoy');
  await meta(page).getByText('Mis temas de la meta (2 de 4').click();
  await expect(meta(page)).toContainText('Un tema te lleva unos 28: a ese ritmo entra uno de los 2 que faltan.');
  await meta(page).getByRole('button', { name: 'Ajustar el plazo a mi ritmo (16 semanas)' }).click();
  await expect(meta(page)).toContainText('a ese ritmo entran los 2 que faltan');
  await expect(meta(page)).toContainText('Plazo: 16 semanas');
});
