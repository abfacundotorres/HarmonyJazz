import { expect, makeWav, openAudio, test } from './helpers';
import { readFileSync } from 'node:fs';

test('Exportar MIDI baja un archivo .mid válido con las notas detectadas', async ({ page }) => {
  await openAudio(page, await makeWav());
  await page.getByRole('button', { name: 'Espectrograma' }).click();
  await page.locator('details.panel', { hasText: 'Notas: detectar' }).locator('summary').first().click();
  await page.getByRole('button', { name: /Detectar notas/ }).click();
  await expect(page.getByText(/notas detectadas/)).toBeVisible({ timeout: 30_000 });
  const bajada = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar MIDI' }).click();
  const d = await bajada;
  expect(d.suggestedFilename()).toBe('prueba.mid');
  const b = readFileSync((await d.path())!);
  expect(b.subarray(0, 4).toString('ascii')).toBe('MThd');
  expect(b.readUInt16BE(12)).toBe(480);
  expect(b.subarray(14, 18).toString('ascii')).toBe('MTrk');
  expect(b.length).toBe(22 + b.readUInt32BE(18));
  await expect(page.getByText(/Archivo MIDI con \d+ notas/)).toBeVisible();
});
