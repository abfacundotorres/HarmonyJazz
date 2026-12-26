import { describe, expect, it } from 'vitest';
import { diaConTema, dejarEn, empezar, estadoMeta, type Meta, metaNueva } from './meta';
import { logrado, type Repertorio } from './repertorio';
import { dondeSeCae, plazoReal, registrar, revisar, ritmoReal, tocaRevisar } from './semana';

const H = 20000;
const tunes = ['My Ideal', 'Misty', 'Oleo', 'Solar'].map((name, i) => ({ id: `u:tema${i}`, name }));
const nueva = (): Meta => metaNueva(H, tunes.map((t) => t.name));
const conDias = (m: Meta, dias: number[]) => dias.reduce((x, d) => registrar({ ...x, sesion: d }, {}, tunes), m);
/** Un tema aprendido entre dos días. */
const aprender = (m: Meta, rep: Repertorio, k: number, desde: number, hasta: number): [Meta, Repertorio] => {
  let r = logrado(rep, tunes[k].id, 3, desde);
  let x = registrar({ ...empezar(m, tunes[k].name, desde), sesion: desde }, r, tunes);
  for (const p of [0, 1, 2, 4, 5]) r = logrado(r, tunes[k].id, p, hasta);
  x = registrar({ ...x, sesion: hasta }, r, tunes);
  return [x, r];
};

describe('registro', () => {
  it('anota los días de sesión y cuándo se logró cada paso, y queda quieto si no cambió nada', () => {
    const r = logrado({}, 'u:tema0', 3, H);
    const m = registrar({ ...empezar(nueva(), 'My Ideal', H), sesion: H }, r, tunes);
    expect(m.dias).toEqual([H]);
    expect(m.logros!['u:tema0']).toEqual({ 3: H });
    expect(registrar(m, r, tunes)).toBe(m);
    // destildado, se olvida
    expect(registrar(m, { 'u:tema0': { ...r['u:tema0'], hechos: [] } }, tunes).logros!['u:tema0']).toEqual({});
  });
  it('de lo logrado antes de llevar registro no inventa la fecha ni el ritmo', () => {
    let r: Repertorio = {};
    for (const p of [3, 4, 5]) r = logrado(r, 'u:tema0', p, H);
    const { logros: _l, ...vieja } = empezar(nueva(), 'My Ideal', H);
    const m = registrar(vieja, r, tunes);
    expect(m.logros!['u:tema0']).toEqual({ 3: 0, 4: 0, 5: 0 });
    expect(m.tardo).toBeUndefined();
    // un tema ya sabido que se suma a la meta tampoco
    expect(registrar(nueva(), r, tunes).logros!['u:tema0']).toEqual({ 3: 0, 4: 0, 5: 0 });
  });
});

describe('la semana', () => {
  it('toca cada siete días, desde que empezó o desde la última', () => {
    expect([6, 7].map((d) => tocaRevisar(nueva(), H + d))).toEqual([false, true]);
    expect([13, 14].map((d) => tocaRevisar({ ...nueva(), revision: H + 7 }, H + d))).toEqual([false, true]);
  });
  it('sin sesiones propone retomar corto; con pocas, sumar un día; y cuenta los pasos logrados', () => {
    expect(revisar(nueva(), {}, tunes, H + 7).consejo).toContain('Elegí dos días');
    const r = logrado({}, 'u:tema0', 3, H + 2);
    const m = registrar({ ...empezar(nueva(), 'My Ideal', H + 2), sesion: H + 2 }, r, tunes);
    const x = revisar(m, r, tunes, H + 7);
    expect(x).toMatchObject({ dias: 1, avances: [{ titulo: 'My Ideal', pasos: ['la melodía'] }], trabado: null });
    expect(x.consejo).toContain('un día por semana es poco');
    expect(revisar(m, r, tunes, H + 9).avances).toEqual([]);
  });
  it('está trabado por días de práctica, no de calendario, y el consejo sale de lo que se sabe', () => {
    const poco = conDias(empezar(nueva(), 'My Ideal', H), [H, H + 30]);
    expect(revisar(poco, {}, tunes, H + 30).trabado).toBeNull();
    const m = conDias(empezar(nueva(), 'My Ideal', H), [1, 2, 3, 4, 5].map((d) => H + d));
    const rev = (x: Meta, extra = {}) => revisar(x, {}, tunes, H + 6, extra);
    expect(rev(m).trabado).toEqual({ titulo: 'My Ideal', paso: 'la melodía', dias: 5 });
    expect(rev(m).consejo).toContain('Una sola frase');
    expect(rev(dejarEn(m, 'u:tema0', { p: 3, bpm: 100 }, H)).consejo).toContain('de 100 a 80 bpm');
    expect(rev(m, { flojos: { 'u:tema0': [4, 5, 9] } }).consejo).toContain('los compases 5 a 6');
    expect(rev(m, { caidas: { 'u:tema0': [16, 17, 17] }, flojos: { 'u:tema0': [4] } }).consejo).toContain('entre los compases 17 y 20');
    expect(rev(dejarEn(m, 'u:tema0', { nota: 'el puente' }, H), { caidas: { 'u:tema0': [1, 1, 1] } }).consejo).toContain('«el puente»');
    expect(dondeSeCae([1, 2])).toBeNull();
  });
});

describe('ritmo real', () => {
  it('sale de los temas terminados, desde el segundo, y dice cuántos entran', () => {
    let [m, r] = aprender(nueva(), {}, 0, H, H + 27);
    expect(m.tardo).toEqual({ 'u:tema0': 28 });
    expect(ritmoReal(m)).toBeNull();
    [m, r] = aprender(m, r, 1, H + 28, H + 59);
    expect(ritmoReal(m)).toBe(30);
    const e = estadoMeta(m, r, tunes, H + 60); // 12 semanas: quedan 24 días
    expect(plazoReal(m, e, H + 60)).toEqual({ ritmo: 30, faltan: 2, entran: 0, semanas: 18 });
    // lo ya hecho con el actual cuenta, pero nunca como un tema entero
    expect(plazoReal(empezar(m, 'Oleo', H + 50), e, H + 60)!.entran).toBe(1);
    expect(diaConTema(m, 'Misty', H + 59)).toBe(32);
  });
});
