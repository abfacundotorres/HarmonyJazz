import { expect, test } from './helpers';

/** Un oscilador hace de micrófono: la nota sonante es B3 (concierto) = Do♯/Re♭ escrito, desafinada los cents que se pidan. */
async function micFalso(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ac = new AudioContext();
      const osc = ac.createOscillator();
      osc.type = 'sawtooth';
      const g = ac.createGain();
      g.gain.value = 0.3;
      const dest = ac.createMediaStreamDestination();
      osc.connect(g);
      g.connect(dest);
      osc.start();
      (window as unknown as { __osc: OscillatorNode }).__osc = osc;
      return dest.stream;
    };
  });
}
const tocar = (page: import('@playwright/test').Page, cents: number) =>
  page.evaluate((c) => {
    (window as unknown as { __osc: OscillatorNode }).__osc.frequency.value = 440 * Math.pow(2, -10 / 12) * Math.pow(2, c / 1200);
  }, cents);

test.describe('afinador: velocímetro', () => {
  test('la aguja va del lado de la desafinación y el color/brillo suben al acercarse a la nota justa', async ({ page }) => {
    await micFalso(page);
    await page.goto('/#/escucha');
    await expect(page.locator('.velo')).toHaveClass(/idle/);
    await page.getByRole('button', { name: 'Activar micrófono' }).click();
    await tocar(page, 2);
    await expect(page.locator('.velo')).toHaveClass(/perfect/);
    await expect(page.locator('.dial .note')).toHaveText('Db');
    await tocar(page, 8);
    await expect(page.locator('.velo')).toHaveClass(/good/);
    await tocar(page, 40);
    await expect(page.locator('.velo')).toHaveClass(/bad/);
    // alta: la aguja gira hacia la derecha (ángulo positivo)
    await expect.poll(() => page.locator('.velo .aguja').evaluate((e) => (e as SVGGElement).style.transform)).toMatch(/rotate\([1-9]/);
    await tocar(page, -25);
    await expect.poll(() => page.locator('.velo .aguja').evaluate((e) => (e as SVGGElement).style.transform)).toMatch(/rotate\(-/);
  });
});

test.describe('afinador: pedales y contrapedales', () => {
  for (const [freq, escrita, octava] of [[116.54, 'C', 'C3'], [58.27, 'C', 'C2']] as const) {
    test(`registra ${freq} Hz (Si♭ de concierto, ${octava} escrito)`, async ({ page }) => {
      await micFalso(page);
      await page.goto('/#/escucha');
      await page.getByRole('button', { name: 'Activar micrófono' }).click();
      await page.evaluate((f) => ((window as unknown as { __osc: OscillatorNode }).__osc.frequency.value = f), freq);
      await expect(page.locator('.dial .note')).toHaveText(escrita, { timeout: 10_000 });
      await expect(page.locator('.dial .octave')).toContainText(octava);
    });
  }
});
