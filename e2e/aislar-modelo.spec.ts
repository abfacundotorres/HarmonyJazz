import { expect, makeWav, openAudio, test } from './helpers';

// «Aislar solista con el modelo»: baja Basic Pitch (TensorFlow.js + ~0,9 MB), oye todas las notas y se queda con la línea del solista.
test('aislar el solista con el modelo de IA devuelve la melodía en la lista de notas', async ({ page }) => {
  test.setTimeout(240_000);
  const bajadas = new Set<string>();
  page.on('response', (r) => {
    if (r.status() === 200 && /\/models\/basic-pitch\/(model\.json|group1-shard1of1\.bin)$/.test(r.url())) bajadas.add(r.url().split('/').pop()!);
  });
  await openAudio(page, await makeWav({ seconds: 8 }));
  const panel = page.locator('details.panel', { hasText: 'Aislar solista' });
  await panel.locator('summary').click();
  await panel.getByRole('button', { name: /Aislar solista con el modelo/ }).click();
  await expect(page.getByText(/notas del solista/)).toBeVisible({ timeout: 200_000 });
  expect([...bajadas].sort()).toEqual(['group1-shard1of1.bin', 'model.json']);
  await page.locator('summary', { hasText: 'Notas: detectar' }).click();
  expect(await page.locator('.notelist li').count()).toBeGreaterThanOrEqual(4);
});
