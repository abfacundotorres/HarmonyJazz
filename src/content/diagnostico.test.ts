import { describe, expect, it } from 'vitest';
import { ASPECTOS, diagnosticar, TOMAS_RECIENTES } from './diagnostico';
import { agregarToma, MAX_REGISTROS, MIN_NOTAS, type Registro } from './historialSolo';
import { medir } from './retosSolo';
import { parseChart } from '../theory/chart';

const reg = (d: number, o: Partial<Registro> = {}): Registro => ({ d, n: 40, g: 80, f: 70, e: 80, c: 70, s: 40, a: 4, r: 20, p: 8, ...o });

describe('diagnosticar', () => {
  it('con menos de dos tomas no diagnostica', () => {
    expect(diagnosticar({})).toBeNull();
    expect(diagnosticar({ a: [reg(1)] })).toBeNull();
  });
  it('un solo equilibrado no tiene prioridades', () => {
    const d = diagnosticar({ a: [reg(1), reg(2), reg(3)] })!;
    expect(d.prioridades).toEqual([]);
    expect(d.filas.every((f) => f.estado === 'ok')).toBe(true);
  });
  it('ordena las prioridades por brecha y ofrece el reto que corresponde', () => {
    const d = diagnosticar({ a: [reg(1, { g: 20, c: 50 }), reg(2, { g: 30, c: 50 }), reg(3, { g: 25, c: 50 })] })!;
    expect(d.prioridades[0].aspecto.id).toBe('g');
    expect(d.prioridades[0].aspecto.reto).toBe('guide');
    expect(d.prioridades[1].aspecto.id).toBe('c');
  });
  it('distingue poco aire de demasiado aire', () => {
    const poco = diagnosticar({ a: [reg(1, { s: 5 }), reg(2, { s: 8 })] })!.filas.find((f) => f.aspecto.id === 's')!;
    const mucho = diagnosticar({ a: [reg(1, { s: 80 }), reg(2, { s: 85 })] })!.filas.find((f) => f.aspecto.id === 's')!;
    expect(poco.estado).toBe('bajo');
    expect(mucho.estado).toBe('alto');
  });
  it('mezcla los temas y usa sólo las tomas más recientes', () => {
    const viejas = Array.from({ length: 10 }, (_, i) => reg(i, { g: 10 }));
    const nuevas = Array.from({ length: TOMAS_RECIENTES }, (_, i) => reg(100 + i, { g: 90 }));
    const d = diagnosticar({ a: viejas, b: nuevas })!;
    expect(d.filas.find((f) => f.aspecto.id === 'g')!.promedio).toBe(90);
    expect(d.tomas).toBe(15);
  });
  it('cuenta la mejora entre las tomas más viejas y las nuevas', () => {
    const regs = [...Array.from({ length: 3 }, (_, i) => reg(i, { g: 30 })), ...Array.from({ length: 3 }, (_, i) => reg(10 + i, { g: 80 }))];
    expect(diagnosticar({ a: regs })!.tendencia.join(' ')).toMatch(/Mejoraste en «aterrizar en guide tones»/);
  });
  it('todos los aspectos con reto apuntan a un reto que existe', async () => {
    const { RETOS } = await import('./retosSolo');
    for (const a of ASPECTOS) if (a.reto) expect(RETOS.some((r) => r.id === a.reto)).toBe(true);
  });
});

describe('historial', () => {
  const chart = parseChart('Dm7 | G7 | Cmaj7 | Cmaj7');
  const medidas = (n: number) => ({ ...medir([], chart), notas: n });
  it('no guarda tomas casi vacías y limita el largo', () => {
    expect(agregarToma({}, 't', medidas(MIN_NOTAS - 1), 1)).toEqual({});
    let h = {};
    for (let i = 0; i < MAX_REGISTROS + 5; i++) h = agregarToma(h, 't', medidas(30), i);
    expect((h as Record<string, Registro[]>).t).toHaveLength(MAX_REGISTROS);
    expect((h as Record<string, Registro[]>).t[0].d).toBe(5);
  });
});
