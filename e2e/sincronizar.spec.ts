import type { BrowserContext } from '@playwright/test';
import { expect, test, unlock } from './helpers';

const CLAVE = 'github_pat_' + 'b'.repeat(40);

/** GitHub de mentira, compartido por los dos «equipos». */
function github() {
  const g = { texto: null as string | null, sha: 0 };
  const poner = (c: BrowserContext) =>
    c.route('https://api.github.com/**', async (r) => {
      const req = r.request();
      const json = (x: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
      expect(req.headers().authorization).toBe(`Bearer ${CLAVE}`);
      if (req.method() === 'PUT') {
        g.texto = Buffer.from(req.postDataJSON().content, 'base64').toString('utf8');
        g.sha++;
        return json({});
      }
      if (req.url().endsWith('datos.json')) return json(g.texto === null ? { sha: 's0', encoding: 'base64', content: Buffer.from('{"app":"harmonyjazz","formato":1,"rev":0,"datos":{}}').toString('base64') } : { sha: `s${g.sha}`, encoding: 'base64', content: Buffer.from(g.texto).toString('base64') });
      return json({ private: true });
    });
  return { g, poner };
}

test('Sincronizar: lo de la compu aparece en el celular, sin recargar, y queda el botón en Hoy', async ({ page, browser }) => {
  const { g, poner } = github();
  await poner(page.context());
  await page.goto('/#/mas');
  await page.evaluate(() => localStorage.setItem('harmonyjazz:settings', JSON.stringify({ view: 'C' })));
  await page.reload();
  await page.getByLabel('Clave de GitHub').fill('cualquiera');
  await page.getByRole('button', { name: 'Conectar y sincronizar' }).click();
  await expect(page.getByText(/no parece la clave/)).toBeVisible();
  await page.getByLabel('Clave de GitHub').fill(CLAVE);
  await page.getByRole('button', { name: 'Conectar y sincronizar' }).click();
  await expect(page.getByText(/Se subió: ajustes/)).toBeVisible();
  expect(g.texto).not.toContain('github_pat');

  const otro = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await poner(otro);
  const celu = await otro.newPage();
  await unlock(celu);
  await celu.goto('/#/mas');
  const si = celu.getByRole('group', { name: 'Transposición' }).getByRole('button').first();
  await expect(si).toHaveAttribute('aria-pressed', 'true');
  await celu.getByLabel('Clave de GitHub').fill(CLAVE);
  await celu.getByRole('button', { name: 'Conectar y sincronizar' }).click();
  await expect(celu.getByText(/Llegó: ajustes/)).toBeVisible();
  await expect(si).toHaveAttribute('aria-pressed', 'false');
  await celu.goto('/#/hoy');
  await celu.getByRole('button', { name: 'Sincronizar' }).click();
  await expect(celu.getByText('Ya estaba todo igual.')).toBeVisible();
  await otro.close();
});
