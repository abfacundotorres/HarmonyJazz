import { expect, makeWav, openAudio, test } from './helpers';

test('«Revisar con la tonalidad» estima la escala y una línea limpia no recibe correcciones', async ({ page }) => {
  await openAudio(page, await makeWav());
  await page.getByRole('button', { name: 'Espectrograma' }).click();
  await page.locator('details.panel', { hasText: 'Notas: detectar' }).locator('summary').first().click();
  await page.getByRole('button', { name: /Detectar notas/ }).click();
  await expect(page.getByText(/notas detectadas/)).toBeVisible({ timeout: 30_000 });
  const rev = page.locator('details.totune', { hasText: 'Revisar con la tonalidad' });
  await rev.locator('summary').click();
  await expect(rev.getByText(/parece estar en .* mayor|No se pudo estimar/)).toBeVisible();
  await expect(rev.getByText('Son sugerencias: no se cambia nada sin tu OK.')).toBeVisible();
  await expect(rev.getByText('No encontré nada para corregir.')).toBeVisible();
});
