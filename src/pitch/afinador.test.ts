import { describe, expect, it } from 'vitest';
import { anguloAguja, estado, lectura } from './afinador';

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

describe('estado y aguja', () => {
  it('perfecta ≤ 5, buena ≤ 10, pasable ≤ 15, mala más allá; sin nota, idle', () => {
    expect([0, 5, -5].map(estado)).toEqual(['perfect', 'perfect', 'perfect']);
    expect([6, -10].map(estado)).toEqual(['good', 'good']);
    expect([11, -15].map(estado)).toEqual(['ok', 'ok']);
    expect([16, -49].map(estado)).toEqual(['bad', 'bad']);
    expect(estado(null)).toBe('idle');
  });
  it('la aguja va de −70° a +70° con 0 cents en el centro y se frena en los topes', () => {
    expect(anguloAguja(0)).toBe(0);
    expect(anguloAguja(-50)).toBe(-70);
    expect(anguloAguja(50)).toBe(70);
    expect(anguloAguja(80)).toBe(70);
    expect(anguloAguja(null)).toBe(0);
    expect(anguloAguja(25)).toBe(35);
  });
});
