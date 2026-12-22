import { abrirEstudio, expect, test } from './helpers';
import type { Page } from '@playwright/test';

// Lo que enseña a tocar: retos verificados por el micrófono, retos de solo, motivo, cuatros alternados y diagnóstico.
const TEMA = { id: 'u:ensenar', name: 'Tema de práctica', composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7', tempo: 120, style: 'swing' };
const conTema = (page: Page) => page.addInitScript((t) => localStorage.setItem('harmonyjazz:library', JSON.stringify({ tunes: [t] })), TEMA);
const abrir = async (page: Page) => {
  await conTema(page);
  await page.goto('/#/playalong?p=u:ensenar');
  await page.waitForSelector('.board');
};

test('el reto del micrófono se puede pedir con fundamentales o con guide tones', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Activar micrófono' }).click();
  const grupo = page.getByRole('group', { name: 'Qué tocar en el reto' });
  await expect(grupo.getByRole('button', { name: 'Guide tones' })).toHaveAttribute('aria-pressed', 'true');
  await grupo.getByRole('button', { name: 'Fundamentales' }).click();
  await expect(page.getByText('Reto fundamentales')).toBeVisible();
  await expect(page.getByText(/fundamental de cada acorde/)).toBeVisible();
});
