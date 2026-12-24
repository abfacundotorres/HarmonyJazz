import { describe, expect, it } from 'vitest';
import { sanitizeKey } from '../state/sanitize';
import type { Item } from './meta';
import { PASOS } from './repertorio';
import { direccion, enfoque, irA, nuevaSesion, rearmar, terminada, vigente } from './sesion';

const it_ = (tipo: Item['tipo'], x: Partial<Item> = {}): Item => ({ tipo, titulo: tipo, que: 'q', ...x });
const s = nuevaSesion([it_('calentar', { href: '#/tecnica' }), it_('escuchar'), it_('cargar', { href: '#/repertorio?buscar=x' })], 20, 100, 1e12);
const HORA = 3600_000;

describe('la sesión guiada', () => {
  it('cada paso lleva su número en la dirección', () => {
    expect([0, 1, 2].map((i) => direccion(s, i))).toEqual(['#/tecnica?paso=0', '#/hoy?paso=1', '#/repertorio?buscar=x&paso=2']);
  });
  it('sigue el mismo día, o de noche si no se cortó', () => {
    expect(vigente(s, 100, 1e12 + 9 * HORA)).toBe(s);
    expect(vigente(s, 101, 1e12 + HORA)).toBe(s);
    expect(vigente(s, 101, 1e12 + 9 * HORA)).toBeNull();
    expect(vigente(undefined, 100, 1e12)).toBeNull();
  });
  it('termina después del último y al moverse sale de la pausa', () => {
    expect(terminada(irA(s, 9, 1))).toBe(true);
    expect(irA({ ...s, pausa: true }, 1, 5)).toMatchObject({ i: 1, t: 5, pausa: false });
  });
  it('cargado el tema, arma lo que falta sin repetir', () => {
    const r = rearmar({ ...s, i: 2 }, [it_('calentar'), it_('cargar'), it_('paso', { tema: 'u:abcd', paso: 3 })]);
    expect(r.items.map((x) => x.tipo)).toEqual(['calentar', 'escuchar', 'cargar', 'paso']);
  });
  it('todos los pasos de un tema dejan algo a la vista', () => {
    PASOS.forEach((_, paso) => expect(enfoque(it_('paso', { paso })).size).toBeGreaterThan(0));
  });
  it('lo guardado se valida: un ítem dañado descarta la sesión y no pasa un enlace de afuera', () => {
    expect(sanitizeKey('sesionhoy', { sesion: s })).toEqual({ sesion: s });
    expect(sanitizeKey('sesionhoy', { sesion: { ...s, items: [{ tipo: 'otro' }] } })).toEqual({});
    const r = sanitizeKey('sesionhoy', { sesion: { ...s, items: [it_('oido', { href: 'https://x.test' })] } }) as { sesion: { items: Item[] } };
    expect(r.sesion.items[0].href).toBeUndefined();
    expect(sanitizeKey('caidas', { a: [1, 'x', -1, 2], b: 3 })).toEqual({ a: [1, 2] });
  });
});
