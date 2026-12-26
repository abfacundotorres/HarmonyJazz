import { describe, expect, it } from 'vitest';
import { agregarTemaMeta, agregarVersion, anotarFrio, diaConTema, empezar, escuchado, escuchaDe, etapaDe, pasoDeMeta, quitarVersion, semanasSugeridas, VERSIONES, armarSesion, type Contexto, estadoMeta, idDeTitulo, largoSugerido, type Meta, conciertoPendiente, faltanParaConcierto, metaNueva, paraFrio, primeroMeta, quitarTemaMeta, reiniciarMeta, sinEstrenar, dejarEn, notaDe, tempoDe, TEMAS_INICIALES } from './meta';
import { RETOS } from './retosSolo';

const HOY = 20000;
const tunes = TEMAS_INICIALES.map((name, i) => ({ id: `u:tema${i}`, name }));
const av = (hechos: number[], ultimo = HOY - 1) => ({ hechos, ultimo, inicio: HOY - 10 });
const ctx = (x: Partial<Contexto> = {}): Contexto => ({ rep: {}, tunes, flojos: {}, hoy: HOY, largo: 20, retos: RETOS, ...x });
/** Una meta con la escucha del primer tema ya hecha, para mirar el resto de la sesión. */
const escuchada = (dia = HOY - 10): Meta => ({ ...metaNueva(dia), escucha: Object.fromEntries(TEMAS_INICIALES.map((t) => [t, { v: [], d: [1, 2, 3] }])) });
const tomas = Object.fromEntries(tunes.map((t) => [t.id, { primera: 1 }]));
const tipos = (x: Partial<Contexto> = {}, m = escuchada()) => armarSesion(m, ctx({ tomas, ...x })).map((i) => i.tipo);

describe('estado de la meta', () => {
  it('reconoce los temas cargados aunque el título venga escrito distinto', () => {
    expect(idDeTitulo('Misty', [{ id: 'a', name: 'MISTY' }])).toBe('a');
    expect(idDeTitulo('My Ideal', [{ id: 'b', name: 'My Ideal (ballad)' }])).toBe('b');
    expect(idDeTitulo('Oleo', [])).toBeNull();
  });
  it('un tema se sabe con melodía, solo y forma de memoria; el actual es el primero que falta', () => {
    const e = estadoMeta(metaNueva(HOY), { 'u:tema0': av([0, 1, 2, 3, 4, 5]), 'u:tema1': av([0, 5]) }, tunes, HOY);
    expect(e.sabidos).toBe(1);
    expect(e.actual?.titulo).toBe(TEMAS_INICIALES[1]);
    expect(e.diasQuedan).toBe(168);
    expect(e.porTema).toBe(24);
    expect(e.alcanzan).toBe(7);
  });
  it('si no dan los días, dice cuántos temas entran', () => {
    const e = estadoMeta({ ...metaNueva(HOY - 60), semanas: 12 }, {}, tunes, HOY);
    expect(e).toMatchObject({ diasQuedan: 24, porTema: 3, alcanzan: 2 });
  });
});

describe('repaso en frío', () => {
  it('las esperas se alargan cuando sale y vuelven a un día cuando no', () => {
    let m = metaNueva(HOY);
    const esperas: number[] = [];
    for (let k = 0; k < 6; k++) { m = anotarFrio(m, 'x', true, HOY + k); esperas.push(m.frio.x.i); }
    expect(esperas).toEqual([1, 3, 7, 14, 30, 30]);
    expect(anotarFrio(m, 'x', false, HOY).frio.x).toEqual({ d: HOY, i: 1 });
  });
  it('sólo entran temas con la forma aprendida, no el mismo día que se tocaron, y el más atrasado va primero', () => {
    const m = { ...metaNueva(HOY - 30), frio: { 'u:tema2': { d: HOY - 9, i: 3 } } };
    const rep = { 'u:tema0': av([]), 'u:tema1': av([0], HOY), 'u:tema2': av([0, 1]), 'u:tema3': av([0], HOY - 2) };
    expect(paraFrio(m, rep, tunes, HOY).map((t) => t.id)).toEqual(['u:tema2', 'u:tema3']);
  });
});

describe('la sesión', () => {
  it('sin el tema cargado, lo primero es cargarlo', () => {
    const s = armarSesion(escuchada(), ctx({ tunes: [], largo: 10 }));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ tipo: 'cargar', href: '#/repertorio?buscar=My%20Ideal' });
  });
  it('crece con el tiempo que hay', () => {
    const rep = { 'u:tema0': av([0]) };
    expect(tipos({ rep, largo: 10 })).toEqual(['frio', 'paso']);
    expect([0, 1, 2].map((k) => tipos({ rep, largo: 20, hoy: HOY + k }))).toEqual([['calentar', 'frio', 'solo'], ['calentar', 'frio', 'paso'], ['calentar', 'frio', 'paso']]);
    expect(tipos({ rep, largo: 40 })).toEqual(['calentar', 'frio', 'paso', 'solo']);
    expect(tipos({ rep, largo: 60, flojos: { 'u:tema0': [3] } })).toHaveLength(5);
  });
  it('nunca amontona: a cada cosa de fondo le tocan al menos diez minutos, y lo que no entra aparece otro día', () => {
    const reps: Contexto['rep'][] = [{}, { 'u:tema0': av([0, 1, 3]) }, { 'u:tema0': av([0, 1, 2, 3, 4, 5]), 'u:tema1': av([0, 1, 3]) }, { 'u:tema0': av([0, 1, 2, 3, 4, 5]), 'u:tema1': av([0, 1, 2, 3, 4, 5]) }];
    for (const rep of reps) {
      const flojos = { 'u:tema0': [1], 'u:tema1': [2], 'u:tema2': [2] };
      for (const [largo, max] of [[10, 2], [20, 3], [40, 5], [60, 6]] as const) for (let k = 0; k < 30; k++) expect(tipos({ rep, flojos, largo, hoy: HOY + k }).length).toBeLessThanOrEqual(max);
      const vistos = (largo: 20 | 40) => new Set(Array.from({ length: 30 }, (_, k) => tipos({ rep, flojos, largo, hoy: HOY + k })).flat());
      expect([...vistos(20)].sort()).toEqual([...vistos(40)].sort());
      expect(vistos(20)).toContain('paso');
    }
  });
  it('una prueba en frío ya hecha hoy no se reemplaza por otra', () => {
    const rep = { 'u:tema0': av([0]), 'u:tema1': av([0]) };
    const m = escuchada();
    expect(tipos({ rep, largo: 10 }, m)).toContain('frio');
    expect(tipos({ rep, largo: 10 }, anotarFrio(m, 'u:tema0', true, HOY))).toEqual(['paso']);
  });
  it('el paso que sigue abre el Play-along con la grilla que corresponde', () => {
    const paso = (hechos: number[]) => armarSesion(escuchada(), ctx({ rep: { 'u:tema0': av(hechos, HOY) }, largo: 10 }))[0];
    expect(paso([])).toMatchObject({ paso: 3 });
    expect(paso([3]).href).toContain('memo=pistas');
    expect(paso([0, 3]).href).toContain('memo=gradual');
    expect(paso([0, 1, 2, 3, 4])).toMatchObject({ paso: 5, tema: 'u:tema0' });
    expect(paso([0, 1, 2, 3, 4]).href).toContain('memo=oculto');
  });
  it('el solo propone el primer reto que falta en ese tema', () => {
    const rep = { 'u:tema0': { ...av([0]), retos: { respiro: { dia: 1 } } } };
    expect(armarSesion(escuchada(), ctx({ rep, largo: 60 })).find((i) => i.tipo === 'solo')?.href).toContain('reto=guide');
  });
  it('en una sesión larga con dos temas sabidos se graba y se tocan seguidos', () => {
    const rep = { 'u:tema0': av([0, 1, 2, 3, 4, 5]), 'u:tema1': av([0, 1, 2, 3, 4, 5, 6]) };
    const largo = tipos({ rep, largo: 60 });
    expect(largo).toHaveLength(6);
    expect(largo.slice(0, 4)).toEqual(['calentar', 'frio', 'frio', 'paso']);
    expect(largo[5]).toBe('concierto');
    const dias = Array.from({ length: 4 }, (_, k) => tipos({ rep, largo: 60, hoy: HOY + k }, { ...escuchada(), concierto: 2 }));
    expect(new Set(dias.flat())).toEqual(new Set(['calentar', 'frio', 'paso', 'solo', 'forma', 'grabar', 'set']));
  });
  it('seguir la forma aparece algunos días en las sesiones de 20 y necesita saber las fundamentales', () => {
    const rep = { 'u:tema0': av([0, 1, 3]) };
    const hay = (hoy: number, r = rep) => armarSesion(escuchada(), ctx({ rep: r, largo: 20, hoy })).some((i) => i.tipo === 'forma');
    const dias = Array.from({ length: 12 }, (_, k) => HOY + k);
    expect(dias.some((h) => hay(h)) && !dias.every((h) => hay(h))).toBe(true);
    expect(dias.some((h) => hay(h, { 'u:tema0': av([0, 3]) }))).toBe(false);
  });
  it('con todos aprendidos sigue habiendo qué tocar, aun con diez minutos', () => {
    const rep = Object.fromEntries(tunes.map((t) => [t.id, av([0, 1, 2, 3, 4, 5, 6], HOY)]));
    expect(tipos({ rep, largo: 10 })).toEqual(['concierto']);
    expect(tipos({ rep, largo: 10 }, { ...escuchada(), concierto: 8 })).toEqual(['set']);
  });
  it('tras cuatro días sin tocar propone una sesión corta', () => {
    const m = { ...metaNueva(HOY - 20), largo: 40 as const };
    expect(largoSugerido({ ...m, sesion: HOY - 1 }, HOY)).toBe(40);
    expect(largoSugerido({ ...m, sesion: HOY - 4 }, HOY)).toBe(10);
  });
});

describe('la lista', () => {
  it('se agrega sin repetir, se quita y se elige cuál va primero', () => {
    const m = metaNueva(HOY);
    expect(agregarTemaMeta(m, ' misty ')).toBe(m);
    expect(agregarTemaMeta(m, '  ')).toBe(m);
    expect(agregarTemaMeta(m, 'Solar').temas).toHaveLength(9);
    expect(quitarTemaMeta(m, 'Misty').temas).not.toContain('Misty');
    expect(primeroMeta(m, 'Oleo').temas.slice(0, 2)).toEqual(['Oleo', 'My Ideal']);
  });
});

describe('tres semanas por tema', () => {
  it('el plazo sale de la cantidad de temas', () => {
    expect(metaNueva(HOY).semanas).toBe(24);
    expect(semanasSugeridas(0)).toBe(1);
    expect(semanasSugeridas(20)).toBe(60);
  });
  it('las etapas van melodía y forma, armonía y solo, y de memoria; se avanza cuando sale', () => {
    const e = (hechos: number[]) => { const rep = { a: av(hechos) }; return [etapaDe(rep, 'a'), pasoDeMeta(rep, 'a')]; };
    expect(e([])).toEqual([0, 3]);
    expect(e([3])).toEqual([0, 0]);
    expect(e([0, 3])).toEqual([1, 1]);
    expect(e([0, 1, 2, 3])).toEqual([1, 4]);
    expect(e([0, 1, 2, 3, 4])).toEqual([2, 5]);
    expect(e([0, 1, 2, 3, 4, 5, 6])).toEqual([2, null]);
    expect(etapaDe({}, null)).toBe(0);
  });
  it('cuenta los días desde la primera vez', () => {
    const m = empezar(empezar(metaNueva(HOY), 'Misty', HOY), 'Misty', HOY + 5);
    expect(diaConTema(m, 'Misty', HOY + 5)).toBe(6);
    expect(diaConTema(m, 'Oleo', HOY)).toBeNull();
  });
});

describe('escucha y primera toma', () => {
  it('pide escuchar tres días distintos, una vez por día', () => {
    let m = metaNueva(HOY);
    expect(armarSesion(m, ctx({ largo: 10 })).map((i) => i.tipo)).toEqual(['escuchar', 'paso']);
    m = escuchado(escuchado(m, 'My Ideal', HOY), 'My Ideal', HOY);
    expect(escuchaDe(m, 'My Ideal').d).toEqual([HOY]);
    expect(diaConTema(m, 'My Ideal', HOY)).toBe(1);
    expect(armarSesion(m, ctx({ largo: 10 })).map((i) => i.tipo)).toEqual(['paso']);
    expect(armarSesion(m, ctx({ largo: 10, hoy: HOY + 1 })).map((i) => i.tipo)).toContain('escuchar');
    m = escuchado(escuchado(m, 'My Ideal', HOY + 1), 'My Ideal', HOY + 2);
    expect(armarSesion(m, ctx({ largo: 10, hoy: HOY + 3 })).map((i) => i.tipo)).not.toContain('escuchar');
  });
  it('pide la primera toma después de escuchar, hasta que se guarda o el tema avanza', () => {
    const m = escuchada();
    expect(armarSesion(m, ctx()).map((i) => i.tipo)).toContain('primera');
    expect(armarSesion(m, ctx({ tomas })).map((i) => i.tipo)).not.toContain('primera');
    expect(armarSesion(m, ctx({ rep: { 'u:tema0': av([0, 1, 3]) } })).map((i) => i.tipo)).not.toContain('primera');
    expect(armarSesion(metaNueva(HOY), ctx()).map((i) => i.tipo)).not.toContain('primera');
  });
  it('un tema recién sabido pide su toma de cierre en los días siguientes', () => {
    expect(Array.from({ length: 9 }, (_, k) => tipos({ hoy: HOY + k, rep: { 'u:tema0': av([0, 1, 2, 3, 4, 5], HOY) } })).flat()).toContain('grabar');
  });
  it('volver a empezar cuenta desde hoy sin perder la lista, las versiones ni los repasos', () => {
    const m = { ...empezar(agregarVersion(metaNueva(HOY - 1), 'Misty', 'A'), 'My Ideal', HOY - 1), sesion: HOY - 1, largo: 40 as const };
    expect(sinEstrenar(m, {}, tunes)).toBe(true);
    expect(sinEstrenar(escuchado(m, 'My Ideal', HOY - 1), {}, tunes)).toBe(false);
    expect(sinEstrenar(m, { 'u:tema0': av([3]) }, tunes)).toBe(false);
    const r = reiniciarMeta(m, HOY);
    expect(r).toMatchObject({ inicio: HOY, largo: 40, temas: m.temas, escucha: m.escucha });
    expect(diaConTema(r, 'My Ideal', HOY)).toBeNull();
    expect(estadoMeta(r, {}, tunes, HOY).diasQuedan).toBe(168);
  });
  it('sigue donde quedó: el tempo vale para el mismo paso y la nota para todo lo que trabaje ese tema', () => {
    const m = dejarEn(dejarEn(escuchada(), 'u:tema0', { p: 3, bpm: 72 }, HOY - 1), 'u:tema0', { nota: ' el puente ' }, HOY);
    expect(tempoDe(m, 'u:tema0', 3)).toBe(72);
    expect(tempoDe(m, 'u:tema0', 0)).toBeNull();
    expect(tempoDe(m, 'u:tema1', 3)).toBeNull();
    const items = armarSesion(m, ctx({ largo: 40, tomas }));
    expect(items[0].href).toBe('#/tecnica?min=10');
    expect(notaDe(m, items[0])).toBe('');
    const paso = items.find((i) => i.tipo === 'paso')!;
    expect(paso.href).toContain('etapa=3');
    expect(notaDe(m, paso)).toBe('el puente');
  });
  it('las versiones no se repiten, tienen tope y se quitan', () => {
    let m = agregarVersion(agregarVersion(metaNueva(HOY), 'Misty', ' A '), 'Misty', 'A');
    expect(escuchaDe(m, 'Misty').v).toEqual(['A']);
    for (const x of 'BCDEFG') m = agregarVersion(m, 'Misty', x);
    expect(escuchaDe(m, 'Misty').v).toHaveLength(5);
    expect(escuchaDe(quitarVersion(m, 'Misty', 'A'), 'Misty').v).not.toContain('A');
    expect(TEMAS_INICIALES.every((t) => VERSIONES[t]?.length)).toBe(true);
  });
  it('sin trompeta: escuchar, recordar y oído; nada para tocar', () => {
    expect(tipos({ sinTrompeta: true })).toEqual(['escuchar', 'oido']);
    expect(tipos({ sinTrompeta: true, largo: 40, rep: { 'u:tema0': av([3]), 'u:tema1': av([0]) } })).toEqual(['escuchar', 'mental', 'mental', 'oido']);
    expect(tipos({ sinTrompeta: true, largo: 10, rep: { 'u:tema0': av([3]) } })).toEqual(['escuchar', 'mental']);
  });
});

describe('entrenar en la sesión', () => {
  const dias = (x: Partial<Contexto>) => Array.from({ length: 24 }, (_, k) => armarSesion(escuchada(), ctx({ tomas, largo: 40, hoy: HOY + k, ...x })).filter((i) => i.tipo === 'entrenar')).flat();
  it('con las guide tones sabidas alterna Eco y Reflejos sobre el tema; antes no', () => {
    expect(dias({ rep: { 'u:tema0': av([0, 1, 3]) } })).toEqual([]);
    expect(new Set(dias({ rep: { 'u:tema0': av([0, 1, 2, 3]) } }).map((i) => i.href))).toEqual(new Set(['#/entrenar?que=eco', '#/entrenar?que=reflejos&t=u%3Atema0']));
  });
  it('sin trompeta, un día oído y otro reconstruir la forma', () => {
    const l = [0, 1].map((k) => armarSesion(escuchada(), ctx({ sinTrompeta: true, hoy: HOY + k, rep: { 'u:tema0': av([0, 3]) } })).pop()!);
    expect(l.map((i) => i.tipo).sort()).toEqual(['entrenar', 'oido']);
    expect(l.find((i) => i.tipo === 'entrenar')!.href).toContain('que=forma');
  });
});

describe('improvisar y tocar en vivo', () => {
  it('el solo trabaja lo más flojo de las tomas, salvo que ya esté logrado en ese tema', () => {
    const solo = (retos: Record<string, { dia: number }>) => armarSesion(escuchada(), ctx({ largo: 60, retoFlojo: 'final', rep: { 'u:tema0': { ...av([0]), retos } } })).find((i) => i.tipo === 'solo')!;
    expect(solo({}).href).toContain('reto=final');
    expect(solo({}).que).toContain('lo más flojo');
    expect(solo({ final: { dia: 1 } }).href).toContain('reto=respiro');
  });
  it('hay un miniconcierto cada dos temas aprendidos', () => {
    const m = metaNueva(HOY);
    expect([0, 1, 2, 3, 4].map((n) => conciertoPendiente(m, n))).toEqual([null, null, 2, 2, 4]);
    expect(conciertoPendiente({ ...m, concierto: 3 }, 3)).toBeNull();
    expect(conciertoPendiente({ ...m, concierto: 3 }, 4)).toBe(4);
    const e = (sabidos: number) => ({ sabidos, temas: estadoMeta(m, {}, tunes, HOY).temas });
    expect(faltanParaConcierto(m, e(0))).toBe(2);
    expect(faltanParaConcierto(m, e(2))).toBeNull();
    expect(faltanParaConcierto({ ...m, concierto: 3 }, e(3))).toBe(1);
    expect(faltanParaConcierto({ ...m, concierto: 8 }, e(8))).toBeNull();
  });
});
