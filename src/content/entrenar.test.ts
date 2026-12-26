import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../audio/patterns';
import { toAbc } from '../exercises/abc';
import { parseChart } from '../theory/chart';
import { chordSymbol } from '../theory/chords';
import { BB_TRUMPET, midi, noteName } from '../theory/notes';
import { consejoNota, general, mapaAfinacion } from './afinacion';
import { ajustarNivel, fraseEco, type NivelEco } from './eco';
import { pruebaQueToca, sumarChequeo, sumarTanda, tocaChequeo } from './entrenar';
import { fichaJam } from './fichaJam';
import { generarLectura, type NivelLectura, NIVELES_LECTURA } from './lectura';
import { PROGRESSIONS } from './progressions';
import { medirPulso } from './pulso';
import { anotarForma, claveParte, paleta, parteQueToca, partesForma } from './reconstruir';
import { acierta, anotarReflejo, flojosReflejo, idsDe, notaPedida, preguntaReflejo, reflejosDeTema } from './reflejos';

describe('eco', () => {
  it('en todos los niveles la frase es tocable, ordenada y no se pisa', () => {
    const r = mulberry32(3);
    for (const nivel of [1, 2, 3, 4, 5] as NivelEco[]) for (let k = 0; k < 150; k++) {
      const f = fraseEco(nivel, r);
      const ms = f.notas.map((n) => midi(n.pitch));
      expect(ms.length).toBeGreaterThanOrEqual(3);
      expect(Math.min(...ms)).toBeGreaterThanOrEqual(52);
      expect(Math.max(...ms)).toBeLessThanOrEqual(80);
      f.notas.slice(1).forEach((n, i) => expect(n.start).toBeGreaterThanOrEqual(f.notas[i].start + f.notas[i].dur));
      if (nivel === 1) ms.slice(1).forEach((m, i) => expect(Math.abs(m - ms[i])).toBeLessThanOrEqual(2));
    }
  });
  it('sube con tres bien y baja con dos mal', () => {
    expect(ajustarNivel(2, [90, 100, 85], 5)).toBe(3);
    expect(ajustarNivel(5, [90, 100, 85], 5)).toBe(5);
    expect(ajustarNivel(2, [90, 40, 30], 5)).toBe(1);
    expect(ajustarNivel(2, [90, 90], 5)).toBe(2);
  });
});

describe('reflejos', () => {
  it('pide la nota correcta y la acepta en cualquier octava', () => {
    const r = mulberry32(1);
    for (const c of ['guia', 'acorde', 'color'] as const) for (let k = 0; k < 60; k++) {
      const p = preguntaReflejo(c, {}, r);
      expect(idsDe(c)).toContain(p.id);
      expect(notaPedida(p)).toBeTruthy();
    }
    const [dm, g, c] = reflejosDeTema(parseChart('Dm7 | G7 | Cmaj7 | Cmaj7'));
    expect([dm, g, c].map((p) => noteName(notaPedida(p)))).toEqual(['F', 'F', 'E']);
    expect(acierta(dm, 53) && acierta(dm, 77)).toBe(true);
    expect(acierta(dm, 54)).toBe(false);
  });
  it('lo correcto pero pensado no cuenta como sabido', () => {
    let m = anotarReflejo({}, 'm7:b3:C', true, 4000, 1);
    m = anotarReflejo(anotarReflejo(m, 'm7:b3:C', true, 900, 1), 'm7:b3:F', false, 800, 1);
    expect(m['m7:b3:C']).toMatchObject({ n: 2, ok: 1 });
    expect(flojosReflejo(m)).toEqual([{ quality: 'm7', grado: 'b3', pct: 33 }]);
  });
});

describe('lectura', () => {
  it('ocho compases completos, en registro, que se pueden escribir', () => {
    const r = mulberry32(9);
    for (const nivel of [1, 2, 3, 4] as NivelLectura[]) for (let k = 0; k < 80; k++) {
      const l = generarLectura(nivel, r);
      const def = NIVELES_LECTURA[nivel - 1];
      expect(l.notas.reduce((a, n) => a + n.dur, 0)).toBe(64);
      let t = 0;
      for (const n of l.notas) {
        expect(n.start).toBe(t);
        t += n.dur;
        if (n.pitch) {
          expect(midi(n.pitch)).toBeGreaterThanOrEqual(def.low);
          expect(midi(n.pitch)).toBeLessThanOrEqual(def.high);
          expect(Math.abs(n.pitch.acc)).toBeLessThanOrEqual(2);
        }
      }
      expect(noteName(l.notas[l.notas.length - 1].pitch!)).toBe(l.key);
      expect(toAbc(l.chart, l.notas, { transpose: BB_TRUMPET, key: l.key })).toContain('|');
    }
  });
});

describe('pulso', () => {
  const serie = (bpm: number, n: number, f = (i: number) => i) => Array.from({ length: n }, (_, i) => 900 + (60000 / bpm) * f(i));
  it('mide la deriva sin importar cuándo empezó ni si faltó una nota', () => {
    expect(medirPulso(serie(100, 16), 100)).toMatchObject({ puntos: 100 });
    expect(medirPulso(serie(105, 16), 100)!.deriva).toBeCloseTo(5, 1);
    expect(medirPulso(serie(95, 16).filter((_, i) => i !== 5), 100)!.deriva).toBeCloseTo(-5, 1);
    expect(medirPulso(serie(100, 4), 100)).toBeNull();
  });
  it('reconoce corcheas rectas y con swing', () => {
    expect(medirPulso(serie(120, 24, (i) => i / 2), 120, 2)!.swing).toBeCloseTo(1, 2);
    const s = medirPulso(serie(120, 24, (i) => Math.floor(i / 2) + (i % 2 ? 2 / 3 : 0)), 120, 2)!;
    expect(s.swing).toBeCloseTo(2, 1);
    expect(s.irregular).toBeLessThan(1);
    // aunque la primera que se oyó sea un contratiempo
    expect(medirPulso(serie(120, 24, (i) => Math.floor(i / 2) + (i % 2 ? 2 / 3 : 0)).slice(1), 120, 2)!.swing).toBeCloseTo(2, 1);
  });
});

describe('reconstruir la forma', () => {
  const c = parseChart('Dm7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | Cmaj7 | Fm7 | Bb7 | Ebmaj7 | G7');
  const partes = partesForma(c, [{ nombre: 'A', desde: 0, hasta: 3 }, { nombre: 'A', desde: 4, hasta: 7 }, { nombre: 'B', desde: 8, hasta: 11 }]);
  it('pregunta una sola vez las partes iguales, con los acordes entre las opciones', () => {
    expect(partes.map((p) => p.nombre)).toEqual(['A', 'B']);
    for (const p of partes) {
      const op = paleta(p, mulberry32(2)).map((x) => chordSymbol(x));
      expect(new Set(op).size).toBe(op.length);
      for (const x of p.casillas) expect(op).toContain(chordSymbol(x.chord));
      expect(op.length).toBeGreaterThan(new Set(p.casillas.map((x) => chordSymbol(x.chord))).size);
    }
  });
  it('lo que sale se aleja, lo que no vuelve mañana, y repetir el mismo día no cuenta', () => {
    const [a, b] = partes.map(claveParte);
    let f = anotarForma({}, 't', a, 100, 10);
    expect(f.t[a]).toEqual({ d: 10, i: 1 });
    expect(anotarForma(f, 't', a, 100, 10).t[a].i).toBe(1);
    expect(parteQueToca(f, 't', partes, 10)).toBe(1);
    f = anotarForma(f, 't', b, 40, 10);
    expect(parteQueToca(f, 't', partes, 10)).toBeNull();
    f = anotarForma(f, 't', a, 95, 11);
    expect(f.t[a].i).toBe(3);
    expect(parteQueToca(f, 't', partes, 11)).toBe(1);
  });
});

describe('afinación', () => {
  const fila = (midi: number, offset: number, secs = 5) => ({ day: '2026-01-02', midi, secs, spread: 4, offset });
  it('separa lo que es de la bomba de lo que es de cada nota', () => {
    const m = mapaAfinacion([58, 60, 65, 67].flatMap((x) => [fila(x, 12), fila(x, 12)]).concat([fila(70, 12)]));
    expect(m.map((x) => x.midi)).toEqual([58, 60, 65, 67]);
    expect(general(m)).toBeCloseTo(12);
    expect(consejoNota(m[1], general(m))).toBeNull();
    // Re escrito (Do de concierto): 1-3
    expect(consejoNota(m[1], 0)).toContain('3.º');
    expect(consejoNota({ midi: 74, n: 3, desvio: -14, spread: 3 })).toContain('1-2');
  });
});

describe('ficha y registro', () => {
  it('arma la ficha de todas las formas de la app', () => {
    for (const p of PROGRESSIONS) expect(fichaJam(p)?.compases).toBeGreaterThan(0);
    expect(fichaJam({ ...PROGRESSIONS[0], doc: { bars: [{ chords: ['Dm7'], section: 'A' }, { chords: ['G7'] }, { chords: ['Cmaj7'], section: 'B' }] }, chart: 'Dm7 | G7 | Cmaj7' })).toMatchObject({ forma: 'A B', enTonica: false });
  });
  it('rota los ejercicios y pide el chequeo una vez por mes', () => {
    let e = sumarTanda(sumarTanda({}, { d: 5, que: 'eco', pct: 80 }), { d: 6, que: 'reflejos', pct: 80 });
    expect(pruebaQueToca(e)).toBe('lectura');
    e = sumarTanda(e, { d: 7, que: 'lectura', pct: 50 });
    expect(pruebaQueToca(e)).toBe('eco');
    expect(tocaChequeo(e, 7)).toBe(true);
    e = sumarChequeo(sumarChequeo(e, { d: 7, eco: 50 }), { d: 7, eco: 60 });
    expect(e.chequeos).toEqual([{ d: 7, eco: 60 }]);
    expect(tocaChequeo(e, 34)).toBe(false);
  });
});
