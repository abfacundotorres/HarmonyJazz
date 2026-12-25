import { describe, expect, it } from 'vitest';
import { anotarGrave, anotarRegistro, resumenGrave, EJERCICIOS_PEDAL, DESCANSO_SEG, flexEn, pistonesPara, POSICIONES, secuenciaGuiada, PATRONES_FLEX, resumenRegistro, rutina } from './tecnica';
import { toAbc } from '../exercises/abc';
import { parseLine } from './licks';
import { BB_TRUMPET, midi } from '../theory/notes';
import { parseChart } from '../theory/chart';

describe('técnica', () => {
  it('cada ejercicio de flexibilidad llena dos compases y sale entero con los pistones que dice, en las siete posiciones', () => {
    for (const p of PATRONES_FLEX) {
      for (const pos of POSICIONES) {
        const { chart, notes } = flexEn(p, pos);
        expect(notes.reduce((a, n) => a + n.dur, 0), p.id).toBe(chart.bars * 8);
        expect(pistonesPara(notes), `${p.id} ${pos.pistones}`).toContain(pos.pistones);
      }
    }
  });
  it('son las notas de la trompeta: al aire Do-Sol-Do-Mi-Sol y con 1-3 una cuarta abajo (escritas)', () => {
    const escritas = (i: number) => flexEn(PATRONES_FLEX.find((p) => p.id === 'arm-23456')!, POSICIONES[i]).notes.slice(0, 5).map((n) => midi(n.pitch!) + 2);
    expect(escritas(0)).toEqual([60, 67, 72, 76, 79]);
    expect(escritas(5)).toEqual([55, 62, 67, 71, 74]);
    expect(escritas(6)).toEqual([54, 61, 66, 70, 73]);
  });
  it('los básicos van entre armónicos vecinos', () => {
    for (const p of PATRONES_FLEX.slice(0, 6)) {
      const h = p.serie.split(' ').map((t) => Number(t.split(':')[0]));
      for (let i = 1; i < h.length; i++) expect(Math.abs(h[i] - h[i - 1]), p.id).toBe(1);
    }
  });
  it('el pedal con su octava y quinta sale todo al aire', () => {
    expect(pistonesPara(parseLine(EJERCICIOS_PEDAL.find((e) => e.id === 'octavas')!.line))).toContain('0');
  });
  it('se escribe con una sola ligadura', () => {
    const { chart, notes } = flexEn(PATRONES_FLEX[3], POSICIONES[0]);
    expect(toAbc(chart, notes, { transpose: BB_TRUMPET, key: 'Bb', ligado: true })).toContain('"C"(C2 G2 c2 G2 | "C"C8) |]');
  });
  it('la rutina suma justo los minutos pedidos y ningún paso queda en cero', () => {
    for (const m of [5, 7, 10, 15, 20, 33, 60]) {
      const r = rutina(m);
      expect(r.reduce((a, p) => a + p.minutos, 0), `${m} min`).toBe(m);
      expect(Math.min(...r.map((p) => p.minutos))).toBeGreaterThanOrEqual(1);
    }
    expect(rutina(1).reduce((a, p) => a + p.minutos, 0)).toBe(5);
  });
  it('el registro guarda la más aguda del día y resume lo reciente', () => {
    let r = anotarRegistro([], 100, 77);
    r = anotarRegistro(r, 100, 74);
    r = anotarRegistro(r, 101, 79);
    r = anotarRegistro(r, 60, 84);
    expect(r.find((x) => x.day === 100)!.midi).toBe(77);
    expect(resumenRegistro(r, 101)).toEqual({ mejor: 84, reciente: 79 });
    expect(resumenRegistro([], 5)).toEqual({ mejor: null, reciente: null });
  });
});

describe('rutina guiada', () => {
  it('pocas cosas con tiempo: de 15 minutos en adelante ningún foco baja de diez, y todos entran rotando', () => {
    for (const m of [15, 20, 30, 45, 60]) for (const f of [0, 1, 2]) expect(Math.min(...rutina(m, f).slice(1).map((p) => p.minutos)), `${m}`).toBeGreaterThanOrEqual(10);
    expect(rutina(20).map((p) => [p.id, p.minutos])).toEqual([['largas', 5], ['flex', 15]]);
    expect(rutina(5).map((p) => p.id)).toEqual(['largas']);
    expect(rutina(10, 2).map((p) => [p.id, p.minutos])).toEqual([['largas', 5], ['frase', 5]]);
    expect(rutina(45, 2).map((p) => p.id)).toEqual(['largas', 'frase', 'flex', 'escalas']);
  });
  it('intercala descansos entre pasos y no los pone al principio ni al final', () => {
    const t = secuenciaGuiada(rutina(15));
    expect(t.map((x) => x.id)).toEqual(['largas', 'descanso-1', 'flex']);
    expect(t[0].descanso).toBe(false);
    expect(t[t.length - 1].descanso).toBe(false);
    expect(t.filter((x) => x.descanso).every((x) => x.segundos === DESCANSO_SEG)).toBe(true);
  });
  it('los pasos suman justo los minutos pedidos y los descansos van aparte', () => {
    const t = secuenciaGuiada(rutina(20));
    expect(t.filter((x) => !x.descanso).reduce((a, x) => a + x.segundos, 0)).toBe(20 * 60);
    expect(secuenciaGuiada(rutina(20), 0).every((x) => !x.descanso)).toBe(true);
  });
});

describe('pedales y contrapedales', () => {
  it('cada ejercicio parsea, llena sus compases y queda por debajo de la nota más baja normal (Mi3 de concierto)', () => {
    for (const e of EJERCICIOS_PEDAL) {
      const largo = parseLine(e.line).reduce((a, n) => a + n.dur, 0);
      expect(largo, e.id).toBe(parseChart(e.chart).bars * 8);
      const graves = parseLine(e.line).filter((n) => n.pitch).map((n) => midi(n.pitch!));
      expect(Math.min(...graves), e.id).toBeLessThan(52);
    }
  });
  it('la serie de pedales baja un semitono por vez desde el pedal de Si♭2 hasta Mi2', () => {
    const m = parseLine(EJERCICIOS_PEDAL[0].line).filter((n) => n.pitch).map((n) => midi(n.pitch!));
    expect(m).toEqual([46, 45, 44, 43, 42, 41, 40]);
  });
  it('los contrapedales empiezan en Si♭1', () => {
    expect(midi(parseLine(EJERCICIOS_PEDAL[2].line)[0].pitch!)).toBe(34);
  });
});

describe('registro: la nota más grave', () => {
  it('guarda la más grave del día, sin mezclarla con la más aguda', () => {
    let r = anotarRegistro([], 100, 80);
    r = anotarGrave(r, 100, 40);
    r = anotarGrave(r, 100, 44);
    r = anotarGrave(r, 101, 36);
    r = anotarRegistro(r, 101, 82);
    expect(r.filter((x) => x.grave).map((x) => [x.day, x.midi])).toEqual([[100, 40], [101, 36]]);
    expect(r.filter((x) => !x.grave).map((x) => [x.day, x.midi])).toEqual([[100, 80], [101, 82]]);
    expect(resumenRegistro(r, 101)).toEqual({ mejor: 82, reciente: 82 });
    expect(resumenGrave(r, 101)).toEqual({ mejor: 36, reciente: 36 });
    expect(resumenGrave([], 5)).toEqual({ mejor: null, reciente: null });
  });
  it('lo reciente sólo mira los últimos 14 días', () => {
    const r = anotarGrave(anotarGrave([], 10, 30), 100, 40);
    expect(resumenGrave(r, 101)).toEqual({ mejor: 30, reciente: 40 });
  });
});
