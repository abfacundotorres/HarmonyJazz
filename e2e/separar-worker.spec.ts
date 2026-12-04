import { expect, makeWav, openAudio, test, type Page } from './helpers';
import { modeloFalso } from './modelo-falso';

/** Abre el panel, elige el modelo y deja todo listo para apretar «Separar». */
async function prepararPanel(page: Page, segundos: number) {
  await openAudio(page, await makeWav({ seconds: segundos }));
  const panel = page.locator('details.panel', { hasText: 'Separar instrumentos' });
  await panel.locator('summary').first().click();
  await panel.locator('input[type=file]').setInputFiles({ name: 'htdemucs.onnx', mimeType: 'application/octet-stream', buffer: modeloFalso() });
  await expect(panel.getByText('Modelo guardado')).toBeVisible();
  return panel;
}

/** Mide el mayor tiempo seguido en que la pantalla no pudo atender nada (si es largo, se «traba»). */
const medirTrabas = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __gap: number };
    w.__gap = 0;
    let t = performance.now();
    setInterval(() => {
      const n = performance.now();
      w.__gap = Math.max(w.__gap, n - t - 20);
      t = n;
    }, 20);
  });
const trabaMax = (page: Page) => page.evaluate(() => (window as unknown as { __gap: number }).__gap);

test('la separación corre en un Web Worker y la pantalla no se traba', async ({ page }) => {
  test.setTimeout(240_000);
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  const panel = await prepararPanel(page, 100);
  await medirTrabas(page);
  await panel.getByRole('button', { name: /^Separar todo/ }).click();
  await expect(panel.getByText('Qué suena')).toBeVisible({ timeout: 200_000 });
  expect(workers.some((u) => /separar\.worker/.test(u))).toBe(true);
  const gap = await trabaMax(page);
  console.log(`MAYOR TRABA con worker: ${Math.round(gap)} ms`);
  expect(gap).toBeLessThan(1000);
});

test('sin Web Worker se separa en el hilo principal (respaldo)', async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => {
    // @ts-expect-error simula un navegador sin workers
    delete window.Worker;
  });
  const panel = await prepararPanel(page, 20);
  await medirTrabas(page);
  await panel.getByRole('button', { name: /^Separar todo/ }).click();
  await expect(panel.getByText('Qué suena')).toBeVisible({ timeout: 200_000 });
  console.log(`MAYOR TRABA sin worker: ${Math.round(await trabaMax(page))} ms`);
});

test('cancelar corta el worker de verdad y se puede separar de nuevo', async ({ page }) => {
  test.setTimeout(240_000);
  const panel = await prepararPanel(page, 100);
  await panel.getByRole('button', { name: /^Separar todo/ }).click();
  await expect(panel.locator('progress')).toBeVisible({ timeout: 60_000 });
  await panel.getByRole('button', { name: 'Cancelar' }).click();
  await expect(panel.getByText('Separación cancelada.')).toBeVisible();
  await expect(panel.locator('progress')).toHaveCount(0);
  await expect.poll(() => page.workers().filter((w) => /separar\.worker/.test(w.url())).length).toBe(0);
  await expect(panel.getByRole('button', { name: /^Separar todo/ })).toBeEnabled();
});
