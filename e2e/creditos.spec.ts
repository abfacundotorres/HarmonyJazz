import { abrirSeccion, expect, irA, test } from './helpers';

test.describe('créditos', () => {
  test('Créditos está en Más (y no en un pie en cada pantalla) y se abre dentro de la app, también con el service worker activo', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r()));
    });
    await expect(page.locator('footer.credits')).toHaveCount(0);
    await irA(page, 'Créditos');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Créditos y licencias');
    await expect(page.getByRole('heading', { name: 'Sonido' })).toBeVisible();
    await abrirSeccion(page, 'Tipografía');
    await expect(page.getByText('DM Serif Display').first()).toBeVisible();
    await page.getByText('Texto completo de las licencias de los sonidos').click();
    await expect(page.locator('pre.license')).toContainText('Salamander', { timeout: 10_000 });
  });

  test('abrir un archivo suelto (samples/CREDITS.txt) muestra el archivo y no una pantalla en blanco', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r()));
    });
    // error que había: el service worker contestaba a TODA navegación con la pantalla principal
    const tab = await context.newPage();
    await tab.goto('/samples/CREDITS.txt');
    await expect(tab.locator('body')).toContainText('Salamander Grand Piano V3');
    expect(await tab.locator('#root').count()).toBe(0);
    await tab.goto('/licenses/DM-Serif-Display-OFL.txt');
    await expect(tab.locator('body')).toContainText('SIL OPEN FONT LICENSE');
    // y la raíz de la app sigue sirviéndose desde el caché sin conexión
    await context.setOffline(true);
    await tab.goto('/');
    await expect(tab.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe('secciones plegables', () => {
  test('en el celular arrancan cerradas (el título sigue visible) y se abren con un toque; en pantalla ancha, abiertas', async ({ page }) => {
    await page.goto('/#/creditos');
    const sec = page.locator('#dominio-publico > details');
    await expect(page.getByRole('heading', { name: 'Temas de dominio público' })).toBeVisible();
    await expect(sec).not.toHaveAttribute('open', '');
    await sec.locator('summary').click();
    await expect(sec).toHaveAttribute('open', '');
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.goto('/#/mas');
    await page.goto('/#/creditos');
    await expect(page.locator('#dominio-publico > details')).toHaveAttribute('open', '');
  });
});
