import { expect, makeWav, openAudio, test } from './helpers';

// Transcribir → «Aislar solista»: panel cerrado, con el instrumento elegido y la opción de ignorar notas que decaen.
test('«Aislar solista» está cerrado, guarda el instrumento y la detección sigue funcionando', async ({ page }) => {
  await openAudio(page, await makeWav());
  const panel = page.locator('details.panel', { hasText: 'Aislar solista' });
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute('open', '');
  await panel.locator('summary').click();

  const instrumento = panel.getByLabel('Instrumento solista');
  await expect(instrumento).toHaveValue('trompeta');
  await instrumento.selectOption('saxTenor');
  await panel.getByRole('checkbox', { name: /Ignorar las notas que decaen/ }).check();
  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('harmonyjazz:solista') ?? '{}'));
  expect(guardado).toEqual({ inst: 'saxTenor', decae: true });

  await page.getByRole('button', { name: 'Espectrograma' }).click();
  await page.locator('summary', { hasText: 'Notas: detectar' }).click();
  await page.getByRole('button', { name: /Detectar notas/ }).click();
  await expect(page.getByText(/notas detectadas/)).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('.notelist li').count()).toBeGreaterThanOrEqual(6);
});
