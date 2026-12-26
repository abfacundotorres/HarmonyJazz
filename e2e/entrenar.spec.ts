import type { Page } from '@playwright/test';
import { corregir } from '../src/content/corregir';
import { fraseEco } from '../src/content/eco';
import { generarLectura } from '../src/content/lectura';
import { notaPedida, preguntaReflejo } from '../src/content/reflejos';
import { midi, pc } from '../src/theory/notes';
import { expect, test } from './helpers';

type Toque = { midi: number; en: number; dur: number };
/**
 * Un micrófono al que se le puede tocar: las muestras reales de trompeta de la app, a la altura pedida. El azar queda fijo para saber qué
 * va a pedir la app sin que la pantalla lo diga.
 */
async function conTrompeta(page: Page, azar = 0.3) {
  await page.addInitScript((x) => {
    Math.random = () => x;
    const w = window as unknown as { tocar: (l: { midi: number; en: number; dur: number }[]) => Promise<void> };
    let ctx: AudioContext | null = null;
    let sale: MediaStreamAudioDestinationNode;
    const muestras: Record<number, string> = { 55: 'G3', 58: 'Bb3', 61: 'Db4', 64: 'E4', 67: 'G4', 70: 'Bb4', 73: 'Db5', 76: 'E5', 79: 'G5' };
    const listas: Record<number, AudioBuffer> = {};
    const abrir = () => {
      if (!ctx) {
        ctx = new AudioContext();
        sale = ctx.createMediaStreamDestination();
        // el ruido de fondo de cualquier micrófono: sin él, los silencios serían ceros exactos, que la app toma por audio perdido
        const ruido = ctx.createBufferSource();
        ruido.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = ruido.buffer.getChannelData(0);
        for (let i = 0, s = 7; i < d.length; i++) d[i] = 0.0008 * ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
        ruido.loop = true;
        ruido.connect(sale);
        ruido.start();
      }
      return ctx;
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const c = abrir();
      await Promise.all(Object.entries(muestras).map(async ([m, f]) => {
        listas[Number(m)] ??= await c.decodeAudioData(await (await fetch(`./samples/trumpet/${f}.mp3`)).arrayBuffer());
      }));
      const s = sale.stream.clone();
      (window as unknown as { mics: MediaStream[] }).mics = [...((window as unknown as { mics?: MediaStream[] }).mics ?? []), s];
      return s;
    };
    w.tocar = async (l) => {
      const c = abrir();
      const t0 = c.currentTime + 0.1;
      let fin = 0;
      for (const n of l) {
        const base = Object.keys(listas).map(Number).reduce((a, b) => (Math.abs(b - n.midi) < Math.abs(a - n.midi) ? b : a));
        const s = c.createBufferSource();
        s.buffer = listas[base];
        s.playbackRate.value = Math.pow(2, (n.midi - base) / 12);
        const g = c.createGain();
        const [a, b] = [t0 + n.en, t0 + n.en + n.dur];
        g.gain.setValueAtTime(0, a);
        g.gain.linearRampToValueAtTime(1, a + 0.01);
        g.gain.setValueAtTime(1, b - 0.03);
        g.gain.linearRampToValueAtTime(0, b);
        s.connect(g).connect(sale);
        s.start(a);
        s.stop(b + 0.02);
        fin = Math.max(fin, n.en + n.dur);
      }
      await new Promise((r) => setTimeout(r, fin * 1000));
    };
  }, azar);
}
const tocar = (page: Page, l: Toque[]) => page.evaluate((x) => (window as unknown as { tocar: (l: Toque[]) => Promise<void> }).tocar(x), l);
const guardado = (page: Page, k: string) => page.evaluate((c) => JSON.parse(localStorage.getItem('harmonyjazz:' + c) ?? 'null'), k);

test.describe('Entrenar', () => {
  test('Eco: contestar bien pasa de frase; una nota errada se marca sin decir cuál era', async ({ page }) => {
    await conTrompeta(page);
    const f = fraseEco(1, () => 0.3);
    const frase = f.notas.map((n) => ({ midi: midi(n.pitch), en: n.start * 0.3, dur: n.dur * 0.3 * 0.85 }));
    expect(corregir(f.notas.map((n) => ({ midi: midi(n.pitch), start: n.start })), frase.map((n) => ({ midi: n.midi, t: n.en * 1000 }))).total).toBe(100);
    await page.goto('/#/entrenar?que=eco');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.turno')).toHaveText('Tocá vos', { timeout: 40_000 });
    await tocar(page, frase.map((n, i) => (i === 1 ? { ...n, midi: n.midi + 3 } : n)));
    await expect(page.locator('.turno')).toHaveText('Casi. Va de nuevo');
    await expect(page.locator('.porNota li')).toHaveText([/bien/, /más grave/, /bien/]);
    await expect(page.locator('.turno')).toHaveText('Tocá vos', { timeout: 20_000 });
    await tocar(page, frase);
    await expect(page.locator('.turno')).toHaveText('¡Bien!');
    await expect(page.locator('.porNota li.bien')).toHaveCount(3);
    await expect(page.getByText(/Frase 2 de/)).toBeVisible();
  });

  test('Reflejos: reconoce la nota en cualquier octava, corrige la errada y guarda lo que cuesta', async ({ page }) => {
    await conTrompeta(page);
    await page.goto('/#/entrenar?que=reflejos');
    const p = preguntaReflejo('guia', {}, () => 0.3);
    const buena = 60 + pc(notaPedida(p));
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.acordote')).toBeVisible();
    await tocar(page, [{ midi: buena, en: 0, dur: 0.4 }]);
    await expect(page.locator('.reflejo')).toContainText('Bien');
    await expect(page.getByText(/^2 de 12/)).toBeVisible();
    await expect(page.locator('.acordote')).toBeVisible();
    await tocar(page, [{ midi: 78, en: 0, dur: 0.4 }]);
    await expect(page.locator('.reflejo')).toContainText(/Era .+; tocaste/);
    const g = await guardado(page, 'reflejos');
    expect(g[p.id].n).toBe(1);
    expect(Object.keys(g)).toHaveLength(2);
    // al volver a la lista el micrófono queda apagado
    const vivos = () => page.evaluate(() => (window as unknown as { mics: MediaStream[] }).mics.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length);
    expect(await vivos()).toBe(1);
    await page.getByRole('link', { name: /Todos los ejercicios/ }).click();
    await expect.poll(vivos).toBe(0);
  });

  test('Lectura: ocho compases leídos bien dan puntaje alto y queda anotada una sola vez', async ({ page }) => {
    await conTrompeta(page);
    const l = generarLectura(1, () => 0.3);
    await page.goto('/#/entrenar?que=lectura');
    await expect(page.locator('.paper svg, svg.abcjs-container, main svg').first()).toBeVisible();
    await page.getByLabel('Tempo').fill('120');
    await page.getByLabel('Tempo').press('Enter');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.turno')).toHaveText('Tocá', { timeout: 40_000 });
    await tocar(page, l.notas.flatMap((n) => (n.pitch ? [{ midi: midi(n.pitch), en: 0.2 + n.start * 0.25, dur: n.dur * 0.25 * 0.85 }] : [])));
    const res = page.locator('p[role=status]').first();
    await expect(res).toContainText('%');
    expect(Number(/(\d+) %/.exec((await res.textContent())!)![1])).toBeGreaterThanOrEqual(90);
    expect((await guardado(page, 'entrenar')).hist).toHaveLength(1);
  });

  test('Pulso: mide que el tempo se apuró', async ({ page }) => {
    await conTrompeta(page);
    await page.goto('/#/entrenar?que=pulso');
    await page.getByLabel('Tempo').fill('120');
    await page.getByLabel('Tempo').press('Enter');
    await page.getByLabel('Solo durante').selectOption('4');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.turno')).toHaveText('Seguí vos', { timeout: 40_000 });
    // la misma nota picada, a 132: cada ataque se ve aunque la altura no cambie
    await tocar(page, Array.from({ length: 14 }, (_, i) => ({ midi: 65, en: i * (60 / 132), dur: 0.36 })));
    await expect(page.getByText(/Te apuraste: terminaste a 13[0-4] bpm/)).toBeVisible();
  });

  test('Reconstruir la forma: sin trompeta, guarda cuándo vuelve cada parte', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('harmonyjazz:library', JSON.stringify({ tunes: [{ id: 'u:abcd', name: 'Prueba', composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7 | Cmaj7 | A7', tempo: 120, style: 'swing' }] })));
    await page.goto('/#/entrenar?que=forma&t=u:abcd');
    await page.getByRole('button', { name: /compases 1 a 4/ }).click();
    const paleta = page.locator('.paletaForma');
    // en Si♭: Em7, A7, Dmaj7, B7
    for (const c of ['E-7', 'A7', 'D∆7', 'B7']) {
      const b = paleta.getByRole('button').filter({ hasText: new RegExp(`^${c.replace('∆', '[∆ΔM△]')}$`) });
      await b.click();
    }
    await expect(page.getByText('La sabés: vuelve más adelante.')).toBeVisible();
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByText('vuelve mañana')).toBeVisible();
    expect(Object.values((await guardado(page, 'formas'))['u:abcd'])).toHaveLength(1);
  });

  test('Chequeo: recorre las cuatro pruebas y se puede saltar una', async ({ page }) => {
    await page.goto('/#/entrenar?que=chequeo');
    await page.getByRole('button', { name: 'Empezar el chequeo' }).click();
    for (const t of ['Eco', 'Reflejos', 'Lectura a primera vista', 'Pulso propio']) {
      await expect(page.getByRole('heading', { name: t })).toBeVisible();
      await page.getByRole('button', { name: 'Saltar esta prueba' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Chequeo mensual' })).toBeVisible();
    expect((await guardado(page, 'entrenar'))?.chequeos).toBeUndefined();
  });
});

test('el buscador del menú encuentra una función por lo que uno diría, y los temas propios', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('harmonyjazz:library', JSON.stringify({ tunes: [{ id: 'u:abcd', name: 'Prueba', composer: '', key: 'C', mode: 'major', chart: 'Dm7 | G7 | Cmaj7 | A7', tempo: 120, style: 'swing' }] })));
  await page.goto('/#/hoy');
  await page.getByRole('button', { name: /menú de pantallas/ }).click();
  const caja = page.getByLabel('Buscar una función o un tema');
  await caja.fill('prueba');
  await expect(page.getByRole('link', { name: 'Tocar Prueba' })).toBeVisible();
  await caja.fill('en qué tono pido el tema');
  await page.getByRole('link', { name: 'Fichas para la jam' }).click();
  // la ficha dice el tono de concierto y el que se lee
  const ficha = page.locator('.fichas li').first();
  await expect(ficha).toContainText('Pedilo en C · vos leés en D');
  await expect(ficha).toContainText('4 compases');
  await expect(ficha).toContainText('no es la tónica');
});

test('el mapa de afinación dice qué notas se corren y qué hacer', async ({ page }) => {
  await page.addInitScript(() => {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const f = (midi: number, offset: number) => ({ day, midi, secs: 5, spread: 4, offset });
    localStorage.setItem('harmonyjazz:longnotes', JSON.stringify({ rows: [58, 60, 65, 74].flatMap((m) => [f(m, m === 60 ? 18 : m === 74 ? -15 : 2), f(m, m === 60 ? 18 : m === 74 ? -15 : 2)]) }));
  });
  await page.goto('/#/escucha?mapa=1');
  const mapa = page.locator('.plegable', { hasText: 'Mapa de afinación' });
  await expect(mapa.locator('tbody tr')).toHaveCount(4);
  await expect(mapa.locator('li')).toHaveCount(2);
  await expect(mapa).toContainText('sacá un poco la bomba del 3.º');
});
