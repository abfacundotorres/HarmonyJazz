import { expect, test } from './helpers';

test('Técnica: rutina a medida, flexibilidad con sello por tonalidad y registro que se recuerda', async ({ page }) => {
  await page.goto('/#/tecnica');
  await expect(page.getByRole('heading', { name: 'Rutina de calentamiento' })).toBeVisible();
  await page.getByLabel('Tiempo disponible').selectOption('20');
  const textos = await page.locator('ol.rutina li label').allInnerTexts();
  expect(textos).toHaveLength(5);
  const suma = textos.map((t) => Number(/(\d+) min/.exec(t)![1])).reduce((a, b) => a + b, 0);
  expect(suma).toBe(20);
  await expect(page.getByRole('heading', { name: 'Flexibilidad: ligaduras por armónicos' })).toBeVisible();
  await page.getByLabel('Ejercicio').selectOption('cinco');
  await expect(page.getByRole('heading', { name: /Cinco notas/ }).first()).toBeVisible();
  await page.getByLabel(/Nota más aguda de hoy/).selectOption('86');
  await page.getByRole('button', { name: 'Anotar hoy' }).click();
  await expect(page.getByText(/Mejor de siempre/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Mejor de siempre/)).toBeVisible();
});
