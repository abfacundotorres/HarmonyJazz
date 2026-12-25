import type { BrowserContext, Page } from '@playwright/test';
import { expect, makeWav, openAudio, test, unlock } from './helpers';

const CLAVE = 'github_pat_' + 'c'.repeat(40);
/** Git de mentira, compartido por los dos equipos. */
function github() {
  const blobs = new Map<string, Buffer>(), commits = new Map<string, string>(), refs = new Map<string, string>();
  let n = 0;
  const sha = () => (++n).toString(16).padStart(40, '0');
  const poner = async (c: BrowserContext) => {
    await c.addInitScript((k) => localStorage.setItem('hj:sync-clave', k), CLAVE);
    await c.route('https://api.github.com/**', async (r) => {
      const q = r.request();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': 'authorization,content-type' };
      const j = (x: unknown) => r.fulfill({ contentType: 'application/json', headers, body: JSON.stringify(x) });
      const ruta = q.url().replace(/^.*harmonyjazz-datos/, '');
      const b = q.method() === 'GET' || q.method() === 'DELETE' ? null : q.postDataJSON();
      const s = sha();
      if (ruta === '/git/blobs') return blobs.set(s, Buffer.from(b.content, 'base64')), j({ sha: s });
      if (ruta === '/git/trees') return j({ sha: s });
      if (ruta === '/git/commits') return commits.set(s, b.message), j({ sha: s });
      if (ruta === '/git/refs') return refs.set(b.ref, b.sha), j({});
      if (ruta.startsWith('/git/refs/')) return q.method() === 'DELETE' ? refs.delete(ruta.slice(5)) : refs.set(ruta.slice(5), b.sha), j({});
      if (ruta.startsWith('/git/matching-refs/')) return j([...refs].map(([ref, x]) => ({ ref, object: { sha: x } })));
      if (ruta.startsWith('/git/commits/')) return j({ message: commits.get(ruta.slice(13)) });
      if (ruta.startsWith('/git/blobs/')) return r.fulfill({ headers, contentType: 'application/octet-stream', body: blobs.get(ruta.slice(11))! });
      return j({ private: true });
    });
  };
  return { poner, refs, peso: () => [...blobs.values()].reduce((a, b) => a + b.length, 0) };
}
/** Las pistas del único audio guardado, por IndexedDB: `poner` las inventa; si no, las lee. */
const pistas = (page: Page, poner: boolean) =>
  page.evaluate(async (poner) => {
    const abrir = (n: string, t?: string) => new Promise<IDBDatabase>((r, x) => { const q = indexedDB.open(n, 1); q.onupgradeneeded = () => t && q.result.createObjectStore(t); q.onsuccess = () => r(q.result); q.onerror = () => x(q.error); });
    const pedir = <T,>(q: IDBRequest<T>) => new Promise<T>((r, x) => { q.onsuccess = () => r(q.result); q.onerror = () => x(q.error); });
    const [id] = await pedir((await abrir('harmonyjazz-audio')).transaction('meta').objectStore('meta').getAllKeys());
    const db = await abrir('harmonyjazz-pistas', 'pistas');
    const sr = 44100, largo = sr * 6, desde = 2000;
    let s = 1;
    const ruido = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
    const onda = (hz: number) => { let y = 0; return Int16Array.from({ length: largo }, (_, i) => { y = 0.9 * y + ruido() * 0.3; return 9000 * Math.sin((i * 2 * Math.PI * hz) / sr) + 9000 * y; }); };
    const [a, b, c, d, sol] = [80, 110, 300, 500, 700].map(onda);
    const otros = c.map((v, i) => v + sol[i]);
    const orig: Record<string, Int16Array> = { drums: a, bass: b, other: otros, vocals: d, solista: sol };
    if (poner) {
      const e = (x: Int16Array) => ({ left: x, right: x });
      await pedir(db.transaction('pistas', 'readwrite').objectStore('pistas').put({ sampleRate: sr, total: sr * 8, desde, pistas: { drums: e(a), bass: e(b), other: e(otros), vocals: e(d) }, solista: { datos: sol, instrumento: 'trompeta' }, huella: 'h1' }, id));
      return null;
    }
    const r = (await pedir(db.transaction('pistas').objectStore('pistas').get(id))) as { total: number; desde: number; huella: string; pistas: Record<string, { left: Int16Array; right: Int16Array }>; solista: { datos: Int16Array } };
    // de cada pista: parecido con la original y corrimiento en muestras
    const compara = (x: Int16Array, y: Int16Array) => {
      let mejor = -1, corrido = 0;
      for (let g = -40; g <= 40; g++) {
        let xy = 0, xx = 0, yy = 0;
        for (let i = sr * 4; i < sr * 4 + 8000; i++) { xy += x[i] * y[i + g]; xx += x[i] * x[i]; yy += y[i + g] * y[i + g]; }
        const k = xy / Math.sqrt(xx * yy);
        if (k > mejor) { mejor = k; corrido = g; }
      }
      return { mejor, corrido, largo: y.length };
    };
    return { total: r.total, desde: r.desde, huella: r.huella, pistas: Object.fromEntries(Object.entries(orig).map(([k, x]) => [k, compara(x, k === 'solista' ? r.solista.datos : r.pistas[k].right)])) };
  }, poner);

test('un audio separado en la compu se baja en el celular con las pistas calzadas', async ({ page, browser }) => {
  const { poner, refs, peso } = github();
  await poner(page.context());
  await openAudio(page, await makeWav({ seconds: 8 }));
  await pistas(page, true);
  const caja = page.locator('#audios-compartidos');
  await caja.getByRole('button', { name: /^Enviar / }).click();
  await expect(caja.getByText(/ya está para el otro equipo, con sus pistas/)).toBeVisible({ timeout: 60_000 });
  await expect(caja.getByRole('button', { name: /^Enviar de nuevo / })).toBeVisible();
  await expect(caja.getByText('Para bajar acá')).toHaveCount(0);
  expect(refs.size).toBe(1);

  const otro = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await poner(otro);
  const celu = await otro.newPage();
  await unlock(celu);
  await celu.goto('/#/transcribir');
  const caja2 = celu.locator('#audios-compartidos');
  await caja2.getByRole('button', { name: /^Bajar / }).click();
  await expect(caja2.getByText(/listo, con sus pistas separadas/)).toBeVisible({ timeout: 60_000 });
  expect(await celu.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const r = (await pistas(celu, false))!;
  expect([r.total, r.desde, r.huella]).toEqual([44100 * 8, 2000, 'h1']);
  for (const [k, p] of Object.entries(r.pistas)) {
    expect(p.corrido, k).toBe(0);
    expect(p.largo, k).toBe(44100 * 6);
    expect(p.mejor, k).toBeGreaterThan(0.98);
  }
  // se abre y ofrece las pistas sin separar de nuevo
  await celu.locator('.tracklist .link').first().click();
  const panel = celu.locator('details.panel', { hasText: 'Separar instrumentos' });
  await expect(async () => {
    if (!(await panel.evaluate((e: HTMLDetailsElement) => e.open))) await panel.locator('summary').first().click();
    await expect(panel.getByText(/Pistas guardadas en este navegador/)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  // sacarlo de GitHub no lo borra de acá
  celu.on('dialog', (d) => d.accept());
  await caja2.locator('summary').click();
  await caja2.getByRole('button', { name: /^Sacar / }).click();
  await expect(caja2.getByText(/ya no está en GitHub/)).toBeVisible();
  await expect(celu.locator('.tracklist .link')).toHaveCount(1);
  expect(peso()).toBeGreaterThan(0);
  await otro.close();
});
