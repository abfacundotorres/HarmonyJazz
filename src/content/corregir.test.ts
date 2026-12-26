import { describe, expect, it } from 'vitest';
import { corregir } from './corregir';
import { Ataques } from '../pitch/ataques';
import { volumen } from '../pitch/mic';

const E = [[60, 0], [62, 1], [64, 2], [67, 4]].map(([midi, start]) => ({ midi, start }));
const toca = (l: [number, number][], ms = 250, desde = 5000) => l.map(([midi, s]) => ({ midi, t: desde + s * ms }));

describe('corregir', () => {
  it('todo bien, a cualquier velocidad y sin importar cuándo se empezó', () => {
    for (const ms of [120, 250, 600]) expect(corregir(E, toca([[60, 0], [62, 1], [64, 2], [67, 4]], ms, ms * 7))).toMatchObject({ alturas: 100, ritmo: 100, total: 100, deMas: 0 });
  });
  it('las corcheas con swing están a tiempo', () => {
    const f = Array.from({ length: 8 }, (_, i) => ({ midi: 60 + i, start: i }));
    expect(corregir(f, f.map((n) => ({ midi: n.midi, t: (Math.floor(n.start / 2) * 2 + (n.start % 2 ? 1.33 : 0)) * 200 }))).ritmo).toBe(100);
  });
  it('una nota de menos o de más no arrastra a las que siguen', () => {
    const falta = corregir(E, toca([[60, 0], [64, 2], [67, 4]]));
    expect(falta.notas.map((n) => n.estado)).toEqual(['bien', 'falta', 'bien', 'bien']);
    const sobra = corregir(E, toca([[60, 0], [61, 0.5], [62, 1], [64, 2], [67, 4]]));
    expect(sobra.notas.every((n) => n.estado === 'bien')).toBe(true);
    expect(sobra.deMas).toBe(1);
  });
  it('distingue la nota errada de la octava, y dice cuál se tocó', () => {
    const r = corregir(E, toca([[72, 0], [62, 1], [63, 2], [67, 4]]));
    expect(r.notas.map((n) => n.estado)).toEqual(['octava', 'bien', 'mal', 'bien']);
    expect(r.notas[2].tocada).toBe(63);
  });
  it('marca la nota corrida y no las demás', () => {
    const r = corregir(E, toca([[60, 0], [62, 1.7], [64, 2], [67, 4]]));
    expect(r.notas.map((n) => n.aTiempo)).toEqual([true, false, true, true]);
    expect(corregir(E, [])).toMatchObject({ total: 0, ritmo: null });
    expect(corregir(E, toca([[60, 0], [62, 1.7], [64, 2], [67, 4]]), { sinAltura: true }).total).toBe(75);
  });
});

describe('ataques', () => {
  /** Cuadros cada 16 ms: [altura o null, volumen, ms que dura]. */
  const correr = (tramos: [number | null, number, number][]) => {
    const a = new Ataques();
    let t = 0;
    for (const [m, v, ms] of tramos) for (const fin = t + ms; t < fin; t += 16) a.push(m, v, t);
    return a;
  };
  it('ve la misma nota repetida con la lengua, y no corta una nota que se apaga sola', () => {
    const a = correr([[60, 0.2, 300], [60, 0.04, 40], [60, 0.2, 300], [null, 0.001, 300]]);
    expect(a.notas.map((n) => n.midi)).toEqual([60, 60]);
    expect(a.notas[1].t).toBeGreaterThan(320);
    expect(a.notas[1].t).toBeLessThan(370);
    const b = new Ataques();
    for (let t = 0; t < 1500; t += 16) b.push(60, 0.2 * Math.exp(-t / 600), t);
    expect(b.notas).toHaveLength(1);
  });
  it('fecha el comienzo, no la confirmación, y mide el desvío', () => {
    const a = correr([[null, 0.001, 160], [62.1, 0.2, 400], [65, 0.2, 200], [null, 0.001, 300]]);
    expect(a.notas.map((n) => n.midi)).toEqual([62, 65]);
    expect(a.notas[0].t).toBe(160);
    expect(a.notas[0].cents).toBeCloseTo(10, 0);
    expect(a.notas[1].fin).not.toBeNull();
  });
  it('un corte de audio no es silencio', () => {
    const b = new Float32Array(1024).fill(0.2);
    expect(volumen(b, 0)).toBeCloseTo(0.2);
    b.fill(0, 700);
    expect(volumen(b, 0.1)).toBeCloseTo(0.2);
    b.fill(0);
    expect(volumen(b, 0.17)).toBe(0.17);
    b.fill(0.0004);
    expect(volumen(b, 0.2)).toBeLessThan(0.001);
  });
  it('un roce de paso entre dos notas no cuenta', () => {
    expect(correr([[60, 0.2, 200], [61, 0.2, 30], [62, 0.2, 200]]).notas.map((n) => n.midi)).toEqual([60, 62]);
  });
});
