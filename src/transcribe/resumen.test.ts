import { describe, expect, it } from 'vitest';
import type { TrackMeta } from './audioStore';
import { hace, resumenTranscribir } from './resumen';

const DIA = 86_400_000;
const AHORA = 100 * DIA;
const ficha = (id: string, diasAtras: number, extra: Partial<TrackMeta> = {}) =>
  ({ id, name: `audio ${id}`, opened: AHORA - diasAtras * DIA, loops: [], text: '', ...extra }) as unknown as TrackMeta;
const loop = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), name: `p${i}`, start: 0, end: 1 }));

describe('resumen de lo trabajado en Transcribir', () => {
  it('sin audios no hay nada', () => {
    const r = resumenTranscribir([], AHORA);
    expect(r).toMatchObject({ audios: 0, pasajes: 0, estaSemana: 0, lista: [], retomar: [] });
  });

  it('cuenta audios, pasajes, acordes y apuntes, y los abiertos esta semana', () => {
    const r = resumenTranscribir(
      [
        ficha('a', 0, { loops: loop(2), text: 'sale del compás 5' }),
        ficha('b', 3, { acordes: { filas: [{ n: 1, texto: 'Dm7', dudoso: false }] } as never }),
        ficha('c', 20, { loops: loop(1) }),
        ficha('d', 40),
      ],
      AHORA,
    );
    expect(r).toMatchObject({ audios: 4, pasajes: 3, conAcordes: 1, conApuntes: 1, estaSemana: 2 });
    expect(r.lista.map((f) => f.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('propone retomar lo que tiene trabajo y hace una semana o más que no se abre, lo más viejo primero', () => {
    const r = resumenTranscribir([ficha('a', 7, { loops: loop(1) }), ficha('b', 30, { text: 'nota' }), ficha('c', 50), ficha('d', 6, { loops: loop(3) })], AHORA);
    expect(r.retomar.map((f) => f.id)).toEqual(['b', 'a']); // c no tiene nada hecho; d es reciente
  });

  it('los acordes vacíos no cuentan como trabajo', () => {
    const r = resumenTranscribir([ficha('a', 10, { acordes: { filas: [] } as never })], AHORA);
    expect(r.conAcordes).toBe(0);
    expect(r.retomar).toEqual([]);
  });

  it('dice hace cuánto', () => {
    expect([hace(0), hace(1), hace(9)]).toEqual(['hoy', 'ayer', 'hace 9 días']);
  });
});
