import { describe, expect, it } from 'vitest';
import { parseBackup } from './backup';
import { sanitizeKey, SANITIZERS } from './sanitize';
import { DEFAULT_SETTINGS } from './storage';

/** Los mismos valores con los que se encontraron 19 pantallas en blanco. */
const BAD = [null, 5, 'x', [], { tunes: 5 }, { tunes: [null, 1, { name: 3 }] }, { phrases: 'x' }, { phrases: [{ id: 1 }] }, { size: 'a' }, { minutes: 'a', view: 7, register: null, volume: 'x' }, { '2026-11-12': 5 }, { a: { b: 'c' } }, true, { volume: NaN, swing: Infinity }];

describe('validación de datos guardados', () => {
  it('ningún valor dañado hace fallar a un validador', () => {
    for (const key of Object.keys(SANITIZERS)) for (const v of BAD) expect(() => sanitizeKey(key, v), `${key} = ${JSON.stringify(v)}`).not.toThrow();
  });

  it('los ajustes dañados se descartan campo por campo y quedan los valores por defecto', () => {
    const clean = sanitizeKey('settings', { minutes: 'a', view: 7, register: null, volume: 'x', swing: 0.6, output: 'phone' }) as object;
    const merged = { ...DEFAULT_SETTINGS, ...clean };
    expect(merged.view).toBe('Bb');
    expect(merged.volume).toBe(-4); // el valor por defecto: con 0 dB los acordes saturan en el altavoz de un celular
    expect(merged.swing).toBe(0.6);
    expect(merged.output).toBe('phone');
  });

  it('el contrabajo sólo acepta los bancos conocidos', () => {
    expect((sanitizeKey('settings', { bass: 'vsco' }) as Record<string, string>).bass).toBe('vsco');
    expect((sanitizeKey('settings', { bass: 'otro' }) as Record<string, string>).bass).toBeUndefined();
    expect(DEFAULT_SETTINGS.bass).toBe('rubner');
  });

  it('los números fuera de rango se recortan y NaN o Infinity se descartan', () => {
    const c = sanitizeKey('settings', { volume: 99, swing: Infinity }) as Record<string, number>;
    expect(c.volume).toBe(0); // el techo del control es 0 dB
    expect(c.swing).toBeUndefined();
  });

  it('el historial se limpia: sólo fechas válidas con la forma correcta', () => {
    const log = sanitizeKey('log', { '2026-11-12': 5, 'hoy': { done: ['a'], minutes: 3 }, '2026-11-11': { done: ['warm', 7, 'tech'], minutes: 'x' } }) as Record<string, { done: string[]; minutes: number }>;
    expect(Object.keys(log)).toEqual(['2026-11-11']);
    expect(log['2026-11-11']).toEqual({ done: ['warm', 'tech'], minutes: 0 });
  });

  it('temas y frases deben ser listas; el progreso, números', () => {
    expect(sanitizeKey('library', { tunes: 5 })).toBeNull();
    expect(sanitizeKey('library', { tunes: [null, 1, { name: 'a' }] })).toEqual({ tunes: [{ name: 'a' }] });
    expect(sanitizeKey('phrases', { phrases: 'x' })).toBeNull();
    expect(sanitizeKey('mastery', { 'lesson:1': { C: 120, F: 'x', G: -4 } })).toEqual({ 'lesson:1': { C: 120, G: 0 } });
  });

  it('las claves que no se conocen pasan sin cambios', () => {
    expect(sanitizeKey('otra', { a: 1 })).toEqual({ a: 1 });
  });
});

describe('restaurar una copia dañada', () => {
  it('descarta lo dañado, conserva lo sano y lo informa', () => {
    const raw = JSON.stringify({ app: 'harmonyjazz', data: { library: { tunes: 5 }, settings: { volume: 'x', view: 'C' }, mastery: { 'l:1': { C: 100 } } } });
    const p = parseBackup(raw);
    if (typeof p === 'string') throw new Error(p);
    expect(p.dropped).toEqual(['library']);
    expect(Object.keys(p.data).sort()).toEqual(['mastery', 'settings']);
    expect(p.data.settings).toEqual({ view: 'C' });
  });
});

describe('herramientas de práctica: datos guardados', () => {
  it('el metrónomo recorta los números y descarta lo que no es válido', () => {
    expect((sanitizeKey('metro', { custom: { pitch: 1e9, wood: 'x' }, sound: 'custom' }) as { custom: { pitch: number; wood: number }; sound: string })).toMatchObject({ sound: 'custom', custom: { pitch: 4000, wood: 0.9 } });
    expect(sanitizeKey('metro', { tempo: 900, beats: 'x', sub: 9, sound: 'cowbell', accent: 'si', backbeat: true, play: 0 })).toEqual({ tempo: 320, sound: 'cowbell', backbeat: true, play: 1 });
  });
  it('las notas largas guardadas descartan las filas dañadas y recortan los valores', () => {
    const rows = [{ day: '2026-11-17', midi: 60, secs: 3.2, spread: 4.1, offset: -3 }, { day: 'x', midi: 60, secs: 1, spread: 1, offset: 0 }, { day: '2026-11-18', midi: 'a', secs: 1, spread: 1, offset: 0 }, null, { day: '2026-11-18', midi: 61.4, secs: 2, spread: 400, offset: 0 }];
    expect(sanitizeKey('longnotes', { rows })).toEqual({ rows: [rows[0], { day: '2026-11-18', midi: 61, secs: 2, spread: 100, offset: 0 }] });
    expect(sanitizeKey('longnotes', [1])).toBeNull();
  });
  it('la afinación del La se limita a 415–466 Hz', () => {
    expect((sanitizeKey('settings', { a4: 442 }) as { a4: number }).a4).toBe(442);
    expect((sanitizeKey('settings', { a4: 9000 }) as { a4: number }).a4).toBe(466);
  });

  it('la currícula conserva sólo materias, criterios y la materia en curso válidos', () => {
    expect(sanitizeKey('curricula', { aprobadas: [1, 'x', 99, 2.5, 1, 7], actual: 3, checks: { '2': [0, 4, 'q', 50], zz: [1], '99': [0] } })).toEqual({ aprobadas: [1, 7], actual: 3, checks: { '2': [0, 4] } });
    expect(sanitizeKey('curricula', { aprobadas: 'no', actual: 'z' })).toEqual({ aprobadas: [], actual: null, checks: {} });
    expect(sanitizeKey('curricula', [])).toBeNull();
  });

  it('el repertorio conserva sólo pasos 0 a 6, fechas válidas y temas con la forma esperada', () => {
    expect(sanitizeKey('repertorio', { 'u:a': { hechos: [3, 0, 3, 9, 'x'], ultimo: 120.4, inicio: -5 }, malo: 5, 'u:b': { hechos: 'no' } })).toEqual({
      'u:a': { hechos: [0, 3], ultimo: 120, inicio: 0 },
      'u:b': { hechos: [], ultimo: 0, inicio: 0 },
    });
    expect(sanitizeKey('repertorio', [])).toBeNull();
  });
});

describe('modo de memoria guardado', () => {
  it('acepta un modo válido y descarta lo demás', () => {
    expect(sanitizeKey('memoria', { modo: 'gradual' })).toEqual({ modo: 'gradual' });
    expect(sanitizeKey('memoria', { modo: 'oculto', otro: 1 })).toEqual({ modo: 'oculto' });
    expect(sanitizeKey('memoria', { modo: 'borrar todo' })).toEqual({});
    expect(sanitizeKey('memoria', { modo: 7 })).toEqual({});
    expect(sanitizeKey('memoria', 'x')).toBeNull();
    expect(sanitizeKey('memoria', [1])).toBeNull();
  });
});

describe('ajuste «pantalla encendida»', () => {
  it('sólo acepta verdadero o falso', () => {
    expect(sanitizeKey('settings', { keepAwake: true })).toEqual({ keepAwake: true });
    expect(sanitizeKey('settings', { keepAwake: false })).toEqual({ keepAwake: false });
    expect(sanitizeKey('settings', { keepAwake: 'si' })).toEqual({});
    expect(sanitizeKey('settings', { keepAwake: 1 })).toEqual({});
  });
  it('por defecto está apagado (gasta batería)', () => {
    expect(DEFAULT_SETTINGS.keepAwake).toBe(false);
  });
});

describe('ajuste «abrir el atril al dar play»', () => {
  it('sólo acepta verdadero o falso y viene encendido', () => {
    expect(sanitizeKey('settings', { autoAtril: false })).toEqual({ autoAtril: false });
    expect(sanitizeKey('settings', { autoAtril: true })).toEqual({ autoAtril: true });
    expect(sanitizeKey('settings', { autoAtril: 'no' })).toEqual({});
    expect(DEFAULT_SETTINGS.autoAtril).toBe(true);
  });
  it('un ajuste guardado antes de existir este campo queda con el valor por defecto', () => {
    expect({ ...DEFAULT_SETTINGS, ...(sanitizeKey('settings', { view: 'C' }) as object) }.autoAtril).toBe(true);
  });
});

describe('el detalle de la escalera de repertorio guardado', () => {
  it('conserva el tempo y las tonalidades válidas por paso y descarta lo demás', () => {
    const r = sanitizeKey('repertorio', {
      'u:a': {
        hechos: [3], ultimo: 5, inicio: 1,
        detalle: {
          3: { bpm: 140.4, keys: ['G', 'C', 'C', 'H', 5, 'Db'] },
          5: { bpm: 9999, keys: [] },
          6: { keys: ['F'] },
          9: { bpm: 120, keys: ['F'] },
          x: { bpm: 100, keys: ['F'] },
          1: { bpm: 'rápido', keys: 'no' },
          2: 7,
        },
      },
      'u:b': { hechos: [], ultimo: 0, inicio: 0, detalle: 'nada' },
    }) as Record<string, { detalle?: Record<number, unknown> }>;
    expect(r['u:a'].detalle).toEqual({ 3: { bpm: 140, keys: ['C', 'Db', 'G'] }, 5: { bpm: 320, keys: [] }, 6: { keys: ['F'] } }); // un tempo fuera de rango se lleva al tope, como los demás ajustes
    expect(r['u:b'].detalle).toBeUndefined();
  });
  it('un avance de antes (sin detalle) sigue igual', () => {
    expect(sanitizeKey('repertorio', { 'u:a': { hechos: [1], ultimo: 3, inicio: 2 } })).toEqual({ 'u:a': { hechos: [1], ultimo: 3, inicio: 2 } });
  });
});

describe('tema en estudio', () => {
  it('guarda sólo un id válido; lo dañado queda vacío o se descarta', () => {
    expect(sanitizeKey('temaestudio', { id: 'ii-v-i', otro: 1 })).toEqual({ id: 'ii-v-i' });
    expect(sanitizeKey('temaestudio', { id: 5 })).toEqual({});
    expect(sanitizeKey('temaestudio', { id: 'x'.repeat(200) })).toEqual({ id: 'x'.repeat(80) });
    expect(sanitizeKey('temaestudio', 'x')).toBeNull();
    expect(sanitizeKey('temaestudio', { id: 'ii-v-i', patron: 'tri1' })).toEqual({ id: 'ii-v-i', patron: 'tri1' });
    expect(sanitizeKey('temaestudio', { patron: 'tri' })).toEqual({ patron: 'tri' });
    expect(sanitizeKey('temaestudio', { id: 'a', patron: 'No Válido!' })).toEqual({ id: 'a' });
    expect(sanitizeKey('temaestudio', { id: 'a', patron: 5 })).toEqual({ id: 'a' });
  });
});

describe('ajustes del oído guardados', () => {
  it('conservan los ejercicios válidos (también progresiones) y descartan los desconocidos', () => {
    expect(sanitizeKey('earset', { kind: 'prog', intMode: 'asc' })).toEqual({ kind: 'prog', intMode: 'asc' });
    expect(sanitizeKey('earset', { kind: 'dictado-que-no-existe' })).toEqual({});
    expect(sanitizeKey('earset', { kind: 'baj' })).toEqual({ kind: 'baj' });
  });
});

describe('sanitize: piano y batería', () => {
  it('acepta los bancos conocidos y descarta los demás', () => {
    const s = sanitizeKey('settings', { piano: 'rhodes', drums: 'escobillas', bass: 'dedos' }) as Record<string, string>;
    expect([s.piano, s.drums, s.bass]).toEqual(['rhodes', 'escobillas', 'dedos']);
    expect((sanitizeKey('settings', { drums: 'virtuosity' }) as Record<string, string>).drums).toBe('virtuosity');
    expect((sanitizeKey('settings', { earVoz: 'piano' }) as Record<string, string>).earVoz).toBe('piano');
    expect((sanitizeKey('settings', { earVoz: 'mixto' }) as Record<string, string>).earVoz).toBe('trompeta');
    expect((sanitizeKey('settings', { earVoz: 'contrabajo' }) as Record<string, string>).earVoz).toBe('contrabajo');
    expect((sanitizeKey('settings', { earVoz: 'otro' }) as Record<string, string>).earVoz).toBeUndefined();
    const m = sanitizeKey('settings', { piano: 'otro', drums: 'nada' }) as Record<string, string>;
    expect(m.piano).toBeUndefined();
    expect(m.drums).toBeUndefined();
  });
});

describe('registro de técnica: nota grave', () => {
  it('conserva las graves (aun por debajo de la nota más baja normal) y descarta las imposibles', () => {
    expect(sanitizeKey('registro', { rows: [{ day: 5, midi: 28.4, grave: true }, { day: 6, midi: 3, grave: true }, { day: 7, midi: 28, grave: 'sí' }] })).toEqual({ rows: [{ day: 5, midi: 28, grave: true }, { day: 6, midi: 20, grave: true }, { day: 7, midi: 40 }] });
  });
});

describe('registro de técnica', () => {
  it('descarta filas sin día o sin altura y recorta los valores', () => {
    expect(sanitizeKey('registro', { rows: [{ day: 100, midi: 84.4 }, { day: 'x', midi: 80 }, { day: 5, midi: 3 }, null] })).toEqual({ rows: [{ day: 100, midi: 84 }, { day: 5, midi: 40 }] });
    expect(sanitizeKey('registro', 'basura')).toBeNull();
  });
});

describe('retos de solo e historial', () => {
  it('retossolo deja sólo ids válidos con días numéricos', () => {
    expect(sanitizeKey('retossolo', { guide: 20000, 'MAL ID': 3, otro: 'x' })).toEqual({ guide: 20000 });
    expect(sanitizeKey('retossolo', 'x')).toBeNull();
  });
  it('solos limita a 12 registros y completa con ceros', () => {
    const regs = Array.from({ length: 20 }, (_, i) => ({ d: 20000 + i, g: 50 }));
    const r = sanitizeKey('solos', { a: regs, b: 'x', c: [{ g: 1 }] }) as Record<string, Record<string, number>[]>;
    expect(r.a).toHaveLength(12);
    expect(r.a[0].g).toBe(50);
    expect(r.a[0].f).toBe(0);
    expect(r.b).toBeUndefined();
    expect(r.c).toBeUndefined();
  });
});

describe('sordina', () => {
  it('sólo acepta sordinas conocidas', () => {
    expect(sanitizeKey('settings', { sordina: 'harmon' })).toEqual({ sordina: 'harmon' });
    expect(sanitizeKey('settings', { sordina: 'otra' })).toEqual({});
  });
});

describe('los retos de solo guardados en cada tema', () => {
  it('conserva los válidos y descarta o recorta lo dañado', () => {
    const r = sanitizeKey('repertorio', {
      'u:a': { hechos: [1], ultimo: 3, inicio: 2, retos: { guide: { dia: 5.7, bpm: 120.4, key: 'F' }, final: { dia: 6, bpm: 9999, key: 'H' }, 'MAL ID': { dia: 1 }, pocas: { bpm: 100 }, registro: 7 } },
    });
    expect(r).toEqual({ 'u:a': { hechos: [1], ultimo: 3, inicio: 2, retos: { guide: { dia: 5, bpm: 120, key: 'F' }, final: { dia: 6, bpm: 320 } } } });
  });
  it('sin retos válidos no agrega el campo', () => {
    expect(sanitizeKey('repertorio', { 'u:a': { hechos: [], ultimo: 3, inicio: 2, retos: 'x' } })).toEqual({ 'u:a': { hechos: [], ultimo: 3, inicio: 2 } });
  });
});

describe('la meta guardada', () => {
  it('conserva lo válido y recorta lo dañado', () => {
    expect(sanitizeKey('meta', { meta: { temas: ['Misty', 5, ' Misty ', ''], inicio: 100.6, semanas: 900, sesion: 'x', largo: 33, frio: { a: { d: 5, i: 3 }, b: { d: 5 }, c: 1 } } })).toEqual({
      meta: { temas: ['Misty'], inicio: 100, semanas: 60, frio: { a: { d: 5, i: 3 } } },
    });
  });
  it('el modo concierto', () => {
    expect(sanitizeKey('concierto', { temas: [{ id: 'a', vueltas: 99, bpm: 5 }, { id: 'a', vueltas: 2 }, 7, {}], pausa: 7, ultimo: { d: 1, n: 2 } })).toEqual({ temas: [{ id: 'a', vueltas: 2 }], pausa: 10, grabar: true });
  });
  it('la escucha, el comienzo de cada tema y las tomas', () => {
    expect(sanitizeKey('meta', { meta: { temas: ['A'], inicio: 1, semanas: 3, escucha: { A: { v: [' x ', 5, 'x'], d: [3, 3, 'y'] }, B: 7, C: {} }, empezo: { A: 4.5, B: 'z' } } })).toEqual({
      meta: { temas: ['A'], inicio: 1, semanas: 3, frio: {}, escucha: { A: { v: ['x'], d: [3] } }, empezo: { A: 4 } },
    });
    expect(sanitizeKey('tomas', { a: { primera: 5.2 }, b: { ahora: 'x' }, c: 3 })).toEqual({ a: { primera: 5 } });
  });
  it('sin lista o sin inicio no hay meta', () => {
    expect(sanitizeKey('meta', { meta: { temas: ['A'], inicio: 1, semanas: 3, donde: { a: { d: 5, p: 3, bpm: 72, nota: 'x' }, b: { d: 5, bpm: 72 }, c: { d: 5, nota: ' ' }, d: { d: 5, p: 99, bpm: 9999, nota: 'y' }, e: 4 } } })).toMatchObject({
      meta: { donde: { a: { d: 5, p: 3, bpm: 72, nota: 'x' }, d: { d: 5, nota: 'y' } } },
    });
    expect(Object.keys((sanitizeKey('meta', { meta: { temas: ['A'], inicio: 1, donde: { b: { d: 5, bpm: 72 }, c: { d: 5, nota: ' ' } } } }) as { meta: object }).meta)).not.toContain('donde');
    expect(sanitizeKey('meta', { meta: { temas: ['A'], inicio: 1, semanas: 3, dias: [5, 3, 'x', 5], logros: { a: { 3: 9.5, 99: 1, 0: 'x' }, b: 4 }, tardo: { a: 21, b: 'x' }, revision: 8 } })).toMatchObject({ meta: { dias: [3, 5], logros: { a: { 3: 9 } }, tardo: { a: 21 }, revision: 8 } });
    expect(sanitizeKey('meta', { meta: { temas: 'x', inicio: 1 } })).toEqual({});
    expect(sanitizeKey('meta', { meta: { temas: [] } })).toEqual({});
  });
});
