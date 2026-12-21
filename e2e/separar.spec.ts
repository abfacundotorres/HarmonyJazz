import { expect, makeWav, openAudio, test } from './helpers';

import { modeloFalso } from './modelo-falso';

test('separar instrumentos: elegir el modelo, separar, elegir qué suena y volver al original', async ({ page }) => {
  test.setTimeout(240_000);
  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(new URL(r.url()).pathname));
  await openAudio(page, await makeWav({ seconds: 8 }));
  const panel = page.locator('details.panel', { hasText: 'Separar instrumentos' });
  await panel.locator('summary').first().click();
  await expect(panel.getByRole('button', { name: /^Separar/ })).toBeDisabled();
  await panel.locator('input[type=file]').setInputFiles({ name: 'chico.onnx', mimeType: 'application/octet-stream', buffer: Buffer.alloc(1000) });
  await expect(panel.getByRole('alert')).toContainText('pesa muy poco');
  await panel.locator('input[type=file]').setInputFiles({ name: 'htdemucs.onnx', mimeType: 'application/octet-stream', buffer: modeloFalso() });
  await expect(panel.getByText('Modelo guardado')).toBeVisible();
  await panel.getByLabel('Calidad').selectOption('alta');
  await panel.getByRole('button', { name: /^Separar todo/ }).click();
  await expect(panel.getByText('Qué suena')).toBeVisible({ timeout: 200_000 });
  await expect(panel.getByText(/Pistas guardadas en este navegador/)).toBeVisible({ timeout: 30_000 });
  await panel.getByText('Diagnóstico de la separación').click();
  await expect(panel.getByText(/Motor: .*Calidad: Alta/)).toBeVisible();
  await expect(panel.getByText(/Entrada del modelo: normalizada/)).toBeVisible();
  await expect(panel.getByText(/Nivel de cada pista: Batería/)).toBeVisible();
  // la onda es la misma de antes: cambiar lo que suena NO reconstruye el reproductor
  const onda = await page.locator('canvas.wave').elementHandle();
  for (const l of ['Batería', 'Bajo', 'Voz']) await panel.getByRole('checkbox', { name: l }).uncheck();
  await expect(panel.getByText('Suenan: Otros')).toBeVisible({ timeout: 60_000 });
  expect(await onda!.evaluate((e) => e.isConnected)).toBe(true);
  // volumen: la etiqueta lo dice
  await panel.getByRole('slider', { name: 'Volumen de Otros' }).fill('0.5');
  await expect(panel.getByText('Suenan: Otros 50 %')).toBeVisible({ timeout: 60_000 });
  // «Aislar solista» pone «Otros» + «Voz» antes de analizar
  await panel.getByRole('button', { name: 'Todas' }).click();
  await expect(panel.getByText(/Ahora suena/)).toHaveCount(0, { timeout: 60_000 });
  const solista = page.locator('details.panel', { hasText: 'Aislar solista' });
  await solista.locator('summary').first().click();
  await expect(solista.getByText(/Buscar al solista sin bajo ni batería/)).toBeVisible();
  await solista.getByRole('button', { name: /Aislar solista con el modelo/ }).click();
  await expect(page.getByText(/notas del solista/)).toBeVisible({ timeout: 200_000 });
  if (!(await panel.evaluate((e: HTMLDetailsElement) => e.open))) await panel.locator('summary').first().click();
  await expect(panel.getByText('Suenan: Otros, Voz')).toBeVisible();
  expect(await onda!.evaluate((e) => e.isConnected)).toBe(true);
  // el solista sacado de «Otros»: aparece su volumen y los atajos
  await panel.getByRole('button', { name: /Sacar al solista de «Otros»/ }).click();
  await expect(panel.getByRole('slider', { name: 'Volumen del solista' })).toBeVisible({ timeout: 120_000 });
  await panel.getByRole('button', { name: 'Sólo el solista' }).click();
  await expect(panel.getByText('Suenan: Solista')).toBeVisible({ timeout: 60_000 });
  await panel.getByRole('button', { name: /Todo menos el solista/ }).click();
  await expect(panel.getByText(/Suenan: Batería, Bajo, Otros, Voz/)).toBeVisible({ timeout: 60_000 });
  // las pistas quedan guardadas: al recargar el tema se reabre solo y ya está separado
  await page.reload();
  await page.waitForSelector('canvas.wave');
  const panel2 = page.locator('details.panel', { hasText: 'Separar instrumentos' });
  if (!(await panel2.evaluate((e: HTMLDetailsElement) => e.open))) await panel2.locator('summary').first().click();
  await expect(panel2.getByText('Qué suena')).toBeVisible({ timeout: 30_000 });
  await expect(panel2.getByText(/Pistas guardadas en este navegador/)).toBeVisible();
  await panel2.getByRole('button', { name: 'Borrar las pistas guardadas' }).click();
  await expect(panel2.getByText('Pistas borradas')).toBeVisible();
  // el motor de IA se bajó recién al separar, y no está en la lista de archivos del modo sin conexión
  expect(pedidos.some((p) => p.endsWith('/ort/ort-wasm-simd-threaded.jsep.wasm'))).toBe(true);
  const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
  const lista = JSON.parse(/const FILES = (\[.*?\]);/s.exec(sw)![1]) as string[];
  expect(lista.filter((f) => /ort|worker|models\/basic-pitch|wasm/.test(f))).toEqual([]);
});

test('separar con HTDemucs ft: cuatro archivos, uno por pista', async ({ page }) => {
  test.setTimeout(300_000);
  await openAudio(page, await makeWav({ seconds: 8 }));
  const panel = page.locator('details.panel', { hasText: 'Separar instrumentos' });
  await panel.locator('summary').first().click();
  await panel.getByLabel('Tipo de modelo').selectOption('ft');
  const boton = panel.getByRole('button', { name: /^Separar/ });
  await expect(boton).toBeDisabled();
  for (const p of ['Batería', 'Bajo', 'Otros', 'Voz']) {
    await panel.locator('label.filebtn', { hasText: `Elegir ${p}` }).locator('input[type=file]').setInputFiles({ name: `ft_${p}.onnx`, mimeType: 'application/octet-stream', buffer: modeloFalso() });
  }
  await expect(boton).toBeEnabled();
  await boton.click();
  await expect(panel.getByText('Qué suena')).toBeVisible({ timeout: 250_000 });
  await panel.getByText('Diagnóstico de la separación').click();
  await expect(panel.getByText(/Nivel de cada pista: Batería/)).toBeVisible();
  // se baja la mezcla como WAV
  const [wav] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Bajar lo que suena (WAV)' }).click()]);
  expect(wav.suggestedFilename()).toMatch(/mezcla\.wav$/);
  // y los modelos ft se pueden borrar
  await panel.getByRole('button', { name: /Borrar los modelos «ft»/ }).click();
  await expect(panel.getByText(/Modelos «ft» borrados/)).toBeVisible();
  await expect(panel.getByText('sin elegir')).toHaveCount(4);
});

test('cada ventana plegable tiene un botón «Cerrar» que la cierra', async ({ page }) => {
  await page.goto('/#/playalong');
  await page.waitForSelector('.player');
  const resumen = page.getByText('Grabar una toma completa');
  await resumen.click();
  const toma = page.locator('details.toma');
  await expect(toma).toHaveAttribute('open', '');
  await toma.getByRole('button', { name: /Cerrar la ventana Grabar una toma completa/ }).click();
  await expect(toma).not.toHaveAttribute('open', '');
});
