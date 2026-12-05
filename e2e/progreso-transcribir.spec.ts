import { expect, makeWav, openAudio, test } from './helpers';

test('Progreso: sin audios invita a empezar en Transcribir', async ({ page }) => {
  await page.goto('/#/progreso');
  const card = page.locator('#transcribir-progreso');
  await expect(card.getByRole('heading', { name: 'Transcribir' })).toBeVisible();
  await expect(card).toContainText('Todavía no abriste ningún audio');
});

test('Progreso: lo trabajado en Transcribir (audios y pasajes guardados) aparece en la tarjeta', async ({ page }) => {
  await openAudio(page, await makeWav({ seconds: 20 }));
  await page.getByRole('button', { name: 'Avanzar 5 segundos' }).click();
  await page.getByRole('button', { name: 'Inicio aquí [' }).click();
  await page.getByRole('button', { name: 'Avanzar 5 segundos' }).click();
  await page.getByRole('button', { name: 'Fin aquí ]' }).click();
  await page.getByRole('button', { name: 'Guardar la selección como pasaje' }).click();
  await expect(page.getByRole('button', { name: /Pasaje guardado: Pasaje 1/ })).toBeVisible();
  await page.waitForTimeout(1200); // el guardado espera 0,7 s
  await page.goto('/#/progreso');
  const card = page.locator('#transcribir-progreso');
  await expect(card).toContainText('1 audio · 1 pasaje guardado · 0 con acordes · 0 con apuntes · 1 abierto esta semana');
  // abierto hoy: no hace falta retomarlo
  await expect(card.getByRole('heading', { name: 'Para retomar' })).toHaveCount(0);
  await card.getByText('Todos los audios').click();
  await expect(card.locator('details li')).toContainText(['prueba · hoy · 1 pasaje']);
});
