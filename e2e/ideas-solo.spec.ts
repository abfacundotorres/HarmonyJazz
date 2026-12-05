import { expect, makeWav, openAudio, test } from './helpers';

test('«Ideas del solo» resume lo detectado y se puede ir a cada motivo', async ({ page }) => {
  await openAudio(page, await makeWav());
  await page.getByRole('button', { name: 'Espectrograma' }).click();
  await page.locator('details.panel', { hasText: 'Notas: detectar' }).locator('summary').first().click();
  await page.getByRole('button', { name: /Detectar notas/ }).click();
  await expect(page.getByText(/notas detectadas/)).toBeVisible({ timeout: 30_000 });
  const ideas = page.locator('details.ideas', { hasText: 'Ideas del solo' });
  await ideas.locator('summary').click();
  await expect(ideas.getByText(/notas en \d+ frases? ·/)).toBeVisible();
  await expect(ideas.getByText(/Registro: de .* a /)).toBeVisible();
  await expect(ideas.getByRole('heading', { name: 'Motivos melódicos que vuelven' })).toBeVisible();
  // sin grilla se pide marcarla; el ritmo y el swing no se inventan
  await expect(ideas.getByText(/Marcá el tempo y el primer tiempo/)).toBeVisible();
  await expect(ideas.getByText(/Swing:/)).toHaveCount(0);
  await expect(ideas.getByRole('heading', { name: 'Células rítmicas que vuelven' })).toHaveCount(0);
  // la barra de densidad lleva a un instante
  await ideas.locator('.dens button').first().click();
});
