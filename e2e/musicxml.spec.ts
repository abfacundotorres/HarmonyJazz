import { expect, test } from './helpers';

const medida = (n: number, cuerpo: string) =>
  `<measure number="${n}">${n === 1 ? '<attributes><divisions>2</divisions><key><fifths>-2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' : ''}${cuerpo}</measure>`;
const acorde = (paso: string, kind: string) => `<harmony><root><root-step>${paso}</root-step></root><kind>${kind}</kind></harmony>`;
const nota = (paso: string, oct: number, dur: number) => `<note><pitch><step>${paso}</step><octave>${oct}</octave></pitch><duration>${dur}</duration></note>`;
const XML = `<?xml version="1.0" encoding="UTF-8"?><score-partwise><work><work-title>Tema de prueba XML</work-title></work><part-list><score-part id="P1"/></part-list><part id="P1">${
  medida(1, acorde('C', 'minor-seventh') + nota('E', 4, 4) + nota('G', 4, 4)) +
  medida(2, acorde('F', 'dominant') + nota('A', 4, 8)) +
  medida(3, acorde('B', 'major-seventh') + nota('B', 4, 16))
}</part></score-partwise>`;

test('importar un MusicXML trae acordes y melodía, se revisa y queda guardado como tema', async ({ page }) => {
  await page.goto('/#/repertorio');
  await page.locator('.library > details > summary').click();
  await page.getByText('Carga masiva: muchos temas de una vez').click();
  await page.locator('details.bulk input[type=file][accept*=musicxml]').setInputFiles({ name: 'prueba.musicxml', mimeType: 'application/xml', buffer: Buffer.from(XML) });
  await expect(page.getByLabel('Texto con varios temas')).toHaveValue(/# Tema de prueba XML/);
  await expect(page.locator('.bulklist li.ok')).toHaveCount(1);
  await page.getByRole('button', { name: /^Importar 1 tema/ }).click();
  const t = await page.evaluate(() => JSON.parse(localStorage.getItem('harmonyjazz:library')!).tunes[0]);
  expect(t.name).toBe('Tema de prueba XML');
  expect(t.chart).toBe('Cm7 | F7 | Bmaj7');
  expect(t.melody).toBe('E4:4 G4:4 A4:8 B4:8');
});

test('un archivo que no es un MusicXML se rechaza con un mensaje y no toca nada', async ({ page }) => {
  await page.goto('/#/repertorio');
  await page.locator('.library > details > summary').click();
  await page.getByText('Carga masiva: muchos temas de una vez').click();
  await page.locator('details.bulk input[type=file][accept*=musicxml]').setInputFiles({ name: 'raro.xml', mimeType: 'application/xml', buffer: Buffer.from('<html><body>hola</body></html>') });
  await expect(page.locator('details.bulk .error')).toContainText('no parece un MusicXML');
});
