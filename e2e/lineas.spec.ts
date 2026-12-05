import { expect, test } from './helpers';

test.describe('camino de líneas', () => {
  test('está en el menú de Estudiar, lista los pasos en orden y propone empezar por las tríadas', async ({ page }) => {
    await page.goto('/#/lineas');
    await expect(page.getByRole('heading', { name: 'Camino de líneas' }).first()).toBeVisible();
    const pasos = page.locator('ol.pasos > li');
    await expect(pasos).toHaveCount(7);
    await expect(pasos.nth(0).getByRole('heading')).toHaveText('Tríadas sobre cada acorde');
    await expect(pasos.nth(1).getByRole('heading')).toHaveText('Tríada + 1: una nota de color');
    await expect(pasos.nth(2).getByRole('heading')).toHaveText('Células 1-2-3-5 y 1-♭3-4-5');
    await expect(page.locator('p', { hasText: 'Para seguir:' })).toContainText('paso 1, Tríadas sobre cada acorde');
    await expect(pasos.nth(0).locator('.estado')).toHaveText('Por empezar');
    await expect(pasos.nth(0).locator('.claves span.on')).toHaveCount(0);
  });

  test('el botón abre la lección y lo marcado en sus ejercicios pasa al camino', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('harmonyjazz:mastery', JSON.stringify({ 'triadas-lineas:0': { C: 80, F: 80 } }));
    });
    await page.goto('/#/lineas');
    const primero = page.locator('ol.pasos > li').nth(0);
    await expect(primero.locator('.estado')).toHaveText('En curso');
    await expect(primero.locator('.claves span.on')).toHaveCount(2);
    await expect(primero).toContainText('2 de 12 tonalidades');
    await primero.getByRole('link', { name: /Seguir/ }).click();
    await expect(page).toHaveURL(/#\/lecciones\/triadas-lineas\?k=/);
    await expect(page.getByRole('heading', { name: 'Tríadas sobre cada acorde' }).first()).toBeVisible();
  });

  test('los ejercicios nuevos generan la línea con su partitura', async ({ page }) => {
    for (const id of ['triadas-lineas', 'triada-mas-uno', 'celulas-1235']) {
      await page.goto(`/#/lecciones/${id}?ex=1`);
      await expect(page.locator('svg').first()).toBeVisible({ timeout: 15_000 });
    }
  });
});
