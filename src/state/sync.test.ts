import { describe, expect, it } from 'vitest';
import { diaConTema, type Meta } from '../content/meta';
import { fusionar } from './fusion';
import { sanitizeKey } from './sanitize';
import { ARCHIVO, claveValida, FORMATO, interpretar, type Pedir } from './nube';
import { conectar, desconectar, enPalabras, olvidarBase, sincronizar } from './sync';

const P = 'harmonyjazz:';
const CLAVE = 'github_pat_' + 'a'.repeat(40);
class Guardado {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  pon(k: string, v: unknown) { this.setItem(P + k, JSON.stringify(v)); }
  da(k: string) { return JSON.parse(this.getItem(P + k) ?? 'null'); }
}
/** GitHub de mentira: un archivo con su versión. */
function github(o: { privado?: boolean; grande?: boolean } = {}) {
  const g = { texto: null as string | null, sha: 0, puts: 0, alEscribir: null as null | (() => void), estado: 200 };
  const f: Pedir = async (url, init) => {
    const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
    if (g.estado !== 200) return json({}, g.estado);
    if (init?.method === 'PUT') {
      const antes = g.alEscribir;
      g.alEscribir = null;
      antes?.();
      const b = JSON.parse(String(init.body));
      if (g.texto !== null && b.sha !== `s${g.sha}`) return json({}, 409);
      g.texto = Buffer.from(b.content, 'base64').toString('utf8');
      g.sha++;
      g.puts++;
      return json({});
    }
    if (url.includes('/git/blobs/')) return new Response(g.texto);
    if (url.endsWith(ARCHIVO)) return g.texto === null ? json({}, 404) : json(o.grande ? { sha: `s${g.sha}`, content: '', encoding: 'none' } : { sha: `s${g.sha}`, content: Buffer.from(g.texto).toString('base64'), encoding: 'base64' });
    return json({ private: o.privado ?? true });
  };
  return { g, f };
}
const equipo = async (f: Pedir) => {
  const s = new Guardado();
  await conectar(s, f, CLAVE);
  return s;
};
const tema = (id: string, name: string, chart = 'C | C') => ({ id, name, composer: '', key: 'C', mode: 'major', chart, tempo: 120, style: 'swing' });

describe('sincronizar dos equipos', () => {
  it('lo hecho en la compu aparece en el celular y al revés, sin perder nada de ninguno', async () => {
    const { f } = github();
    const compu = await equipo(f);
    const celu = await equipo(f);
    compu.pon('library', { tunes: [tema('u:aaaa', 'Canción ñandú Δ')] });
    compu.pon('mastery', { x: { C: 100, F: 80 } });
    celu.pon('library', { tunes: [tema('u:bbbb', 'Del celu')] });
    celu.pon('mastery', { x: { C: 120 } });
    await sincronizar(compu, f);
    const r = await sincronizar(celu, f);
    expect(r.llego.sort()).toEqual(['library', 'mastery']);
    await sincronizar(compu, f);
    for (const s of [compu, celu]) {
      expect(s.da('library').tunes.map((t: { name: string }) => t.name).sort()).toEqual(['Canción ñandú Δ', 'Del celu']);
      expect(s.da('mastery')).toEqual({ x: { C: 120, F: 80 } });
    }
  });
  it('un borrado viaja, pero lo cambiado en el otro equipo se conserva', async () => {
    const { f } = github();
    const [a, b] = [await equipo(f), await equipo(f)];
    a.pon('library', { tunes: [tema('u:aaaa', 'Uno'), tema('u:bbbb', 'Dos')] });
    await sincronizar(a, f);
    await sincronizar(b, f);
    a.pon('library', { tunes: [] });
    b.pon('library', { tunes: [tema('u:aaaa', 'Uno'), tema('u:bbbb', 'Dos', 'F | F')] });
    await sincronizar(a, f);
    await sincronizar(b, f);
    expect(b.da('library').tunes.map((t: { id: string }) => t.id)).toEqual(['u:bbbb']);
  });
  it('un tema editado en los dos queda dos veces y no se multiplica al repetir', async () => {
    const { f } = github();
    const [a, b] = [await equipo(f), await equipo(f)];
    a.pon('library', { tunes: [tema('u:aaaa', 'Uno')] });
    await sincronizar(a, f);
    await sincronizar(b, f);
    a.pon('library', { tunes: [tema('u:aaaa', 'Uno', 'F | F')] });
    b.pon('library', { tunes: [tema('u:aaaa', 'Uno', 'G | G')] });
    for (const s of [a, b, a, b, a]) await sincronizar(s, f);
    expect(a.da('library')).toEqual(b.da('library'));
    expect(a.da('library').tunes.map((t: { name: string; chart: string }) => [t.name, t.chart])).toEqual([['Uno', 'G | G'], ['Uno (otro equipo)', 'F | F']]);
    expect(a.da('library').tunes[1].id).toMatch(/^u:[a-z0-9]{4,24}$/);
  });
  it('sin cambios no escribe nada', async () => {
    const { f, g } = github();
    const a = await equipo(f);
    a.pon('mastery', { x: { C: 100 } });
    await sincronizar(a, f);
    expect(await sincronizar(a, f)).toEqual({ llego: [], salio: [] });
    expect(g.puts).toBe(1);
  });
  it('si el otro equipo escribe en el medio, vuelve a leer y junta', async () => {
    const { f, g } = github();
    const [a, b] = [await equipo(f), await equipo(f)];
    a.pon('mastery', { x: { C: 100 } });
    await sincronizar(a, f);
    b.pon('mastery', { y: { C: 90 } });
    g.alEscribir = () => {
      const j = JSON.parse(g.texto!);
      g.texto = JSON.stringify({ ...j, rev: j.rev + 1, datos: { mastery: { ...j.datos.mastery, z: { C: 70 } } } });
      g.sha++;
    };
    await sincronizar(b, f);
    expect(b.da('mastery')).toEqual({ x: { C: 100 }, y: { C: 90 }, z: { C: 70 } });
  });
  it('lo que se toca mientras se sube no se pierde', async () => {
    const { f, g } = github();
    const a = await equipo(f);
    a.pon('mastery', { x: { C: 100 } });
    g.alEscribir = () => a.pon('mastery', { x: { C: 100, F: 60 } });
    await sincronizar(a, f);
    expect(a.da('mastery')).toEqual({ x: { C: 100, F: 60 } });
    expect((await sincronizar(a, f)).salio).toEqual(['mastery']);
  });
  it('cada equipo conserva su volumen y sus tomas; la clave no sale nunca', async () => {
    const { f, g } = github();
    const [a, b] = [await equipo(f), await equipo(f)];
    a.pon('settings', { view: 'C', volume: -3 });
    a.pon('tomas', { t: { primera: 5 } });
    b.pon('settings', { view: 'Bb', volume: -9 });
    await sincronizar(a, f);
    await sincronizar(b, f);
    expect(b.da('settings')).toEqual({ view: 'C', volume: -9 });
    expect(b.da('tomas')).toBeNull();
    expect(g.texto).not.toContain('github_pat');
    expect(g.texto).not.toContain('volume');
  });
  it('restaurar una copia vieja no borra lo que está en la nube', async () => {
    const { f } = github();
    const a = await equipo(f);
    a.pon('library', { tunes: [tema('u:aaaa', 'Uno'), tema('u:bbbb', 'Dos')] });
    await sincronizar(a, f);
    olvidarBase(a);
    a.pon('library', { tunes: [tema('u:aaaa', 'Uno')] });
    await sincronizar(a, f);
    expect(a.da('library').tunes).toHaveLength(2);
  });
  it('una versión atrasada de GitHub no deshace cambios', async () => {
    const { f, g } = github();
    const a = await equipo(f);
    a.pon('mastery', { x: { C: 100 } });
    await sincronizar(a, f);
    const viejo = g.texto;
    a.pon('mastery', { x: { C: 130 } });
    await sincronizar(a, f);
    g.texto = viejo;
    await expect(sincronizar(a, f)).rejects.toThrow(/versión anterior/);
    expect(a.da('mastery')).toEqual({ x: { C: 130 } });
  });
  it('archivos de más de 1 MB se leen aparte', async () => {
    const { f } = github({ grande: true });
    const [a, b] = [await equipo(f), await equipo(f)];
    a.pon('mastery', { x: { C: 100 } });
    await sincronizar(a, f);
    await sincronizar(b, f);
    expect(b.da('mastery')).toEqual({ x: { C: 100 } });
  });
  it('se niega con un repositorio público, una clave vencida o datos de una app más nueva', async () => {
    await expect(conectar(new Guardado(), github({ privado: false }).f, CLAVE)).rejects.toThrow(/público/);
    const { f, g } = github();
    const a = await equipo(f);
    g.estado = 401;
    await expect(sincronizar(a, f)).rejects.toThrow(/venció/);
    expect(() => interpretar(JSON.stringify({ app: 'harmonyjazz', formato: FORMATO + 1, rev: 1, datos: {} }))).toThrow(/más nueva/);
    expect(() => interpretar('{')).toThrow(/dañado/);
    desconectar(a);
    await expect(sincronizar(a, f)).rejects.toThrow(/no está conectado/);
  });
  it('sólo acepta claves limitadas', () => {
    expect(claveValida(CLAVE)).toBe(true);
    expect(claveValida('ghp_' + 'a'.repeat(36))).toBe(false);
  });
});

describe('fusión', () => {
  it('suma lo practicado en cada equipo desde la última vez', () => {
    const d = (min: number, done: string[]) => ({ log: { '2026-01-01': { done, minutes: min } }, ear: { i: { n: min, ok: min, d: 5 } } });
    expect(fusionar(d(10, ['a']), d(25, ['a', 'b']), d(30, ['a', 'c']))).toEqual({ log: { '2026-01-01': { done: ['a', 'b', 'c'], minutes: 45 } }, ear: { i: { n: 45, ok: 45, d: 5 } } });
    expect(fusionar(null, d(25, []), d(30, [])).ear).toEqual({ i: { n: 30, ok: 30, d: 5 } });
  });
  it('volver a empezar la meta no se deshace al sincronizar, ni siquiera la primera vez', () => {
    const vieja = { meta: { meta: { temas: ['Misty'], inicio: 10, semanas: 3, frio: {}, empezo: { Misty: 10 } } } };
    const nueva = { meta: { meta: { temas: ['Misty'], inicio: 12, semanas: 3, frio: {} } } };
    for (const [b, l, r] of [[vieja, nueva, vieja], [vieja, vieja, nueva], [null, nueva, vieja]] as const) {
      const m = (fusionar(b, l, r) as { meta: { meta: Meta } }).meta.meta;
      expect(m.inicio).toBe(12);
      expect(diaConTema(m, 'Misty', 12)).toBeNull();
    }
  });
  it('sesión, plan del mes y retos se toman enteros, los más nuevos; el inicio es el primero', () => {
    const b = { sesionhoy: { sesion: { t: 1, i: 0 } }, month: { startDay: 1, tech: 'a' }, repertorio: { x: { inicio: 50, retos: { r: { dia: 1, bpm: 90 } } } } };
    const l = { sesionhoy: { sesion: { t: 5, i: 1 } }, month: { startDay: 9, tech: 'b' }, repertorio: { x: { inicio: 40, retos: { r: { dia: 7, bpm: 100 } } } } };
    const r = { sesionhoy: { sesion: { t: 9, i: 4 } }, month: { startDay: 3, tech: 'c', lang: 'z' }, repertorio: { x: { inicio: 45, retos: { r: { dia: 3, bpm: 140, key: 'F' } } } } };
    expect(fusionar(b, l, r)).toEqual({ sesionhoy: r.sesionhoy, month: l.month, repertorio: { x: { inicio: 40, retos: { r: { dia: 7, bpm: 100 } } } } });
  });
  it('el registro queda con la más aguda y la más grave de cada día, en orden', () => {
    const f = (rows: unknown[]) => ({ registro: { rows } });
    expect(fusionar(null, f([{ day: 3, midi: 80 }, { day: 3, midi: 50, grave: true }]), f([{ day: 1, midi: 70 }, { day: 3, midi: 82 }, { day: 3, midi: 47, grave: true }]))).toEqual(
      f([{ day: 1, midi: 70 }, { day: 3, midi: 82 }, { day: 3, midi: 47, grave: true }]));
  });
  it('Entrenar: los reflejos se suman, las tandas y chequeos se juntan, y de cada parte vale la prueba más nueva', () => {
    const base = { reflejos: { x: { n: 4, ok: 2, d: 1, ms: 900 } }, entrenar: { eco: 3, hist: [{ d: 1, que: 'eco', pct: 50 }] }, formas: { t: { '0-7': { d: 1, i: 7 } } } };
    const a = { reflejos: { x: { n: 6, ok: 4, d: 2, ms: 800 } }, entrenar: { eco: 2, hist: [...base.entrenar.hist, { d: 2, que: 'eco', pct: 60 }], chequeos: [{ d: 2, eco: 60 }] }, formas: { t: { '0-7': { d: 2, i: 14 } } } };
    const b = { reflejos: { x: { n: 5, ok: 2, d: 3, ms: 1200 } }, entrenar: { eco: 3, hist: [...base.entrenar.hist, { d: 3, que: 'pulso', pct: 70 }] }, formas: { t: { '0-7': { d: 3, i: 1 } } } };
    const f = fusionar(base, a, b) as typeof a;
    expect(f.reflejos.x).toMatchObject({ n: 7, ok: 4, d: 3 });
    expect(f.entrenar.hist.map((x) => x.d)).toEqual([1, 2, 3]);
    expect(f.entrenar).toMatchObject({ eco: 2, chequeos: [{ d: 2, eco: 60 }] });
    // en el otro equipo falló después: vuelve a un día, no se queda con la espera larga
    expect(f.formas.t['0-7']).toEqual({ d: 3, i: 1 });
    for (const k of Object.keys(f)) expect(sanitizeKey(k, f[k as keyof typeof f])).toEqual(f[k as keyof typeof f]);
  });
  it('una clave que falta entera no cuenta como borrada', () => {
    expect(fusionar({ flojos: { a: [1] } }, {}, { flojos: { a: [1] } })).toEqual({ flojos: { a: [1] } });
  });
  it('dice qué cambió en palabras', () => {
    expect(enPalabras(['library', 'mastery', 'seen', 'settings'])).toBe('temas, progreso y ajustes');
  });
});
