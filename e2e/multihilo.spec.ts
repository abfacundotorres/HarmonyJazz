import { expect, makeWav, openAudio, test } from './helpers';
import { modeloFalso } from './modelo-falso';

test('con el service worker la página queda aislada y la separación usa varios hilos', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r()));
  });
  // la primera visita todavía no está aislada; desde la siguiente carga sí
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  expect(await page.evaluate(() => typeof SharedArrayBuffer)).toBe('function');

  await openAudio(page, await makeWav({ seconds: 30 }));
  const panel = page.locator('details.panel', { hasText: 'Separar instrumentos' });
  await panel.locator('summary').first().click();
  await panel.locator('input[type=file]').setInputFiles({ name: 'htdemucs.onnx', mimeType: 'application/octet-stream', buffer: modeloFalso() });
  await expect(panel.getByText('Modelo guardado')).toBeVisible();
  await panel.getByRole('button', { name: /^Separar todo/ }).click();
  await expect(panel.getByText('Qué suena')).toBeVisible({ timeout: 200_000 });
  await panel.getByText('Diagnóstico de la separación').click();
  await expect(panel.getByText(/Hilos de cálculo: [2-4]\./)).toBeVisible();
});
