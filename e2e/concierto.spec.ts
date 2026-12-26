import type { Page } from '@playwright/test';
import { expect, test, verSesion } from './helpers';

const HOY = Math.floor(Date.now() / 86400000);
const tema = (id: string, name: string) => ({ id, name, composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7', tempo: 320, style: 'swing' });
const sabido = { hechos: [0, 1, 2, 3, 4, 5, 6], ultimo: HOY - 5, inicio: HOY - 30 };
const preparar = (page: Page, extra: Record<string, unknown> = {}) =>
  page.addInitScript((datos) => {
    for (const [k, v] of Object.entries(datos)) if (localStorage.getItem(`harmonyjazz:${k}`) === null) localStorage.setItem(`harmonyjazz:${k}`, JSON.stringify(v));
  }, {
    library: { tunes: [tema('u:ideal', 'My Ideal'), tema('u:misty', 'Misty'), tema('u:solar', 'Solar')] },
    repertorio: { 'u:ideal': sabido, 'u:misty': sabido },
    meta: { meta: { temas: ['My Ideal', 'Misty', 'Oleo'], inicio: HOY - 40, semanas: 12, frio: {}, largo: 20 } },
    ...extra,
  });
const leer = (page: Page, k: string) => page.evaluate((x) => JSON.parse(localStorage.getItem(`harmonyjazz:${x}`) ?? 'null'), k);
const filas = (page: Page) => page.getByRole('list', { name: 'Lista de temas' }).locator('> li');

test('desde Mi meta: toca los temas uno tras otro, los graba y lo que se cayó vuelve en frío', async ({ page }) => {
  await preparar(page, { concierto: { temas: [], pausa: 5, grabar: true } });
  await page.goto('/#/hoy');
  await verSesion(page);
  await page.getByRole('link', { name: /Abrir: Miniconcierto/ }).click();
  await expect(filas(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Empezar el concierto' }).click();
  const escena = page.getByRole('region', { name: 'Concierto en curso' });
  await expect(escena).toContainText('Tema 1 de 2 · ● grabando');
  await expect(escena).toContainText('Después: Misty');
  await expect(escena).toContainText('D · 320 bpm'); // Do de concierto, leído en Si♭
  await expect(escena).not.toContainText('7'); // sin la grilla
  await escena.getByRole('button', { name: 'Empezar ya' }).click();
  await expect(escena).toContainText(/Vuelta \d de 3/);
  // el segundo se presenta y arranca solo
  await expect(escena).toContainText('Tema 2 de 2');
  await expect(escena.getByRole('timer')).toBeVisible();
  await expect(escena).toContainText(/Vuelta \d de 3/);
  await expect(page.getByRole('heading', { name: 'Terminó el concierto' })).toBeVisible();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
  // cada tema tiene su audio: se escucha y se guarda para comparar
  const misty = page.getByRole('listitem').filter({ hasText: 'Misty' });
  await misty.getByRole('button', { name: 'Escuchar' }).click();
  await expect(misty.getByLabel('Grabación de Misty')).toHaveAttribute('src', /^blob:/);
  await misty.getByRole('button', { name: 'Guardar como toma de ahora' }).click();
  await expect(misty).toContainText('Guardada como «toma de ahora»');
  await page.getByLabel('Se cayó Misty').check();
  await page.getByRole('button', { name: 'Anotar y terminar' }).click();
  await expect(page.getByText('Mañana vuelve en frío: Misty.')).toBeVisible();
  expect((await leer(page, 'meta')).meta).toMatchObject({ concierto: 2, frio: { 'u:misty': { i: 1 } } });
  expect((await leer(page, 'repertorio'))['u:ideal'].ultimo).toBeGreaterThanOrEqual(HOY);
  expect((await leer(page, 'concierto')).ultimo).toMatchObject({ n: 2, c: 1 });
});

test('se ordena, se agrega, se quita y se ajusta, y la lista queda guardada', async ({ page }) => {
  await preparar(page);
  await page.goto('/#/concierto');
  await expect(filas(page)).toHaveCount(2); // lo aprendido
  await page.getByLabel('Agregar un tema a la lista').selectOption({ label: 'Solar' });
  await expect(filas(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Subir Solar' }).click();
  await page.getByRole('button', { name: 'Quitar My Ideal' }).click();
  await page.getByLabel('Vueltas de Solar').fill('5');
  await page.getByLabel('Vueltas de Solar').press('Enter');
  await page.getByLabel('Tempo de Solar').fill('140');
  await page.getByLabel('Tempo de Solar').press('Enter');
  await page.getByRole('button', { name: '20 s' }).click();
  await page.reload();
  await expect(filas(page)).toHaveCount(2);
  await expect(filas(page).first()).toContainText('Solar');
  expect(await leer(page, 'concierto')).toMatchObject({ temas: [{ id: 'u:solar', vueltas: 5, bpm: 140 }, { id: 'u:misty', vueltas: 3 }], pausa: 20 });
});

test('cortar un tema lo deja marcado como caído; terminar antes de tocar vuelve a la lista', async ({ page }) => {
  await preparar(page, { concierto: { temas: [{ id: 'u:ideal', vueltas: 12 }, { id: 'u:misty', vueltas: 12 }], pausa: 30, grabar: false } });
  await page.goto('/#/concierto');
  await page.getByRole('button', { name: 'Empezar el concierto' }).click();
  await page.getByRole('button', { name: 'Terminar el concierto' }).click();
  await expect(filas(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Empezar el concierto' }).click();
  await page.getByRole('button', { name: 'Empezar ya' }).click();
  await expect(page.getByText(/Vuelta \d+ de 12/)).toBeVisible();
  await page.getByRole('button', { name: 'Cortar y pasar al siguiente' }).click();
  await expect(page.getByText('Tema 2 de 2')).toBeVisible();
  await page.getByRole('button', { name: 'Terminar el concierto' }).click();
  await expect(page.getByLabel('Se cayó My Ideal')).toBeChecked();
  await expect(page.getByLabel('Se cayó Misty')).toHaveCount(0); // no llegó a tocarse
  await expect(page.getByRole('button', { name: 'Escuchar' })).toHaveCount(0);
});
