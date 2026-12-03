import { expect, test } from './helpers';

// Celular apaisado (844×390): el atril se abre solo al dar play y su barra de abajo tiene que traer la pausa, visible y tocable.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

test('en el atril, apaisado, la pausa está a la vista y pausa y sigue', async ({ page }) => {
  await page.goto('/#/playalong?p=rhythm');
  await expect(page.locator('.player')).toBeVisible();
  await page.getByRole('button', { name: 'Reproducir' }).first().click();
  const atril = page.getByRole('dialog', { name: 'Modo atril' });
  await expect(atril).toBeVisible();

  const pausa = atril.getByRole('button', { name: 'Pausa' });
  await expect(pausa).toBeVisible();
  const caja = (await pausa.boundingBox())!;
  expect(caja.y).toBeGreaterThanOrEqual(0);
  expect(caja.y + caja.height).toBeLessThanOrEqual(390);
  // nada la tapa: lo que está en el centro del botón es el botón mismo
  const encima = await pausa.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return el === t || el.contains(t);
  });
  expect(encima).toBe(true);

  await pausa.click();
  await expect(atril.getByRole('button', { name: 'Seguir' })).toBeVisible();
  await atril.getByRole('button', { name: 'Seguir' }).click();
  await expect(atril.getByRole('button', { name: 'Pausa' })).toBeVisible();
  await atril.getByRole('button', { name: 'Detener' }).click();
  await expect(atril.getByRole('button', { name: 'Pausa' })).toHaveCount(0);
});
