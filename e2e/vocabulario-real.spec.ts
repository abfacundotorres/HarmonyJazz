import { expect, test } from './helpers';

test('Vocabulario trae las células reales de los solos (Weimar Jazz Database): se abren, se tocan en las 12 tonalidades y no se editan', async ({ page }) => {
  await page.goto('/#/vocabulario');
  await expect(page.getByRole('heading', { name: 'Lo que tocan los maestros' })).toBeVisible();
  await expect(page.getByText(/Weimar Jazz Database 2\.1/).first()).toBeVisible();
  const links = page.locator('.corpus .lick-list a[href*="#/vocabulario/cr-"]');
  expect(await links.count()).toBeGreaterThan(30);
  await links.first().click();
  await expect(page).toHaveURL(/#\/vocabulario\/cr-/);
  await expect(page.getByText(/Aparece en \d+ de los 435 solos/)).toBeVisible();
  // no son frases del usuario: no se editan ni se borran
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Borrar' })).toHaveCount(0);
  // las estadísticas se despliegan
  await page.getByText('Qué dicen los números').click();
  await expect(page.getByText(/La frase típica tiene unas/)).toBeVisible();
});

test('Vocabulario trae el estudio n.º 48 del método de Arban y se abre sin poder editarlo', async ({ page }) => {
  await page.goto('/#/vocabulario');
  await expect(page.getByRole('heading', { name: 'Técnica del método de Arban' })).toBeVisible();
  await page.getByRole('link', { name: /Arban n\.º 48/ }).click();
  await expect(page).toHaveURL(/#\/vocabulario\/arb-48/);
  await expect(page.getByText(/Del método de Arban \(1864\), p\. 142/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Editar|Borrar/ })).toHaveCount(0);
});

test('Vocabulario trae frases reales en contexto: se abren con su cifrado y su crédito', async ({ page }) => {
  await page.goto('/#/vocabulario');
  await expect(page.getByRole('heading', { name: 'Frases reales en contexto' })).toBeVisible();
  const links = page.locator('.corpus .lick-list a[href*="#/vocabulario/fr-"]');
  expect(await links.count()).toBeGreaterThan(20);
  await links.first().click();
  await expect(page).toHaveURL(/#\/vocabulario\/fr-/);
  await expect(page.getByText(/Frase real de .* del Weimar Jazz Database/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Editar|Borrar/ })).toHaveCount(0);
});

test('una frase se puede armar de corrido en las 12 tonalidades', async ({ page }) => {
  await page.goto('/#/vocabulario/arb-48');
  await page.getByRole('button', { name: 'Armar el recorrido' }).click();
  await expect(page.getByText(/Empieza en .*C → F/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /las 12 tonalidades/ })).toHaveCount(1);
  await page.getByLabel('Orden').selectOption('semitonos');
  await expect(page.getByText(/D → E♭ → E/)).toBeVisible();
  await expect(page.getByRole('list', { name: /doce tonalidades de este recorrido/ }).getByRole('listitem')).toHaveCount(12);
  await expect(page.getByText(/0\/12 tonalidades dominadas \(el mismo/)).toBeVisible();
  await page.getByRole('button', { name: /Salió limpio en/ }).click();
  await expect(page.getByText(/1\/12 tonalidades dominadas \(el mismo/)).toBeVisible();
  await page.getByLabel('Vueltas por tonalidad').selectOption('1');
  await expect(page.locator('svg').first()).toBeVisible();
});

test('al imprimir una frase salen la partitura y el título, sin botones ni reproductor', async ({ page }) => {
  await page.goto('/#/vocabulario/arb-48');
  await expect(page.getByRole('button', { name: /Imprimir la frase/ })).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('header.top')).toBeHidden();
  await expect(page.locator('.player').first()).toBeHidden();
  await expect(page.getByRole('button', { name: /Imprimir la frase/ })).toBeHidden();
  await expect(page.locator('svg').first()).toBeVisible();
});

test('«¿en qué tonalidad estamos?»: con la tonalidad tapada no se ve la partitura ni los nombres, y se puede elegir', async ({ page }) => {
  await page.goto('/#/vocabulario/arb-48');
  await page.getByRole('button', { name: 'Armar el recorrido' }).click();
  await page.getByLabel('Ocultar la tonalidad y adivinarla de oído').check();
  await expect(page.getByText(/La tonalidad está tapada/)).toBeVisible();
  await expect(page.getByRole('list', { name: /doce tonalidades de este recorrido/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Salió limpio en/ })).toHaveCount(0);
  // sin sonar, no se puede elegir
  await expect(page.getByRole('group', { name: '¿En qué tonalidad estamos?' }).getByRole('button').first()).toBeDisabled();
  await page.getByLabel('Ocultar la tonalidad y adivinarla de oído').uncheck();
  await expect(page.getByRole('list', { name: /doce tonalidades de este recorrido/ })).toBeVisible();
});
