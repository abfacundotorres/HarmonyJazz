import { expect, makeWav, openAudio, test } from './helpers';

const abrir = (page: import('@playwright/test').Page, titulo: string) => page.locator('summary', { hasText: titulo }).click();

test('Acordes del audio: pide la grilla, detecta por compás, se corrige a mano y pasa a Mis temas', async ({ page }) => {
  await openAudio(page, await makeWav());
  await abrir(page, 'Acordes del audio');
  const panel = page.locator('details.panel', { hasText: 'Acordes del audio' });
  await expect(panel.getByText(/Primero marcá el tempo/)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Detectar acordes' })).toBeDisabled();

  await abrir(page, 'Compases y marcadores');
  await page.getByLabel('Tempo en negras por minuto').fill('100');
  await expect(panel.getByRole('button', { name: 'Detectar acordes' })).toBeEnabled();
  await panel.getByRole('button', { name: 'Detectar acordes' }).click();
  const casilleros = panel.locator('.compases-acordes input');
  await expect(casilleros.first()).toBeVisible({ timeout: 30_000 });
  expect(await casilleros.count()).toBeGreaterThanOrEqual(4);
  await expect(panel.getByText(/Hecho con la mezcla completa/)).toBeVisible();

  // 12 s a 100 bpm son 5 compases: no alcanza para ver una forma, y lo dice
  await expect(panel.getByRole('heading', { name: 'Forma' })).toBeVisible();
  await expect(panel.getByText(/No se ve una forma: hacen falta al menos 8 compases/)).toBeVisible();

  // un acorde que no existe se marca y no deja pasar el tema
  await casilleros.first().fill('Xyz');
  await expect(casilleros.first()).toHaveAttribute('aria-invalid', 'true');
  await expect(panel.getByRole('button', { name: 'Pasar a Mis temas' })).toBeDisabled();
  await casilleros.first().fill('Dm7');
  await expect(panel.getByRole('button', { name: 'Pasar a Mis temas' })).toBeEnabled();

  await panel.getByLabel('Nombre del tema').fill('Prueba de acordes');
  await panel.getByRole('button', { name: 'Pasar a Mis temas' }).click();
  await expect(panel.getByText(/«Prueba de acordes» está en Mis temas/)).toBeVisible();
  // el mismo nombre otra vez no se repite
  await panel.getByRole('button', { name: 'Pasar a Mis temas' }).click();
  await expect(panel.getByText(/Ya hay un tema que se llama/)).toBeVisible();
  const lib = await page.evaluate(() => localStorage.getItem('harmonyjazz:library'));
  expect(lib).toContain('Prueba de acordes');
  expect(lib).toContain('Dm7');
});

test('Forma: con un audio largo muestra el análisis y sus botones llevan a cada coro', async ({ page }) => {
  await openAudio(page, await makeWav({ seconds: 100 }));
  await abrir(page, 'Compases y marcadores');
  await page.getByLabel('Tempo en negras por minuto').fill('120');
  await abrir(page, 'Acordes del audio');
  const panel = page.locator('details.panel', { hasText: 'Acordes del audio' });
  await panel.getByRole('button', { name: 'Detectar acordes' }).click();
  await expect(panel.getByRole('heading', { name: 'Forma' })).toBeVisible({ timeout: 60_000 });
  // 100 s a 120 bpm son ~48 compases: hay forma (medida o supuesta) o se explica por qué no
  const hay = await panel.locator('.forma .coro').count();
  if (hay) {
    await expect(panel.locator('.forma .coro button').first()).toBeVisible();
    await panel.locator('.forma .coro button').first().click();
  } else await expect(panel.getByText(/No se ve una forma/)).toBeVisible();
});
