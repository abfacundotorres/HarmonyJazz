import { expect, test } from './helpers';

// El piano tiene tres capas de velocidad (suave, media, fuerte): las tres tienen que bajar y existir en el build.
test('el play-along descarga las tres capas del piano', async ({ page }) => {
  const capas = new Set<string>();
  page.on('response', (r) => {
    const m = r.url().match(/\/samples\/(piano(?:-soft|-hard)?)\/C4\.mp3$/);
    if (m && r.status() === 200) capas.add(m[1]);
  });
  await page.goto('/#/playalong?p=rhythm');
  await expect(page.locator('.player')).toBeVisible();
  await expect.poll(() => [...capas].sort(), { timeout: 20000 }).toEqual(['piano', 'piano-hard', 'piano-soft']);
});
