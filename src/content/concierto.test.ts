import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { cerrarConcierto, duracionTema, listaDe, MAX_TEMAS_CONCIERTO, mover, queToca } from './concierto';
import { metaNueva } from './meta';

const tunes = [{ id: 'a', name: 'My Ideal' }, { id: 'b', name: 'Misty' }, { id: 'c', name: 'Otro' }];

describe('modo concierto', () => {
  it('arma la lista sin repetir, con tope y conservando lo elegido', () => {
    expect(listaDe(['a', 'b', 'a'], [{ id: 'b', vueltas: 5, bpm: 90 }])).toEqual([{ id: 'a', vueltas: 3 }, { id: 'b', vueltas: 5, bpm: 90 }]);
    expect(listaDe(Array.from({ length: 30 }, (_, i) => String(i)))).toHaveLength(MAX_TEMAS_CONCIERTO);
  });
  it('mueve un tema y no se sale de los bordes', () => {
    const l = listaDe(['a', 'b', 'c']);
    const ids = (x: typeof l) => x.map((t) => t.id).join('');
    expect(ids(mover(l, 1, -1))).toBe('bac');
    expect(ids(mover(l, 0, -1))).toBe('abc');
    expect(ids(mover(l, 2, 1))).toBe('abc');
  });
  it('la duración incluye el compás de cuenta y respeta el compás', () => {
    expect(duracionTema(parseChart('C | F | G | C'), 120, 2)).toBe(18);
    expect(duracionTema({ ...parseChart('C | F'), meter: '3/4' }, 60, 1)).toBe(9);
  });
  it('melodía al principio y al final, solo en el medio', () => {
    expect([-1, 0, 1, 2].map((v) => queToca(v, 3))).toEqual(['Cuenta previa', 'Melodía', 'Solo', 'Melodía']);
    expect(queToca(0, 1)).toBe('Melodía');
  });
  it('lo que se cayó vuelve mañana en frío; lo que no está en la meta se informa aparte', () => {
    const m = { ...metaNueva(100, ['My Ideal', 'Misty']), frio: { b: { d: 90, i: 30 } } };
    const r = cerrarConcierto(m, ['a', 'b', 'c'], ['b', 'c'], ['a', 'b', 'c'], tunes, 110);
    expect(r.meta.frio.b).toEqual({ d: 110, i: 1 });
    expect(r.meta.frio.a).toBeUndefined();
    expect(r.vuelven).toEqual(['b']);
    expect(r.fuera).toEqual(['c']);
    expect(r.meta).toMatchObject({ sesion: 110, concierto: 2 });
  });
  it('un tema solo no cuenta como miniconcierto ni baja la marca anterior', () => {
    const m = metaNueva(100, ['My Ideal', 'Misty']);
    expect(cerrarConcierto(m, ['a'], [], ['a', 'b'], tunes, 110).meta.concierto).toBeUndefined();
    expect(cerrarConcierto({ ...m, concierto: 4 }, ['a', 'b'], [], ['a', 'b'], tunes, 110).meta.concierto).toBe(4);
  });
});
