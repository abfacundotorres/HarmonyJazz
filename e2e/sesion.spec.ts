import type { Page } from '@playwright/test';
import { expect, sinAtrilAutomatico, test, verSesion } from './helpers';

const HOY = Math.floor(Date.UTC(2026, 11, 28) / 86400000);
const F = 'Dm7 G7 | Cmaj7 | Dm7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 G7 | Cmaj7';
const tema = (id: string, name: string) => ({ id, name, composer: '', key: 'C', mode: 'major', chart: F, tempo: 120, style: 'swing' });
const preparar = async (page: Page, datos: Record<string, unknown>, reloj = true) => {
  if (reloj) await page.clock.setFixedTime(new Date(2026, 11, 28, 12));
  await page.addInitScript((d) => { for (const [k, v] of Object.entries(d)) if (!localStorage.getItem('harmonyjazz:' + k)) localStorage.setItem('harmonyjazz:' + k, JSON.stringify(v)); }, datos);
};
const leer = (page: Page, k: string) => page.evaluate((c) => JSON.parse(localStorage.getItem('harmonyjazz:' + c) ?? 'null'), k);
const barra = (page: Page) => page.getByRole('region', { name: 'Sesión en curso' });
const base = (hechos: number[], largo = 20) => ({
  library: { tunes: [tema('u:ideal', 'My Ideal')] },
  repertorio: { 'u:ideal': { hechos, ultimo: HOY - 2, inicio: HOY - 5 } },
  meta: { meta: { temas: ['My Ideal', 'Misty'], inicio: HOY - 5, semanas: 12, frio: {}, largo, escucha: { 'My Ideal': { v: [], d: [1, 2, 3] } } } },
});

test('un toque la empieza y se recorre sola: anota cómo salió, se deja, se retoma y termina', async ({ page }) => {
  await preparar(page, base([0, 3], 10));
  await page.goto('/#/hoy');
  await page.getByRole('button', { name: 'Empezar la sesión' }).click();
  const b = barra(page);
  await expect(b).toContainText('Paso 1 de 2');
  await expect(b).toContainText('En frío: My Ideal');
  // el Play-along muestra sólo lo del paso, y «Ver todo» trae el resto
  await expect(page.getByRole('heading', { name: 'My Ideal', exact: true })).toBeVisible();
  await expect(page.getByLabel('Tema', { exact: true })).toHaveCount(0);
  await expect(page.locator('.estudio-tema')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver todo el Play-along' }).click();
  await expect(page.getByLabel('Tema', { exact: true })).toBeVisible();
  await expect(page.locator('.estudio-tema')).toBeVisible();
  await b.getByRole('button', { name: 'Me salió' }).click();
  // el paso siguiente es del mismo tema: la pantalla arranca de cero, enfocada
  await expect(b).toContainText('Paso 2 de 2');
  await expect(b).toContainText('My Ideal: fundamentales');
  await expect(page.getByLabel('Tema', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Modo de memoria' })).toBeVisible();
  expect((await leer(page, 'meta')).meta.frio['u:ideal']).toEqual({ d: HOY, i: 1 });
  await b.getByRole('button', { name: 'Dejar por ahora' }).click();
  await expect(b).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Seguir la sesión (paso 2 de 2)' }).click();
  // irse a otra pantalla no la pierde
  await page.goto('/#/metronomo');
  await b.getByRole('button', { name: 'Ir al paso' }).click();
  await expect(page).toHaveURL(/playalong\?p=u%3Aideal.*paso=1/);
  await b.getByRole('button', { name: 'Ya me sale' }).click();
  await expect(page.getByText('Terminaste la sesión de hoy.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hacer otra sesión' })).toBeVisible();
  expect((await leer(page, 'repertorio'))['u:ideal'].hechos).toEqual([0, 1, 3]);
});

test('cada paso del Play-along entra en el celular y la toma completa sigue teniendo micrófono', async ({ page }) => {
  await sinAtrilAutomatico(page);
  const item = (titulo: string, extra: object) => ({ titulo, que: 'Probar.', tema: 'u:ideal', ...extra });
  const p = (n: number, q: string) => item(`Paso ${n}`, { tipo: 'paso', paso: n, href: `#/playalong?p=u%3Aideal${q}` });
  const items = [p(0, ''), p(1, ''), p(2, ''), p(3, ''), p(4, ''), p(5, '&memo=oculto'), item('Retos', { tipo: 'solo', href: '#/playalong?p=u%3Aideal&reto=respiro' }), item('Forma', { tipo: 'forma', href: '#/playalong?p=u%3Aideal&silencios=1' }), item('Grabar', { tipo: 'grabar', paso: 6, href: '#/playalong?p=u%3Aideal&toma=1' })];
  await preparar(page, { ...base([0, 3]), sesionhoy: { sesion: { dia: HOY, t: Date.UTC(2026, 11, 28), items, i: 0, largo: 60, pausa: true } } });
  await page.goto('/#/hoy');
  await page.getByRole('button', { name: /Seguir la sesión/ }).click();
  const esperado = ['.linea, .memoria, .grid2, .melody, .tramos', '.grid2', '.linea', '.tramos', '.grid2', '.plegable', '#retos-solo', '.plegable', '.toma'];
  for (let k = 0; k < items.length; k++) {
    await expect(barra(page)).toContainText(`Paso ${k + 1} de ${items.length}`);
    await expect(page.locator(esperado[k]).locator('visible=true').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    if (k < items.length - 1) await barra(page).getByRole('button', { name: 'Siguiente' }).click();
  }
  await expect(page.locator('.grid2')).toBeHidden();
  await page.getByRole('button', { name: /Empezar la toma/ }).click();
  await expect(page.locator('.tomaconsigna')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: /Cortar la toma/ }).click();
  await barra(page).getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByText('Terminaste la sesión de hoy.')).toBeVisible();
});

test('memorizar por partes: mirar anota dónde te perdiste y arma los pasos de esa parte', async ({ page }) => {
  await preparar(page, { ...base([0, 1, 2, 3, 4]), settings: { autoAtril: true } }, false);
  await page.goto('/#/playalong?p=u%3Aideal&estudio=1&memo=oculto');
  await page.locator('.player input[type="range"]').first().fill('300');
  await page.locator('.player .play').click();
  const atril = page.getByRole('dialog', { name: 'Modo atril' });
  await expect(atril.locator('.bar.now')).toHaveCount(1, { timeout: 15000 });
  await atril.getByRole('button', { name: 'Mirar los acordes' }).click();
  await atril.getByRole('button', { name: 'Detener' }).click();
  await atril.getByRole('button', { name: 'Cerrar el modo atril' }).click();
  expect((await leer(page, 'caidas'))['u:ideal']).toHaveLength(1);
  const s = page.locator('section.plegable').filter({ has: page.getByRole('heading', { name: 'Memorizar por partes' }) });
  await s.locator('summary').first().click();
  await expect(s).toContainText('Donde más te perdés: Compases');
  await s.getByRole('button', { name: 'Compases 5–8' }).click();
  await expect(s.getByRole('status')).toContainText('1 de 4: compases 5–8');
  await expect(page.locator('.loopbar')).toContainText('compases 5–8');
  await s.getByRole('button', { name: 'Siguiente →' }).click();
  await s.getByRole('button', { name: 'Siguiente →' }).click();
  await expect(page.locator('.loopbar')).toContainText('compases 1–8');
  // sonando, pasa solo al tema entero
  await page.locator('.player .play').click();
  await expect(s.getByRole('status')).toContainText('4 de 4: compases 1–16', { timeout: 40000 });
  await atril.getByRole('button', { name: 'Cerrar el modo atril' }).click();
  await s.getByRole('button', { name: 'Me salió sin mirar' }).click();
  await expect(s.getByRole('button', { name: 'Compases 5–8' })).toBeVisible();
});

test('frases al doble donde el ii–V dura un compás', async ({ page }) => {
  await preparar(page, base([0, 1, 2, 3]));
  await page.goto('/#/playalong?p=u%3Aideal&estudio=1');
  const s = page.locator('section.plegable').filter({ has: page.getByRole('heading', { name: 'Frases para este tema' }) });
  await s.locator('summary').first().click();
  const doble = s.getByRole('button', { name: /al doble/ }).or(s.locator('button', { hasText: 'al doble' }));
  for (let k = 0; k < 15 && !(await doble.count()); k++) await s.getByRole('button', { name: /Ver más frases/ }).click();
  await expect(doble.first()).toBeVisible();
  await s.locator('li').filter({ has: page.locator('button', { hasText: 'al doble' }) }).first().locator('summary').click();
  await expect(s.locator('li svg').first()).toBeVisible();
});

test('sigue donde quedó: el tempo del paso y lo pendiente vuelven al otro día', async ({ page }) => {
  await preparar(page, { ...base([3], 10), repertorio: { 'u:ideal': { hechos: [3], ultimo: HOY, inicio: HOY - 5 } } });
  await page.goto('/#/hoy');
  await page.getByRole('button', { name: 'Empezar la sesión' }).click();
  const b = barra(page);
  await expect(b).toContainText('My Ideal: la forma');
  await expect(b).not.toContainText('donde lo dejaste');
  await page.locator('.player input[type="range"]').first().fill('84');
  await b.getByText('Anotar algo para la próxima').click();
  await b.getByLabel('Qué quedó para la próxima').fill('el puente se me va');
  await b.getByRole('button', { name: 'Terminar' }).click();
  await verSesion(page);
  await expect(page.getByText('Quedó pendiente: «el puente se me va»').first()).toBeVisible();
  expect((await leer(page, 'meta')).meta.donde['u:ideal']).toEqual({ d: HOY, p: 0, bpm: 84, nota: 'el puente se me va' });
  await page.clock.setFixedTime(new Date(2026, 11, 29, 12));
  await page.reload();
  await page.getByRole('button', { name: 'Empezar la sesión' }).click();
  await b.getByRole('button', { name: 'Me salió' }).click();
  await expect(b).toContainText('Seguís en 84 bpm, donde lo dejaste.');
  await expect(page.locator('.player input[type="range"]').first()).toHaveValue('84');
  await expect(b.getByLabel('Qué quedó para la próxima')).toHaveValue('el puente se me va');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // la melodía a otro tempo no hereda el de la forma
  await page.goto('/#/playalong?p=u%3Aideal&etapa=1');
  await page.reload();
  await expect(page.locator('.player input[type="range"]').first()).toHaveValue('120');
});

test('calentar abre la rutina con lo que corresponde al largo de la sesión', async ({ page }) => {
  await preparar(page, base([0, 3], 40));
  await page.goto('/#/hoy');
  await page.getByRole('button', { name: 'Empezar la sesión' }).click();
  // a la vista, sólo lo de calentar: ni elegir minutos ni anotar el registro
  await expect(page.getByRole('heading', { name: 'Flexibilidad: ligaduras por armónicos' })).toBeVisible();
  await expect(page.getByLabel('Tiempo disponible')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Registro' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver toda la pantalla de Técnica' }).click();
  await expect(page.getByLabel('Tiempo disponible')).toHaveValue('10');
});
