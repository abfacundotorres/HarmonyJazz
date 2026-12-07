import { cambiarVista, diaTecnica, expect, irA, openBlock, test } from './helpers';

test.describe('Hoy', () => {
  test('abre sin cargar el motor de audio ni las partituras; la partitura llega al abrir un ejercicio', async ({ page }) => {
    // lo que el navegador baja sí o sí para dibujar Hoy: la página, su archivo de entrada y lo que éste importa de forma fija
    const html = await (await page.request.get('/')).text();
    const entry = /src="\.\/(assets\/index-[^"]+\.js)"/.exec(html)![1];
    const code = await (await page.request.get('/' + entry)).text();
    const fixed = [...html.matchAll(/modulepreload[^>]*href="[^"]*\/([^"/]+)"/g), ...code.matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g)].map((m) => m[1]);
    expect(fixed.filter((f) => /^(engine|Notation|PlayAlong|Transcribe|Lessons)-/.test(f))).toEqual([]);
    expect(code.length).toBeLessThan(500_000);

    await page.clock.setFixedTime(diaTecnica(0));
    await page.goto('/#/plan');
    await expect(page.locator('.hero')).toContainText('Tonalidad del día');
    // el ejercicio de técnica siempre trae pentagrama
    await (await openBlock(page, 'Técnica en la tonalidad del día')).locator('details.exercise summary').first().click();
    await expect(page.locator('details.exercise[open] .paper svg').first()).toBeVisible();
    // las demás pantallas se traen de fondo: se llega a Escalas por el grupo Estudiar
    await irA(page, 'Escalas');
    await expect(page.getByRole('heading', { name: 'Estudio de escalas' })).toBeVisible();
  });

  test('Hoy no muestra racha, duración de la sesión, minutos, temporizador ni casilleros', async ({ page }) => {
    // fecha fija: el bloque de calentamiento rota por día y algunos días el texto de un ejercicio dice «2 min.» (eso no es una duración de la sesión)
    await page.clock.setFixedTime(diaTecnica(0));
    await page.goto('/#/plan');
    await expect(page.locator('.hero')).toContainText('Tonalidad del día');
    await expect(page.getByText(/Racha|Duración|min hechos|¿Cómo se arma/)).toHaveCount(0);
    await expect(page.getByLabel('Duración de la sesión')).toHaveCount(0);
    await expect(page.locator('article.block input[type=checkbox]')).toHaveCount(0);
    await expect(page.locator('article.block .mins')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /temporizador/ })).toHaveCount(0);
    expect(await page.locator('article.block').allInnerTexts().then((t) => t.join(' '))).not.toMatch(/\d+ min\b/);
    // el pie con los créditos tampoco: están en Más
    await expect(page.locator('footer.credits')).toHaveCount(0);
  });

  test('si la app queda abierta, al pasar la medianoche el plan cambia de día', async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 10, 16, 23, 58, 0) });
    await page.goto('/#/plan');
    const key = page.locator('.hero .big').first();
    const before = await key.textContent();
    await page.clock.fastForward(3 * 60_000);
    await page.clock.runFor(61_000);
    await expect(key).not.toHaveText(before!);
  });

  test('con datos y sin copia reciente, el aviso aparece arriba y se va al guardar la copia', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('harmonyjazz:mastery', JSON.stringify({ 'scale:ionian:octave': { C: 80 } }));
    });
    await page.goto('/#/hoy');
    await expect(page.locator('.notice:not(.monthbar)')).toContainText('Todavía no hiciste ninguna copia');
    await page.locator('.notice:not(.monthbar)').getByRole('link', { name: 'Ir a la copia' }).click();
    await expect(page).toHaveURL(/#\/mas/);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Guardar copia' }).click();
    await download;
    await page.goto('/#/hoy');
    await expect(page.getByRole('heading', { name: '¿Qué standard estás estudiando?' })).toBeVisible();
    await expect(page.locator('.notice:not(.monthbar)')).toHaveCount(0);
  });

  test('sin datos propios no hay aviso de copia', async ({ page }) => {
    await page.goto('/#/hoy');
    await expect(page.getByRole('heading', { name: '¿Qué standard estás estudiando?' })).toBeVisible();
    await expect(page.locator('.notice:not(.monthbar)')).toHaveCount(0);
  });

  test('leyendo en Si♭, los nombres de las progresiones de la app también están en Si♭; en concierto quedan como son', async ({ page }) => {
    await page.goto('/#/playalong?p=blues-f');
    const tema = page.getByLabel('Tema');
    await expect(tema.locator('option:checked')).toHaveText('Blues de jazz en G');
    await expect(page.getByText(/Tocás en G \(escrito para Si♭\); en concierto suena en F\./)).toBeVisible();
    await cambiarVista(page, 'Concierto');
    await expect(tema.locator('option:checked')).toHaveText('Blues de jazz en F');
    await expect(page.getByText('Tocás en F (concierto).')).toBeVisible();
  });
});

test('Hoy en pantalla grande: los bloques cerrados no se estiran y los ejercicios no llevan viñeta doble', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/plan');
  const bloques = page.locator('.blocks > article.block');
  await expect(bloques.nth(1)).toBeVisible();
  const abierto = (await bloques.nth(0).boundingBox())!;
  const cerrado = (await bloques.nth(1).boundingBox())!;
  // en columnas, el cerrado queda del alto de su título (antes se estiraba hasta igualar al abierto)
  expect(cerrado.height).toBeLessThan(110);
  expect(abierto.height).toBeGreaterThan(cerrado.height + 100);
  const estilo = await page.evaluate(() => getComputedStyle(document.querySelector('.block .bbody li:has(> details.exercise)')!).listStyleType);
  expect(estilo).toBe('none');
});

test.describe('Hoy: el tema en estudio y lo que se toca encima', () => {
  test('sin tema: pregunta qué standard se estudia y ofrece elegirlo; el plan de antes sigue en «Plan del día»', async ({ page }) => {
    await page.goto('/#/hoy');
    await expect(page.getByRole('heading', { name: '¿Qué standard estás estudiando?' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Elegir un tema' })).toHaveAttribute('href', '#/repertorio');
    // lo de antes no está en Hoy…
    await expect(page.locator('.hero')).toHaveCount(0);
    await expect(page.locator('article.block')).toHaveCount(0);
    await expect(page.locator('#repaso')).toHaveCount(0);
    // …pero sigue a un toque
    await page.getByRole('link', { name: 'Plan del día' }).click();
    await expect(page).toHaveURL(/#\/plan$/);
    await expect(page.locator('.hero')).toContainText('Tonalidad del día');
    await expect(page.locator('article.block .bhead')).toHaveCount(3);
  });

  test('con tema: se elige el patrón (tríadas…), arma la partitura sobre sus acordes y la elección se recuerda', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('harmonyjazz:temaestudio')) localStorage.setItem('harmonyjazz:temaestudio', JSON.stringify({ id: 'ii-v-i' })); });
    await page.goto('/#/hoy');
    await expect(page.getByRole('region', { name: 'Tema en estudio' })).toContainText('ii–V–I');
    const sec = page.getByRole('region', { name: 'Para tocar encima' });
    await expect(sec).toBeVisible();
    await expect(sec.locator('.exercise')).toHaveCount(0); // sin elegir no se arma nada
    await sec.locator('.patron-elegir select').selectOption('tri');
    await expect(sec.getByRole('heading', { name: /Tríadas en cada acorde/ })).toBeVisible();
    await expect(sec.locator('.exercise svg').first()).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('harmonyjazz:temaestudio')!))).toEqual({ id: 'ii-v-i', patron: 'tri' });
    // queda elegido al volver
    await page.reload();
    await expect(page.locator('.patron-elegir select')).toHaveValue('tri');
    // y se puede cambiar por otro (tríada + 1)
    await page.locator('.patron-elegir select').selectOption('tri1');
    await expect(page.getByRole('heading', { name: /Tríada \+ una nota de color/ })).toBeVisible();
  });

  test('un tema sin cifrado armable o en 3/4 lo dice en vez de romper', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('harmonyjazz:temaestudio', JSON.stringify({ id: 'u:no-existe', patron: 'tri' })));
    await page.goto('/#/hoy');
    await expect(page.getByRole('region', { name: 'Para tocar encima' })).toContainText('todavía no tiene un cifrado');
  });
});

