import { describe, expect, it } from 'vitest';
import type { MelNote } from '../exercises/generators';
import { barLen, parseChart } from '../theory/chart';
import { analyzePc } from '../theory/chords';
import { midi, mod, parsePitch } from '../theory/notes';
import { chordAt } from '../theory/chart';
import { empiezaLaApp, ESTILOS, evaluarCuatros, generarCuatros, generarVueltas, LARGOS, turnoDeLaApp, turnos, VUELTAS } from './cuatros';

const chart = parseChart('Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7');
const n = (start: number, dur: number, p: string): MelNote => ({ start, dur, pitch: parsePitch(p) });

describe('turnos', () => {
  it('alternan de a cuatro compases empezando por la app', () => {
    expect(turnos(chart)).toEqual([[0, 3, true], [4, 7, false], [8, 11, true], [12, 15, false]]);
    expect(turnoDeLaApp(3)).toBe(true);
    expect(turnoDeLaApp(4)).toBe(false);
  });
  it('un tema de 12 compases tiene tres turnos', () => {
    expect(turnos(parseChart('C7 | F7 | C7 | C7 | F7 | F7 | C7 | C7 | G7 | F7 | C7 | G7')).length).toBe(3);
  });
});

describe('generarCuatros', () => {
  const m = generarCuatros(chart, 3);
  it('sólo toca en los compases de la app y deja el resto en silencio', () => {
    expect(m.length).toBeGreaterThan(10);
    for (const x of m) expect(turnoDeLaApp(Math.floor(x.start / 8))).toBe(true);
  });
  it('es determinista y cambia con la semilla', () => {
    expect(generarCuatros(chart, 3)).toEqual(m);
    expect(JSON.stringify(generarCuatros(chart, 4))).not.toBe(JSON.stringify(m));
  });
  it('todas las notas están en un registro cómodo y dentro de la escala o el acorde', () => {
    for (const x of m) {
      const mm = midi(x.pitch!);
      expect(mm).toBeGreaterThanOrEqual(53);
      expect(mm).toBeLessThanOrEqual(81);
      const cc = chordAt(chart, x.start)!;
      expect(analyzePc(cc.chord, mod(mm, 12)).role).not.toBe('chromatic');
    }
  });
  it('cada frase arranca en un guide tone y el compás nunca se pasa de largo', () => {
    for (let b = 0; b < chart.bars; b++) {
      if (!turnoDeLaApp(b)) continue;
      const del = m.filter((x) => Math.floor(x.start / 8) === b);
      expect(del.length).toBeGreaterThanOrEqual(3);
      const cc = chordAt(chart, b * 8)!;
      expect(analyzePc(cc.chord, mod(midi(del[0].pitch!), 12)).guide).toBe(true);
      expect(del.every((x) => x.start + x.dur <= (b + 1) * 8)).toBe(true);
    }
  });
  it('la última frase de cada turno cierra en una nota del acorde', () => {
    for (const b of [3, 11]) {
      const del = m.filter((x) => Math.floor(x.start / 8) === b);
      const cc = chordAt(chart, b * 8)!;
      expect(analyzePc(cc.chord, mod(midi(del[del.length - 1].pitch!), 12)).role).toBe('chord');
    }
  });
});

describe('evaluarCuatros', () => {
  // respuesta: frases de 4 notas por compás en los turnos tuyos, arrancando en el guide tone y cerrando en el acorde
  const respuesta = (): MelNote[] => {
    const notas: MelNote[] = [];
    const por: Record<number, string[]> = { 4: ['F4', 'G4', 'A4', 'D5'], 5: ['B4', 'C5', 'D5', 'G4'], 6: ['E4', 'F4', 'G4', 'E4'], 7: ['E4', 'G4', 'B4', 'G4'], 12: ['F4', 'G4', 'A4', 'D5'], 13: ['B4', 'C5', 'D5', 'G4'], 14: ['E4', 'F4', 'G4', 'E4'], 15: ['E4', 'G4', 'B4', 'G4'] };
    for (const [b, ps] of Object.entries(por)) ps.forEach((p, i) => notas.push(n(Number(b) * 8 + 1 + i, 1, p)));
    return notas;
  };
  it('contestar sólo en tus turnos y apoyar en los acordes logra el reto', () => {
    const r = evaluarCuatros(chart, respuesta());
    expect(r.respondidos).toBe(2);
    expect(r.pisadas).toBe(0);
    expect(r.logrado).toBe(true);
  });
  it('tocar encima de los compases de la app no lo logra y lo dice', () => {
    const encima = [...respuesta(), ...Array.from({ length: 12 }, (_, i) => n(i + 1, 1, 'D4'))];
    const r = evaluarCuatros(chart, encima);
    expect(r.pisadas).toBe(12);
    expect(r.logrado).toBe(false);
    expect(r.detalle).toMatch(/encima de la app/);
  });
  it('no contestar un turno baja el logro', () => {
    const r = evaluarCuatros(chart, respuesta().filter((x) => x.start < 96));
    expect(r.respondidos).toBe(1);
    expect(r.logrado).toBe(false);
  });
  it('sin notas no hay logro ni errores', () => {
    const r = evaluarCuatros(chart, []);
    expect(r.logrado).toBe(false);
    expect(r.respondidos).toBe(0);
  });
});

describe('turnos de ocho compases', () => {
  it('alternan de a ocho', () => {
    expect(turnos(chart, 8)).toEqual([[0, 7, true], [8, 15, false]]);
    expect(turnoDeLaApp(7, 8)).toBe(true);
    expect(turnoDeLaApp(8, 8)).toBe(false);
  });
  it('la app sólo toca en sus ocho compases y cierra la frase en el último', () => {
    const m = generarCuatros(chart, 2, 8);
    for (const x of m) expect(Math.floor(x.start / 8)).toBeLessThan(8);
    expect(m.some((x) => Math.floor(x.start / 8) === 7)).toBe(true);
    expect(m.some((x) => Math.floor(x.start / 8) >= 8)).toBe(false);
  });
  it('evalúa contra turnos de ocho', () => {
    const tuyas: MelNote[] = [];
    for (let b = 8; b < 16; b++) ['F4', 'G4', 'A4', 'D5'].forEach((p, i) => tuyas.push(n(b * 8 + 1 + i, 1, p)));
    const r = evaluarCuatros(chart, tuyas, 8);
    expect(r.turnosTuyos).toBe(1);
    expect(r.respondidos).toBe(1);
    expect(r.pisadas).toBe(0);
  });
});

describe('variedad de los cuatros', () => {
  // dos acordes por compás, tensiones, semidisminuidos y disminuidos, y un tema en 3/4
  const formas = {
    dos: parseChart('Dm7 G7 | Em7b5 A7alt | Dm7 Db7#11 | C6 | Fm7 Bb7 | Ebmaj7 Edim7 | Dm7b5 G7b9 | Cm6'),
    blues: parseChart('F7 | Bb7 | F7 | Cm7 F7 | Bb7 | Bdim7 | F7 | Am7b5 D7b9 | Gm7 | C7 | F7 D7 | Gm7 C7'),
    vals: parseChart('@3/4 Dm7 | G7 | Cmaj7 | Am7 | Dm7 G7 | Em7 A7 | Dm7 | G7'),
    chart,
  };
  const casos = Object.entries(formas).flatMap(([nombre, c]) => ESTILOS.map((e) => ({ nombre, c, estilo: e.id })));

  it.each(casos)('$estilo en $nombre: dentro de sus turnos, en orden, en registro y arrancando y cerrando bien', ({ c, estilo }) => {
    const bl = barLen(c);
    for (const largo of LARGOS.filter((l) => c.bars >= l * 2)) for (const empiezaApp of [true, false]) for (let s = 0; s < 25; s++) {
      const m = generarCuatros(c, s, largo, { estilo, empiezaApp });
      m.forEach((x, i) => {
        const compas = Math.floor(x.start / bl);
        expect(turnoDeLaApp(compas, largo, empiezaApp)).toBe(true);
        expect(turnoDeLaApp(Math.floor((x.start + x.dur - 1) / bl), largo, empiezaApp)).toBe(true);
        if (i > 0) expect(x.start).toBeGreaterThanOrEqual(m[i - 1].start + m[i - 1].dur);
        expect(midi(x.pitch!)).toBeGreaterThanOrEqual(53);
        expect(midi(x.pitch!)).toBeLessThanOrEqual(81);
      });
      for (const [d, h] of turnos(c, largo, empiezaApp).filter((t) => t[2])) {
        const del = m.filter((x) => x.start >= d * bl && x.start < (h + 1) * bl);
        expect(del.length).toBeGreaterThanOrEqual(2);
        const rol = (x: MelNote) => analyzePc(chordAt(c, x.start)!.chord, mod(midi(x.pitch!), 12));
        expect(rol(del[0]).guide).toBe(true);
        const fin = del[del.length - 1];
        expect(rol(fin).role === 'chord' || rol(fin).guide).toBe(true);
      }
    }
  });
  it('sólo el bebop usa notas fuera de la escala, y cada una resuelve por semitono o rodea un guide tone', () => {
    for (const { c, estilo } of casos) for (let s = 0; s < 25; s++) {
      const m = generarCuatros(c, s, 4, { estilo });
      m.forEach((x, i) => {
        if (analyzePc(chordAt(c, x.start)!.chord, mod(midi(x.pitch!), 12)).role !== 'chromatic') return;
        expect(['bebop', 'mezcla']).toContain(estilo);
        const llegadas = [m[i + 1], m[i + 2]].filter((y) => y && Math.abs(midi(y.pitch!) - midi(x.pitch!)) === 1 && analyzePc(chordAt(c, y.start)!.chord, mod(midi(y.pitch!), 12)).guide);
        expect(llegadas.length).toBeGreaterThan(0);
      });
    }
  });
  it('el riff repite el mismo ritmo en los compases del turno', () => {
    for (let s = 0; s < 10; s++) {
      const m = generarCuatros(chart, s, 4, { estilo: 'riff' });
      const ritmo = (b: number) => m.filter((x) => Math.floor(x.start / 8) === b).map((x) => x.start % 8).join();
      expect(ritmo(1)).toBe(ritmo(0));
      expect(ritmo(2)).toBe(ritmo(0));
    }
  });
  it('las frases no arrancan siempre en la misma nota ni pegan saltos imposibles', () => {
    for (const e of ESTILOS) {
      const ms = Array.from({ length: 40 }, (_, s) => generarCuatros(formas.dos, s, 4, { estilo: e.id }));
      expect(new Set(ms.map((m) => midi(m[0].pitch!))).size).toBeGreaterThan(1);
      for (const m of ms) for (let i = 1; i < m.length; i++) if (m[i].start - m[i - 1].start < 8) expect(Math.abs(midi(m[i].pitch!) - midi(m[i - 1].pitch!))).toBeLessThanOrEqual(14);
    }
  });
  it('cada vuelta trae frases nuevas', () => {
    const v = generarVueltas(chart, 0, 4);
    expect(v).toHaveLength(VUELTAS);
    expect(new Set(v.map((x) => JSON.stringify(x))).size).toBe(VUELTAS);
    expect(new Set([...v, ...generarVueltas(chart, 1, 4)].map((x) => JSON.stringify(x))).size).toBe(VUELTAS * 2);
  });
  it('en un blues de 12 nadie toca dos turnos seguidos al pasar de vuelta; con turnos pares siempre empieza el mismo', () => {
    const orden = [0, 1, 2, 3].flatMap((v) => turnos(formas.blues, 4, empiezaLaApp(12, 4, true, v)).map((t) => t[2]));
    orden.forEach((app, i) => expect(app).toBe(i % 2 === 0));
    expect([0, 1, 2].map((v) => empiezaLaApp(16, 4, false, v))).toEqual([false, false, false]);
  });
  it('evaluar cuando empezás vos cuenta los primeros compases como tuyos', () => {
    const notas = [0, 1, 2, 3, 8, 9, 10, 11].flatMap((b) => ['F4', 'G4', 'A4', 'D5'].map((p, i) => n(b * 8 + 1 + i, 1, p)));
    expect(evaluarCuatros(chart, notas, 4, false)).toMatchObject({ respondidos: 2, pisadas: 0 });
    expect(evaluarCuatros(chart, notas, 4, true).pisadas).toBe(notas.length);
  });
});
