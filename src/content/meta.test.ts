import { describe, expect, it } from 'vitest';
import { agregarTemaMeta, anotarFrio, armarSesion, type Contexto, estadoMeta, idDeTitulo, largoSugerido, metaNueva, paraFrio, primeroMeta, quitarTemaMeta, TEMAS_INICIALES } from './meta';
import { RETOS } from './retosSolo';

const HOY = 20000;
const tunes = TEMAS_INICIALES.map((name, i) => ({ id: `u:tema${i}`, name }));
const av = (hechos: number[], ultimo = HOY - 1) => ({ hechos, ultimo, inicio: HOY - 10 });
const ctx = (x: Partial<Contexto> = {}): Contexto => ({ rep: {}, tunes, flojos: {}, hoy: HOY, largo: 20, retos: RETOS, ...x });
const tipos = (x: Partial<Contexto> = {}, m = metaNueva(HOY - 10)) => armarSesion(m, ctx(x)).map((i) => i.tipo);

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
    expect(e.diasQuedan).toBe(84);
    expect(e.porTema).toBe(12);
    expect(e.alcanzan).toBe(7);
  });
  it('si no dan los días, dice cuántos temas entran', () => {
    const e = estadoMeta(metaNueva(HOY - 60), {}, tunes, HOY);
    expect(e).toMatchObject({ diasQuedan: 24, porTema: 3, alcanzan: 4 });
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
    const s = armarSesion(metaNueva(HOY), ctx({ tunes: [], largo: 10 }));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ tipo: 'cargar', href: '#/repertorio?buscar=My%20Ideal' });
  });
  it('crece con el tiempo que hay', () => {
    const rep = { 'u:tema0': av([0]) };
    expect(tipos({ rep, largo: 10 })).toEqual(['frio', 'paso']);
    expect(tipos({ rep, largo: 20 })).toEqual(['calentar', 'frio', 'paso']);
    expect(tipos({ rep, largo: 40, flojos: { 'u:tema0': [3] } })).toEqual(['calentar', 'frio', 'flojos', 'paso', 'solo']);
  });
  it('una prueba en frío ya hecha hoy no se reemplaza por otra', () => {
    const rep = { 'u:tema0': av([0]), 'u:tema1': av([0]) };
    const m = metaNueva(HOY - 10);
    expect(tipos({ rep, largo: 10 }, m)).toContain('frio');
    expect(tipos({ rep, largo: 10 }, anotarFrio(m, 'u:tema0', true, HOY))).toEqual(['paso']);
  });
  it('el paso que sigue abre el Play-along con la grilla que corresponde', () => {
    const paso = (hechos: number[]) => armarSesion(metaNueva(HOY), ctx({ rep: { 'u:tema0': av(hechos, HOY) }, largo: 10 }))[0];
    expect(paso([]).href).toContain('memo=pistas');
    expect(paso([0]).href).toContain('memo=gradual');
    expect(paso([0, 1, 2, 3, 4])).toMatchObject({ paso: 5, tema: 'u:tema0' });
    expect(paso([0, 1, 2, 3, 4]).href).toContain('memo=oculto');
  });
  it('el solo propone el primer reto que falta en ese tema', () => {
    const rep = { 'u:tema0': { ...av([0]), retos: { respiro: { dia: 1 } } } };
    expect(armarSesion(metaNueva(HOY), ctx({ rep, largo: 40 })).find((i) => i.tipo === 'solo')?.href).toContain('reto=guide');
  });
  it('en una sesión larga con dos temas sabidos se graba y se tocan seguidos', () => {
    const rep = { 'u:tema0': av([0, 1, 2, 3, 4, 5]), 'u:tema1': av([0, 1, 2, 3, 4, 5, 6]) };
    expect(tipos({ rep, largo: 60 })).toEqual(['calentar', 'frio', 'frio', 'paso', 'solo', 'grabar', 'set']);
  });
  it('con todos aprendidos sigue habiendo qué tocar, aun con diez minutos', () => {
    const rep = Object.fromEntries(tunes.map((t) => [t.id, av([0, 1, 2, 3, 4, 5, 6], HOY)]));
    expect(tipos({ rep, largo: 10 })).toEqual(['set']);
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
