import { describe, expect, it } from 'vitest';
import { lectura } from './afinador';

describe('lectura del afinador', () => {
  it('trompeta en Si♭: suena B (59) y se lee Do♯/Re♭ escrito', () => {
    expect(lectura(59, 2)).toEqual({ nombre: 'Db', cents: 0, vecina: null });
  });
  it('una C♯ escrita muy alta (+55 cents) se lee como Re −45, pero avisa que es Do♯ alta', () => {
    const l = lectura(59.55, 2);
    expect(l.nombre).toBe('D');
    expect(l.cents).toBe(-45);
    expect(l.vecina).toEqual({ nombre: 'Db', cents: 55 });
  });
  it('en concierto no suma nada', () => {
    expect(lectura(62.1, 0)).toEqual({ nombre: 'D', cents: 10, vecina: null });
  });
  it('desvío bajo: la vecina es la de abajo', () => {
    expect(lectura(60.65, 0).vecina).toEqual({ nombre: 'C', cents: 65 });
    expect(lectura(60.35, 0).vecina).toEqual({ nombre: 'Db', cents: -65 });
  });
});
