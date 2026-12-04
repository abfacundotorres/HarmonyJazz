import { expect, makeWav, openAudio, test, type Page } from './helpers';

async function abrirPanel(page: Page) {
  await openAudio(page, await makeWav({ seconds: 8 }));
  const panel = page.locator('details.panel', { hasText: 'Aislar solista' });
  await panel.locator('summary').first().click();
  return panel;
}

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

test('el modelo de notas corre en un Web Worker y la pantalla no se traba', async ({ page }) => {
  test.setTimeout(240_000);
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  const panel = await abrirPanel(page);
  await medirTrabas(page);
  await panel.getByRole('button', { name: /Aislar solista con el modelo/ }).click();
  await expect(page.getByText(/notas del solista/)).toBeVisible({ timeout: 200_000 });
  expect(workers.some((u) => /modelo\.worker/.test(u))).toBe(true);
  const gap = await trabaMax(page);
  console.log(`MAYOR TRABA del modelo con worker: ${Math.round(gap)} ms; ${await page.getByText(/motor: /).textContent()}`);
  expect(gap).toBeLessThan(1500);
});

test('sin Web Worker el modelo de notas corre en el hilo principal (respaldo)', async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => {
    // @ts-expect-error simula un navegador sin workers
    delete window.Worker;
  });
  const panel = await abrirPanel(page);
  await medirTrabas(page);
  await panel.getByRole('button', { name: /Aislar solista con el modelo/ }).click();
  await expect(page.getByText(/notas del solista/)).toBeVisible({ timeout: 200_000 });
  console.log(`MAYOR TRABA del modelo sin worker: ${Math.round(await trabaMax(page))} ms`);
});

test('cancelar el análisis con el modelo corta el worker', async ({ page }) => {
  test.setTimeout(240_000);
  const panel = await abrirPanel(page);
  await panel.getByRole('button', { name: /Aislar solista con el modelo/ }).click();
  await expect(page.getByText(/Analizando con el modelo/)).toBeVisible({ timeout: 120_000 });
  await panel.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Análisis con el modelo cancelado.')).toBeVisible();
  await expect.poll(() => page.workers().filter((w) => /modelo\.worker/.test(w.url())).length).toBe(0);
  await expect(panel.getByRole('button', { name: /Aislar solista con el modelo/ })).toBeEnabled();
});
