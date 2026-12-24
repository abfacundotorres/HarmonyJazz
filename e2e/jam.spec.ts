import type { Page } from '@playwright/test';
import { expect, test } from './helpers';

const HOY = Math.floor(Date.now() / 86400000);
const FORMA = 'Dm7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | Cmaj7';
const tema = (id: string, name: string) => ({ id, name, composer: '', key: 'C', mode: 'major', chart: FORMA, tempo: 300, style: 'swing' });
const sabido = { hechos: [0, 1, 2, 3, 4, 5, 6], ultimo: HOY - 5, inicio: HOY - 30 };
const preparar = (page: Page, extra: Record<string, unknown> = {}) =>
  page.addInitScript((datos) => {
    for (const [k, v] of Object.entries(datos)) if (localStorage.getItem(`harmonyjazz:${k}`) === null) localStorage.setItem(`harmonyjazz:${k}`, JSON.stringify(v));
  }, {
    settings: { autoAtril: false },
    library: { tunes: [tema('u:ideal', 'My Ideal'), tema('u:misty', 'Misty')] },
    repertorio: { 'u:ideal': sabido, 'u:misty': sabido },
    meta: { meta: { temas: ['My Ideal', 'Misty'], inicio: HOY - 40, semanas: 12, frio: {}, largo: 20 } },
    ...extra,
  });
const leer = (page: Page, k: string) => page.evaluate((x) => JSON.parse(localStorage.getItem(`harmonyjazz:${x}`) ?? 'null'), k);
const abrir = async (page: Page, titulo: string) => {
  const s = page.locator('section.plegable').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });
  if (!(await s.locator('> details').evaluate((d) => (d as HTMLDetailsElement).open))) await s.locator('> details > summary').click();
  return s;
};

test('seguí la forma: en el atril, la banda se calla y avisa que sigas vos', async ({ page }) => {
  await preparar(page, { settings: { autoAtril: true } });
  await page.goto('/#/playalong?p=u:ideal&estudio=1');
  const s = await abrir(page, 'Seguí la forma');
  await s.getByRole('button', { name: '2 compases' }).click();
  await expect(s.getByRole('button', { name: '2 compases' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.player .play').click();
  const atril = page.getByRole('dialog', { name: 'Modo atril' });
  await expect(atril.getByText('La banda se calló: seguí vos')).toBeVisible({ timeout: 25000 });
  await expect(atril.locator('.bar.now')).toHaveCount(0); // no se ve por dónde va
  await expect(atril.getByText('La banda se calló: seguí vos')).toHaveCount(0, { timeout: 8000 });
});

test('intro, y el final pedido desde el atril termina solo', async ({ page }) => {
  await preparar(page, { settings: { autoAtril: true }, arreglo: { intro: true } });
  await page.goto('/#/playalong?p=u:ideal');
  await page.locator('.player .play').click();
  const atril = page.getByRole('dialog', { name: 'Modo atril' });
  await expect(atril.getByText('· intro…')).toBeVisible({ timeout: 15000 });
  await atril.getByRole('button', { name: 'Fin', exact: true }).click();
  await expect(atril.getByRole('button', { name: 'Fin', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(atril.getByText('Final: quedate con la banda')).toBeVisible({ timeout: 20000 });
  await expect(atril.getByRole('button', { name: 'Reproducir' })).toBeVisible({ timeout: 15000 });
});

test('la intro y el final se eligen en «Más» y quedan guardados', async ({ page }) => {
  await preparar(page);
  await page.goto('/#/playalong?p=u:ideal');
  await page.locator('.player summary', { hasText: 'Más' }).click();
  await page.getByLabel('Intro (los últimos 4 compases)').check();
  await page.getByLabel('Final al terminar una toma').check();
  await expect.poll(() => leer(page, 'arreglo')).toEqual({ intro: true, final: true });
});

test('frases para este tema: se eligen, se oyen en su lugar y quedan', async ({ page }) => {
  await preparar(page);
  await page.goto('/#/playalong?p=u:ideal&estudio=1');
  let s = await abrir(page, 'Frases para este tema');
  await s.getByRole('button', { name: /^Usar .* en este tema$/ }).first().click();
  await expect(s.getByRole('heading', { name: 'Las que estás usando' })).toBeVisible();
  await s.getByRole('button', { name: 'Oírlas en su lugar' }).click();
  await expect(s.getByRole('button', { name: /Dejar de oírlas/ })).toHaveAttribute('aria-pressed', 'true');
  expect((await leer(page, 'frasestema'))['u:ideal']).toHaveLength(1);
  await page.reload();
  s = await abrir(page, 'Frases para este tema');
  await expect(s.locator('details[open] svg').first()).toBeVisible(); // la partitura de la elegida
  await s.getByRole('button', { name: /en loop: c/ }).first().click();
  await s.getByRole('button', { name: /^Sacar / }).click();
  await expect.poll(() => leer(page, 'frasestema')).toEqual({});
});

test('avisos: enlace de Google Calendar y archivo para otros', async ({ page }) => {
  await preparar(page);
  await page.goto('/#/hoy');
  await page.locator('summary', { hasText: 'Avisos en el calendario' }).click();
  await page.getByRole('button', { name: 'Vie', exact: true }).click();
  await page.getByLabel('Hora').fill('20:15');
  const href = await page.getByRole('link', { name: 'Agregar a Google Calendar' }).getAttribute('href');
  const q = new URL(href!).searchParams;
  expect(q.get('recur')).toMatch(/^RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=\d{8}T235959Z$/);
  expect(q.get('dates')).toMatch(/T201500\/\d{8}T203500$/);
  const espera = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Bajar para otro calendario' }).click();
  expect((await espera).suggestedFilename()).toBe('practica-harmonyjazz.ics');
  for (const d of ['Lun', 'Mié']) await page.getByRole('button', { name: d, exact: true }).click();
  await expect(page.getByText('Elegí al menos un día y una hora.')).toBeVisible();
});

test('simulacro de jam: piden un tema, se toca y no pisa la lista del concierto', async ({ page }) => {
  await preparar(page, { concierto: { temas: [], pausa: 5, grabar: false } });
  await page.goto('/#/concierto');
  await page.getByLabel('También en otra tonalidad (difícil)').check();
  await page.getByRole('button', { name: 'Que me pidan un tema' }).click();
  const escena = page.getByRole('region', { name: 'Concierto en curso' });
  await expect(escena).toContainText('Simulacro de jam: te piden');
  await expect(escena).toContainText('No es su tono habitual');
  await expect(escena).not.toContainText('300 bpm');
  await escena.getByRole('button', { name: 'Empezar ya' }).click();
  await expect(escena).toContainText('Intro', { timeout: 10000 });
  await expect(escena).toContainText(/Vuelta \d de 3/);
  await escena.getByRole('button', { name: 'Terminar el simulacro' }).click();
  await expect(page.getByRole('heading', { name: 'Terminó el simulacro' })).toBeVisible();
  await page.getByRole('button', { name: 'Anotar y terminar' }).click();
  await expect(page.getByText('Quedó anotado como tocado hoy.')).toBeVisible();
  expect((await leer(page, 'concierto')).ultimo).toBeUndefined();
});
