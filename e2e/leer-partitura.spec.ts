import fs from 'node:fs';
import { expect, test } from './helpers';
import { partituraPng } from './partitura';

// Lee una página real con el lector de partituras (homr, en WebAssembly): tarda unos minutos y necesita los modelos
// (`bash scripts/modelos-omr.sh` los baja a public/omr). Sin ellos la prueba se saltea.
test.skip(!fs.existsSync('public/omr'), 'faltan los modelos: bash scripts/modelos-omr.sh');

const ABC = `X:1
T:Prueba
M:4/4
L:1/8
K:C
"Dm7"D2 F2 A2 c2 | "G7"B2 d2 f2 g2 | "Cmaj7"e4 c2 A2 | "A7"^c2 e2 g2 a2 |
"Dm7"f2 d2 A2 F2 | "G7"G2 B2 d2 f2 | "Cmaj7"e2 c2 G2 E2 | C8 |]`;

test('«Leer notas y acordes» arma un tema con los 8 compases, la melodía y los acordes de una página impresa', async ({ page }) => {
  test.setTimeout(600_000);
  const png = await partituraPng(page, ABC);
  await page.goto('/#/repertorio');
  await page.locator('.library > details > summary').click();
  await page.locator('details.calco-det > summary').click();
  await page.locator('details.calco-det input[type=file]').setInputFiles({ name: 'prueba.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: /Leer notas y acordes/ }).click();
  await expect(page.locator('.calco .notice')).toContainText('compases, con notas y acordes', { timeout: 540_000 });
  await expect(page.locator('.calco .error')).toHaveCount(0);
  const t = await page.evaluate(() => JSON.parse(localStorage.getItem('harmonyjazz:library')!).tunes[0]);
  expect(t.chart.split('|')).toHaveLength(8);
  expect(t.melody).toMatch(/[A-G]/);
  // el tema quedó abierto en el editor, con la grilla de 8 compases
  await expect(page.locator('.ced-bar:not(.add)')).toHaveCount(8);
});
