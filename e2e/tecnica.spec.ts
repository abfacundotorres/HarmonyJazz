import { expect, test } from './helpers';

test('Técnica: rutina a medida, flexibilidad con sello por tonalidad y registro que se recuerda', async ({ page }) => {
  await page.goto('/#/tecnica');
  await expect(page.getByRole('heading', { name: 'Rutina de calentamiento' })).toBeVisible();
  await page.getByLabel('Tiempo disponible').selectOption('20');
  const textos = await page.locator('ol.rutina li label').allInnerTexts();
  expect(textos).toHaveLength(2);
  const suma = textos.map((t) => Number(/(\d+) min/.exec(t)![1])).reduce((a, b) => a + b, 0);
  expect(suma).toBe(20);
  // temporizador guiado: arranca en el primer paso, se puede saltar y reiniciar
  await expect(page.getByRole('heading', { name: 'Temporizador guiado' })).toBeVisible();
  await page.getByRole('button', { name: 'Empezar la rutina' }).click();
  await expect(page.getByText(/paso 1 de 3/)).toBeVisible();
  await page.getByRole('button', { name: 'Saltar este tramo' }).click();
  await expect(page.getByText(/Descanso · paso 2 de 3/)).toBeVisible();
  await page.getByRole('button', { name: 'Pausar' }).click();
  await page.getByRole('button', { name: 'Reiniciar' }).click();
  await expect(page.getByText(/paso 1 de 3/)).toBeVisible();
  await page.getByRole('group', { name: 'Foco de hoy' }).getByRole('button', { name: 'Escalas' }).click();
  await expect(page.locator('ol.rutina li').nth(1)).toContainText('Escalas');
  await expect(page.getByRole('heading', { name: 'Flexibilidad: ligaduras por armónicos' })).toBeVisible();
  await page.getByLabel('Ejercicio').selectOption('arm-23456');
  await expect(page.getByRole('heading', { name: /Cinco notas/ }).first()).toBeVisible();
  // siete posiciones, no doce tonalidades
  const pistones = page.getByRole('radiogroup', { name: 'Pistones' });
  await expect(pistones.getByRole('radio')).toHaveCount(7);
  await pistones.getByRole('radio', { name: '1-3', exact: true }).click();
  await page.getByRole('button', { name: /Salió limpio/ }).first().click();
  await expect(page.getByText(/1\/7 posiciones logradas/)).toBeVisible();
  await page.getByLabel(/Nota más aguda de hoy/).selectOption('86');
  await page.getByRole('button', { name: 'Anotar hoy' }).click();
  await expect(page.getByText(/Mejor de siempre/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Mejor de siempre/)).toBeVisible();
  // la nota más grave (un contrapedal) se anota aparte y se recuerda
  await page.getByLabel(/Nota más grave de hoy/).selectOption('34');
  await page.getByRole('button', { name: 'Anotar la más grave de hoy' }).click();
  await expect(page.getByText(/Más grave de siempre/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Más grave de siempre/)).toBeVisible();
  await expect(page.getByText(/Mejor de siempre/)).toBeVisible();
});

test('Técnica: pedales y contrapedales se estudian tal cual y el registro «Con pedales» se elige en Ajustes', async ({ page }) => {
  await page.goto('/#/tecnica');
  await expect(page.getByRole('heading', { name: 'Pedales y contrapedales' })).toBeVisible();
  await page.getByLabel('Serie de pedales').selectOption('contra');
  await expect(page.getByRole('heading', { name: /Contrapedales/ }).first()).toBeVisible();
  await page.goto('/#/mas');
  await page.getByLabel('Registro', { exact: true }).selectOption('pedal');
  await page.reload();
  await expect(page.getByLabel('Registro', { exact: true })).toHaveValue('pedal');
});

test('Técnica: al cumplirse el tiempo de un paso no corta; se sigue o se pasa', async ({ page }) => {
  await page.clock.install();
  await page.goto('/#/tecnica');
  await page.getByLabel('Tiempo disponible').selectOption('10');
  await page.getByRole('button', { name: 'Empezar la rutina' }).click();
  await page.clock.runFor(301_000);
  await expect(page.getByText(/Se cumplió el tiempo/)).toBeVisible();
  await page.getByRole('button', { name: '5 minutos más' }).click();
  await expect(page.getByText(/paso 1 de 3/)).toBeVisible();
  await page.clock.runFor(301_000);
  await page.getByRole('button', { name: 'Pasar al siguiente' }).click();
  await expect(page.getByText(/Descanso · paso 2 de 3/)).toBeVisible();
  await page.clock.runFor(31_000);
  await expect(page.getByText(/paso 3 de 3/)).toBeVisible();
  await page.clock.runFor(301_000);
  await page.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByText(/Terminaste la rutina/)).toBeVisible();
});
