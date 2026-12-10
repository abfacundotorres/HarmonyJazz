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

import { Suavizador } from './afinador';
describe('Suavizador', () => {
  it('un vibrato de ±25 cents a 5 Hz (60 cuadros/s) llega a menos de un cuarto de su amplitud', () => {
    const s = new Suavizador();
    let max = 0;
    for (let i = 0; i < 240; i++) {
      const v = s.push(60 + 0.25 * Math.sin((2 * Math.PI * 5 * i) / 60))!;
      if (i > 120) max = Math.max(max, Math.abs(v - 60));
    }
    expect(max).toBeLessThan(0.25 * 0.3);
  });
  it('una nota estable se queda donde está', () => {
    const s = new Suavizador();
    let v = 0;
    for (let i = 0; i < 50; i++) v = s.push(61.1)!;
    expect(v).toBeCloseTo(61.1, 5);
  });
  it('si cambia de nota (salto grande) o hay silencio, arranca en el valor nuevo sin arrastrar', () => {
    const s = new Suavizador();
    for (let i = 0; i < 30; i++) s.push(60);
    expect(s.push(62)).toBe(62);
    expect(s.push(null)).toBeNull();
    expect(s.push(65.3)).toBe(65.3);
  });
  it('un cambio chico (afinar sobre la marcha) se acerca de a poco y llega', () => {
    const s = new Suavizador();
    s.push(60);
    const primero = s.push(60.4)!;
    expect(primero).toBeGreaterThan(60);
    expect(primero).toBeLessThan(60.4);
    let v = primero;
    for (let i = 0; i < 60; i++) v = s.push(60.4)!;
    expect(v).toBeCloseTo(60.4, 2);
  });
});

import { notaMostrada } from './afinador';
describe('histéresis y suavizado por tiempo', () => {
  it('cerca del límite entre dos notas se queda en la anterior hasta pasarse bastante', () => {
    expect(notaMostrada(60.55, 60)).toBe(60);
    expect(notaMostrada(60.55, null)).toBe(61);
    expect(notaMostrada(60.7, 60)).toBe(61);
    expect(lectura(60.55, 0, 60).cents).toBe(55);
  });
  it('con la hora real, menos cuadros por segundo también llegan al valor', () => {
    const s = new Suavizador();
    s.push(60, 0);
    let v = 60;
    for (let t = 33; t < 1500; t += 33) v = s.push(60.4, t)!;
    expect(v).toBeCloseTo(60.4, 2);
    // un cuadro a los 33 ms mueve más que uno a los 16 ms
    const a = new Suavizador(); a.push(60, 0);
    const b = new Suavizador(); b.push(60, 0);
    expect(a.push(60.4, 33)! - 60).toBeGreaterThan(b.push(60.4, 16)! - 60);
  });
});
