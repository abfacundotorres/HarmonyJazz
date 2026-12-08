import { expect, test } from './helpers';

// Ajustes → Piano y Batería (con vista previa y elección guardada) y los estilos nuevos del Play-along.
test('se elige el piano y la batería en Ajustes, se prueban (baja el banco nuevo) y se recuerdan', async ({ page }) => {
  const bajadas = new Set<string>();
  page.on('response', (r) => {
    const m = r.url().match(/\/samples\/(piano-[^/]*)\/A3\.mp3$/);
    if (m && r.status() === 200) bajadas.add(m[1]);
  });
  await page.goto('/#/mas');
  await expect(page.getByLabel('Piano')).toHaveValue('salamander');
  await page.getByLabel('Piano').selectOption('rhodes');
  await page.getByRole('button', { name: 'Probar piano' }).click();
  await expect.poll(() => [...bajadas], { timeout: 20000 }).toContain('piano-rhodes');
  await expect(page.getByRole('button', { name: 'Probar piano' })).toBeEnabled({ timeout: 15000 });
  await page.getByLabel('Batería').selectOption('escobillas');
  await page.getByRole('button', { name: 'Probar batería' }).click();
  await expect(page.getByRole('button', { name: 'Probar batería' })).toBeEnabled({ timeout: 15000 });
  await page.reload();
  await expect(page.getByLabel('Piano')).toHaveValue('rhodes');
  await expect(page.getByLabel('Batería')).toHaveValue('escobillas');
});

test('los bancos de piano y bajo nuevos existen en el build', async ({ request }) => {
  for (const dir of ['piano-rhodes', 'piano-dx', 'piano-egrand', 'piano-bright']) {
    for (const n of ['A2', 'C3', 'Eb3', 'Gb3', 'A3', 'C4', 'Eb4', 'Gb4', 'A4', 'C5', 'Eb5', 'Gb5', 'A5']) {
      expect((await request.get(`/samples/${dir}/${n}.mp3`)).ok(), `${dir}/${n}`).toBe(true);
    }
  }
  for (const dir of ['bass-dedos', 'bass-pua']) {
    for (const n of ['E1', 'G1', 'Bb1', 'Db2', 'E2', 'G2', 'Bb2', 'Db3', 'E3', 'G3']) {
      expect((await request.get(`/samples/${dir}/${n}.mp3`)).ok(), `${dir}/${n}`).toBe(true);
    }
  }
});

test('el Play-along ofrece las variedades de swing, balada y samba', async ({ page }) => {
  await page.goto('/#/playalong');
  const sel = page.getByLabel('Estilo').first();
  await expect(sel).toBeVisible();
  const opciones = await sel.locator('option').allTextContents();
  for (const t of ['Swing lento (blues)', 'Swing rápido (bebop)', 'Shuffle (blues en tresillo)', 'Jazz-funk (corcheas rectas)', 'Balada con ride', 'Balada con escobillas', 'Samba']) {
    expect(opciones).toContain(t);
  }
});
