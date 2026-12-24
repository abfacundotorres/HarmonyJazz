import { expect, sinAtrilAutomatico, test } from './helpers';
import type { Page } from '@playwright/test';

// Los retos de solo se llevan por tema en Mi repertorio: se practican desde ahí y se anotan al evaluar una toma.
const tema = (id: string, name: string) => ({ id, name, composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7 | Cmaj7 | Cmaj7', tempo: 120, style: 'swing' });
const preparar = (page: Page, rep: unknown = {}) =>
  page.addInitScript(([tunes, r]) => {
    localStorage.setItem('harmonyjazz:library', JSON.stringify({ tunes }));
    if (!localStorage.getItem('harmonyjazz:repertorio')) localStorage.setItem('harmonyjazz:repertorio', JSON.stringify(r));
  }, [[tema('u:temauno', 'Tema uno'), tema('u:temados', 'Tema dos')], rep] as const);
/** Micrófono simulado: una «trompeta» que alterna dos notas, tres por segundo. */
const microfonoConNotas = (page: Page) =>
  page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 293.66 });
      const gan = new GainNode(ctx, { gain: 0 });
      const dest = ctx.createMediaStreamDestination();
      osc.connect(gan).connect(dest);
      for (let i = 0; i < 300; i++) {
        const t = ctx.currentTime + i * 0.33;
        osc.frequency.setValueAtTime(i % 2 ? 392 : 293.66, t);
        gan.gain.setValueAtTime(0.3, t);
        gan.gain.setValueAtTime(0, t + 0.26);
      }
      osc.start();
      return dest.stream;
    };
  });
const retos = (page: Page) => page.locator('#retos-solo');

test('cada tema muestra sus retos y «Practicar» abre ese reto en el Play-along', async ({ page }) => {
  await preparar(page, { 'u:temauno': { hechos: [], ultimo: 20000, inicio: 20000, retos: { guide: { dia: 20000, bpm: 140, key: 'C' } } } });
  await page.goto('/#/repertorio?t=u%3Atemauno');
  const uno = page.getByRole('region', { name: 'Tema uno' });
  await uno.getByText('Retos de solo: 1 de 8').click();
  await expect(uno.getByText(/Logrado a 140 bpm/)).toBeVisible();
  await uno.getByRole('link', { name: 'Practicar «Cerrar cada frase en una nota del acorde» en Tema uno' }).click();
  await expect(retos(page).getByText('Reto 3: Cerrar cada frase en una nota del acorde')).toBeVisible();
  await expect(retos(page).getByRole('button', { name: 'Cerrar cada frase' })).toHaveAttribute('aria-pressed', 'true');
  await expect(retos(page).getByText(/Logrados en este tema: 1 de 8/)).toBeVisible();
  await expect(retos(page)).toBeInViewport();
});

test('una progresión que no está en el repertorio sigue con los retos generales', async ({ page }) => {
  await preparar(page);
  await page.addInitScript(() => localStorage.setItem('harmonyjazz:retossolo', JSON.stringify({ respiro: 20000 })));
  await page.goto('/#/playalong?p=ii-v-i&reto=guide');
  await expect(retos(page).getByText(/Logrados: 1 de 8/)).toBeVisible();
});

test('evaluar una toma anota el reto en ese tema, y la toma no sirve para otro', async ({ page }) => {
  test.setTimeout(90_000);
  await sinAtrilAutomatico(page);
  await preparar(page);
  await microfonoConNotas(page);
  await page.goto('/#/playalong?p=u%3Atemauno&reto=pocas');
  await page.waitForSelector('.player');
  await page.locator('.player input[type="range"]').first().fill('200');
  await page.getByText('Grabar una toma completa').click();
  await page.getByRole('button', { name: /Empezar la toma/ }).click();
  await expect(page.getByRole('heading', { name: 'Tu toma' })).toBeVisible({ timeout: 45_000 });
  await retos(page).getByRole('button', { name: 'Evaluar mi última toma' }).click();
  await expect(retos(page).getByText('Anotado en Mi repertorio, en «Tema uno».')).toBeVisible();
  const rep = await page.evaluate(() => JSON.parse(localStorage.getItem('harmonyjazz:repertorio')!));
  expect(rep['u:temauno'].retos.pocas).toMatchObject({ bpm: 200, key: 'C' });
  expect(rep['u:temauno'].hechos).toEqual([]);

  // otro tema: la toma anterior no se puede evaluar acá, y el reto figura sin lograr en este tema
  await page.evaluate(() => { window.location.hash = '/playalong?p=u%3Atemados'; });
  await expect(retos(page).getByText(/Logrados en este tema: 0 de 8/)).toBeAttached();
  await expect(retos(page).getByRole('button', { name: 'Evaluar mi última toma', includeHidden: true })).toBeDisabled();
});
