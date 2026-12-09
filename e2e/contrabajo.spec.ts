import { expect, test } from './helpers';

// Ajustes → Contrabajo: tres opciones (la de siempre y dos pizzicato de VSCO 2 CE), con vista previa y elección guardada.
test('se elige el contrabajo en Ajustes, se prueba (baja el banco nuevo) y la elección se guarda', async ({ page }) => {
  const bajadas = new Set<string>();
  page.on('response', (r) => {
    const m = r.url().match(/\/samples\/(bass[^/]*)\/E2\.mp3$/);
    if (m && r.status() === 200) bajadas.add(m[1]);
  });
  await page.goto('/#/mas');
  const selector = page.getByLabel('Contrabajo');
  await expect(selector).toHaveValue('rubner');
  await selector.selectOption('vsco');
  await page.getByRole('button', { name: 'Probar contrabajo' }).click();
  await expect.poll(() => [...bajadas].sort(), { timeout: 20000 }).toContain('bass-vsco');
  await expect(page.getByRole('button', { name: 'Probar contrabajo' })).toBeEnabled({ timeout: 15000 });
  await page.reload();
  await expect(page.getByLabel('Contrabajo')).toHaveValue('vsco');
});

test('los tres bancos de contrabajo existen en el build', async ({ request }) => {
  for (const dir of ['bass', 'bass-vsco', 'bass-vscoc']) {
    for (const n of ['E1', 'G1', 'Bb1', 'Db2', 'E2', 'G2', 'Bb2', 'Db3', 'E3', 'G3']) {
      const r = await request.get(`/samples/${dir}/${n}.mp3`);
      expect(r.ok(), `${dir}/${n}`).toBe(true);
    }
  }
});
