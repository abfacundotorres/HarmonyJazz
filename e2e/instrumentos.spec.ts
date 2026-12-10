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
  await page.getByLabel('Batería').selectOption('virtuosity');
  await page.getByRole('button', { name: 'Probar batería' }).click();
  await expect(page.getByRole('button', { name: 'Probar batería' })).toBeEnabled({ timeout: 15000 });
  await page.reload();
  await expect(page.getByLabel('Piano')).toHaveValue('rhodes');
  await expect(page.getByLabel('Batería')).toHaveValue('virtuosity');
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

test('el contrabajo real (Rubner) y el Rhodes real existen en el build, con sus capas y tomas', async ({ request }) => {
  for (const capa of ['p', 'm', 'f']) for (const toma of [1, 2]) for (const n of ['C1', 'Eb1', 'G1', 'Bb1', 'D2', 'F2', 'A2', 'C3', 'E3', 'G3', 'A3']) {
    expect((await request.get(`/samples/bass-rubner/${capa}${toma}_${n}.mp3`)).ok(), `${capa}${toma}_${n}`).toBe(true);
  }
  for (const capa of [2, 4, 5]) for (const n of ['F1', 'B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'D4', 'F4', 'B4', 'E5']) {
    expect((await request.get(`/samples/piano-jrhodes/${capa}_${n}.mp3`)).ok(), `${capa}_${n}`).toBe(true);
  }
});

test('el Rhodes real se elige, baja sus capas y la elección se guarda', async ({ page }) => {
  const bajadas = new Set<string>();
  page.on('response', (r) => {
    const m = r.url().match(/\/samples\/piano-jrhodes\/(\d)_/);
    if (m && r.status() === 200) bajadas.add(m[1]);
  });
  await page.goto('/#/mas');
  await page.getByLabel('Piano').selectOption('jrhodes');
  await page.getByRole('button', { name: 'Probar piano' }).click();
  await expect.poll(() => [...bajadas].sort(), { timeout: 30000 }).toEqual(['2', '4', '5']);
  await page.reload();
  await expect(page.getByLabel('Piano')).toHaveValue('jrhodes');
});

test('el piano de cola de seis capas se elige, baja sus capas nuevas y se guarda', async ({ page }) => {
  const bajadas = new Set<string>();
  page.on('response', (r) => {
    const m = r.url().match(/\/samples\/(piano[^/]*)\/C4\.mp3$/);
    if (m && r.status() === 200) bajadas.add(m[1]);
  });
  await page.goto('/#/mas');
  await page.getByLabel('Piano').selectOption('cola6');
  await page.getByRole('button', { name: 'Probar piano' }).click();
  await expect.poll(() => [...bajadas].sort(), { timeout: 40000 }).toEqual(expect.arrayContaining(['piano-v2', 'piano-v6', 'piano-v10']));
  await page.reload();
  await expect(page.getByLabel('Piano')).toHaveValue('cola6');
});

test('los tres instrumentos también se eligen desde «Más» del play-along, con todas las opciones, y queda guardado', async ({ page }) => {
  await page.goto('/#/playalong?p=ii-v-i');
  await page.locator('.player summary', { hasText: 'Más' }).click();
  const bat = page.locator('.player').getByLabel('Batería');
  await expect(bat.locator('option')).toHaveCount(5);
  await expect(page.locator('.player').getByLabel('Piano').locator('option')).toHaveCount(7);
  await expect(page.locator('.player').getByLabel('Contrabajo').locator('option')).toHaveCount(6);
  await bat.selectOption('virtuosity');
  await page.reload();
  await page.locator('.player summary', { hasText: 'Más' }).click();
  await expect(page.locator('.player').getByLabel('Batería')).toHaveValue('virtuosity');
});
