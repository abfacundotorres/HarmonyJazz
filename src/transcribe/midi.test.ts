import { describe, expect, it } from 'vitest';
import { aMidi } from './midi';
import type { DetectedNote } from './pitch';

const nota = (midi: number, start: number, dur: number, strength = 0.8): DetectedNote => ({ midi, start, end: start + dur, cents: 0, strength });

/** Lector mínimo de lo que escribe `aMidi`: devuelve las notas (en ticks) y los metadatos. */
function leer(b: Uint8Array) {
  const dv = new DataView(b.buffer);
  const txt = (o: number, n: number) => String.fromCharCode(...b.slice(o, o + n));
  expect(txt(0, 4)).toBe('MThd');
  const out = { formato: dv.getUint16(8), pistas: dv.getUint16(10), ppq: dv.getUint16(12), us: 0, compas: 0, nombre: '', programa: -1, notas: [] as { m: number; on: number; off: number; vel: number }[] };
  expect(txt(14, 4)).toBe('MTrk');
  const largo = dv.getUint32(18);
  expect(22 + largo).toBe(b.length);
  let p = 22;
  let t = 0;
  const abiertas = new Map<number, { on: number; vel: number }>();
  while (p < b.length) {
    let d = 0;
    let c: number;
    do {
      c = b[p++];
      d = (d << 7) | (c & 0x7f);
    } while (c & 0x80);
    t += d;
    const s = b[p++];
    if (s === 0xff) {
      const tipo = b[p++];
      const n = b[p++];
      if (tipo === 0x51) out.us = (b[p] << 16) | (b[p + 1] << 8) | b[p + 2];
      if (tipo === 0x58) out.compas = b[p];
      if (tipo === 0x03) out.nombre = txt(p, n);
      p += n;
    } else if (s === 0xc0) out.programa = b[p++];
    else if (s === 0x90) {
      abiertas.set(b[p], { on: t, vel: b[p + 1] });
      p += 2;
    } else if (s === 0x80) {
      const a = abiertas.get(b[p])!;
      out.notas.push({ m: b[p], on: a.on, off: t, vel: a.vel });
      abiertas.delete(b[p]);
      p += 2;
    } else throw new Error('evento ' + s.toString(16));
  }
  expect(abiertas.size).toBe(0);
  return out;
}

describe('exportar MIDI', () => {
  it('escribe un archivo válido con el tempo, el compás y las notas donde sonaron', () => {
    // 120 bpm: una negra = 0,5 s = 480 ticks
    const r = leer(aMidi([nota(60, 1, 0.5), nota(62, 1.5, 0.25), nota(64, 2, 1)], { bpm: 120, t0: 1, nombre: 'Prueba' }));
    expect(r).toMatchObject({ formato: 0, pistas: 1, ppq: 480, us: 500000, compas: 4, nombre: 'Prueba', programa: 56 });
    expect(r.notas).toEqual([
      { m: 60, on: 0, off: 480, vel: expect.any(Number) },
      { m: 62, on: 480, off: 720, vel: expect.any(Number) },
      { m: 64, on: 960, off: 1920, vel: expect.any(Number) },
    ]);
  });

  it('transpone para la trompeta en Si♭ y deja fuera lo que no entra en MIDI', () => {
    const r = leer(aMidi([nota(60, 0, 0.5), nota(126, 1, 0.5), nota(-3, 2, 0.5)], { bpm: 120, t0: 0, transponer: 2 }));
    expect(r.notas.map((n) => n.m)).toEqual([62]);
  });

  it('la fuerza detectada se vuelve velocidad, con un piso audible', () => {
    const r = leer(aMidi([nota(60, 0, 0.5, 1), nota(62, 1, 0.5, 0)], { bpm: 120, t0: 0 }));
    expect(r.notas[0].vel).toBe(127);
    expect(r.notas[1].vel).toBe(40);
  });

  it('el tempo cambia los ticks y el compás sale en el encabezado', () => {
    const r = leer(aMidi([nota(60, 0, 1)], { bpm: 60, t0: 0, compas: 3 }));
    expect(r.us).toBe(1_000_000);
    expect(r.compas).toBe(3);
    expect(r.notas[0].off).toBe(480);
  });

  it('una nota que termina donde empieza otra igual no se pisa (se apaga antes de encender)', () => {
    const r = leer(aMidi([nota(60, 0, 0.5), nota(60, 0.5, 0.5)], { bpm: 120, t0: 0 }));
    expect(r.notas).toHaveLength(2);
    expect(r.notas[0].off).toBe(480);
    expect(r.notas[1].on).toBe(480);
  });

  it('notas larguísimas usan varios bytes de duración sin romper el archivo', () => {
    const r = leer(aMidi([nota(60, 0, 600)], { bpm: 120, t0: 0 }));
    expect(r.notas[0].off).toBe(576000);
  });
});
