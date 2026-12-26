/**
 * Validación de los datos guardados. Lo que está en el navegador puede venir de una versión anterior, de una copia
 * de seguridad ajena o estar dañado: nada de eso debe dejar la app en blanco. Cada validador devuelve el dato limpio
 * (con sólo lo válido) o null si no sirve y hay que descartarlo.
 */
import { MAX_CHEQUEOS, MAX_TANDAS, PRUEBAS } from '../content/entrenar';
import { SOLISTA_IDS } from '../transcribe/solista';
import { SORDINA_IDS } from '../pitch/sordina';
import { FOCI } from '../content/focus';
import { cleanCustom } from '../audio/metroVoices';
import { cleanMixer } from '../audio/mixer';
import { isMemoriaModo } from '../content/memoria';
import type { Donde, Item } from '../content/meta';
import { PASOS } from '../content/repertorio';
import { MAX_CAIDAS } from '../content/partes';
import { MAX_ITEMS_SESION } from '../content/sesion';
import { MAX_FRASES_TEMA } from '../content/frasesTema';
import { CONCIERTO_VACIO, MAX_TEMAS_CONCIERTO, PAUSAS, type TemaConcierto, VUELTAS_INICIAL, VUELTAS_TEMA } from '../content/concierto';
import { BPM } from '../content/repertorio';
import { MAX_DIAS } from '../content/semana';
import { LARGOS_SESION, MAX_NOTA, MAX_TEMAS_META, MAX_TEXTO_VERSION, MAX_VERSIONES, SEMANAS } from '../content/meta';
import { CONCERT_KEYS } from '../theory/chart';
import { VOLUME } from './volume';
import { THEME_IDS } from '../ui/themes';

export type Sanitizer = (raw: unknown) => unknown;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' ? v.slice(0, max) : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Sólo quedan los campos válidos; los demás los completan los valores por defecto. */
export const sanitizeSettings: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = {};
  const set = (k: string, v: unknown) => v !== undefined && (out[k] = v);
  set('view', oneOf(raw.view, ['Bb', 'C'] as const));
  set('register', oneOf(raw.register, ['pedal', 'grave', 'medio', 'agudo'] as const));
  set('swing', num(raw.swing, 0.5, 0.72));
  set('focusLesson', str(raw.focusLesson, 40));
  set('volume', num(raw.volume, VOLUME.min, VOLUME.max));
  if (raw.mixer !== undefined) set('mixer', cleanMixer(raw.mixer));
  set('output', oneOf(raw.output, ['auto', 'phone', 'normal'] as const));
  set('bass', oneOf(raw.bass, ['fluid', 'vsco', 'vscoc', 'dedos', 'pua', 'rubner'] as const));
  set('piano', oneOf(raw.piano, ['salamander', 'rhodes', 'dx', 'egrand', 'bright', 'jrhodes', 'cola6'] as const));
  set('drums', oneOf(raw.drums, ['natural', 'seco', 'calido', 'escobillas', 'virtuosity'] as const));
  set('earVoz', oneOf(raw.earVoz === 'mixto' ? 'trompeta' : raw.earVoz, ['piano', 'trompeta', 'contrabajo'] as const));
  set('chordStyle', oneOf(raw.chordStyle, ['ireal', 'full'] as const));
  set('theme', oneOf(raw.theme, THEME_IDS));
  set('a4', num(raw.a4, 415, 466));
  set('sordina', oneOf(raw.sordina, SORDINA_IDS));
  set('keepAwake', typeof raw.keepAwake === 'boolean' ? raw.keepAwake : undefined);
  set('autoAtril', typeof raw.autoAtril === 'boolean' ? raw.autoAtril : undefined);
  return out;
};

export const sanitizeLog: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, { done: string[]; minutes: number }> = {};
  for (const [day, v] of Object.entries(raw).slice(-800)) {
    if (!DAY.test(day) || !isObj(v)) continue;
    const done = Array.isArray(v.done) ? v.done.filter((d): d is string => typeof d === 'string').map((d) => d.slice(0, 40)).slice(0, 30) : [];
    out[day] = { done, minutes: num(v.minutes, 0, 1440) ?? 0 };
  }
  return out;
};

export const sanitizeMastery: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, Record<string, number>> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 3000)) {
    if (id.length > 80 || !isObj(v)) continue;
    const keys: Record<string, number> = {};
    for (const [k, t] of Object.entries(v).slice(0, 40)) {
      const n = num(t, 0, 600);
      if (n !== undefined && k.length <= 12) keys[k] = n;
    }
    out[id] = keys;
  }
  return out;
};

/** Cuándo se marcó cada ejercicio y tonalidad (para el repaso espaciado). */
export const sanitizeSeen: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, Record<string, { d: number; n: number }>> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 3000)) {
    if (id.length > 80 || !isObj(v)) continue;
    const keys: Record<string, { d: number; n: number }> = {};
    for (const [k, e] of Object.entries(v).slice(0, 40)) {
      if (k.length > 12 || !isObj(e)) continue;
      const d = num(e.d, 0, 100000);
      const n = num(e.n, 1, 1000);
      if (d !== undefined && n !== undefined) keys[k] = { d: Math.round(d), n: Math.round(n) };
    }
    if (Object.keys(keys).length) out[id] = keys;
  }
  return out;
};

/** El plan del mes (focos elegidos). */
export const sanitizeMonth: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = {};
  const m = str(raw.month, 7);
  if (m && /^\d{4}-\d{2}$/.test(m)) out.month = m;
  const ids = new Set(FOCI.map((f) => f.id));
  if (typeof raw.tech === 'string' && ids.has(raw.tech)) out.tech = raw.tech;
  if (typeof raw.lang === 'string' && ids.has(raw.lang)) out.lang = raw.lang;
  const rep = str(raw.rep, 80);
  if (rep !== undefined) out.rep = rep;
  const day = num(raw.startDay, 0, 100000);
  if (day !== undefined) out.startDay = Math.round(day);
  const ajuste = num(raw.ajuste, -50, 50);
  if (ajuste !== undefined && Math.round(ajuste) !== 0) out.ajuste = Math.round(ajuste);
  const nivel = num(raw.nivel, 1, 6);
  if (nivel !== undefined) out.nivel = Math.round(nivel);
  return out;
};

/** Listas de objetos (temas, frases): se descarta lo que no sea objeto; cada elemento se valida después al usarlo. */
const listOf = (field: string, max: number): Sanitizer => (raw) => {
  if (!isObj(raw) || !Array.isArray(raw[field])) return null;
  return { [field]: (raw[field] as unknown[]).filter(isObj).slice(0, max) };
};
export const sanitizeLibrary = listOf('tunes', 600);
export const sanitizePhrases = listOf('phrases', 400);

export const sanitizeAtril: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const size = num(raw.size, 1.2, 5);
  return { ...(size === undefined ? {} : { size }), ...(raw.tira === true ? { tira: true } : {}) };
};

export const sanitizeSolista: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = {};
  const inst = oneOf(raw.inst, SOLISTA_IDS);
  if (inst !== undefined) out.inst = inst;
  if (typeof raw.decae === 'boolean') out.decae = raw.decae;
  return out;
};

export const sanitizeMemoria: Sanitizer = (raw) => (isObj(raw) ? (isMemoriaModo(raw.modo) ? { modo: raw.modo } : {}) : null);

/** Compases flojos por tema: ids con compases enteros de 0 a 255, ordenados y sin repetir; los vacíos se descartan. */
export const sanitizeFlojos: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, number[]> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 500)) {
    if (!Array.isArray(v)) continue;
    const l = [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 255))].sort((a, b) => a - b);
    if (l.length) out[id] = l;
  }
  return out;
};

export const sanitizeEditor: Sanitizer = (raw) => (isObj(raw) ? (typeof raw.auto === 'boolean' ? { auto: raw.auto } : {}) : null);

export const sanitizeMetro: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = {};
  const set = (k: string, v: unknown) => v !== undefined && (out[k] = v);
  set('tempo', num(raw.tempo, 20, 320));
  set('beats', num(raw.beats, 1, 12));
  set('sub', [1, 2, 3, 4, 5, 6, 7].includes(raw.sub as number) ? raw.sub : undefined);
  set('sound', oneOf(raw.sound, ['wood', 'click', 'hat', 'cowbell', 'real', 'custom'] as const));
  for (const k of ['accent', 'backbeat', 'silenceOn', 'rampOn'] as const) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  for (const k of ['play', 'mute', 'step', 'every'] as const) set(k, num(raw[k], 1, 64));
  set('max', num(raw.max, 20, 320));
  if (isObj(raw.custom)) out.custom = cleanCustom(raw.custom);
  return out;
};

/** Notas largas guardadas: una por fila, con el día, la nota (concierto), la dispersión y el desvío en cents. */
export const sanitizeLongNotes: Sanitizer = (raw) => {
  if (!isObj(raw) || !Array.isArray(raw.rows)) return null;
  const out: { day: string; midi: number; secs: number; spread: number; offset: number }[] = [];
  for (const r of raw.rows.slice(-600)) {
    if (!isObj(r) || typeof r.day !== 'string' || !DAY.test(r.day)) continue;
    const midi = num(r.midi, 24, 108), secs = num(r.secs, 0, 600), spread = num(r.spread, 0, 100), offset = num(r.offset, -100, 100);
    if (midi === undefined || secs === undefined || spread === undefined || offset === undefined) continue;
    out.push({ day: r.day, midi: Math.round(midi), secs, spread, offset });
  }
  return { rows: out };
};

/** Registro de técnica: la nota más aguda (y la más grave, con `grave`) limpia de cada día (número de día y MIDI en concierto). */
export const sanitizeRegistro: Sanitizer = (raw) => {
  if (!isObj(raw) || !Array.isArray(raw.rows)) return null;
  const out: { day: number; midi: number; grave?: true }[] = [];
  for (const r of raw.rows.slice(-400)) {
    if (!isObj(r)) continue;
    const grave = r.grave === true;
    const day = num(r.day, 0, 200000), midi = num(r.midi, grave ? 20 : 40, 110);
    if (day === undefined || midi === undefined) continue;
    out.push({ day: Math.round(day), midi: Math.round(midi), ...(grave ? { grave: true as const } : {}) });
  }
  return { rows: out };
};

/** Aciertos del entrenamiento del oído: por ítem, respuestas, aciertos y último día. */
export const sanitizeEar: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, { n: number; ok: number; d: number }> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 400)) {
    if (id.length > 30 || !isObj(v)) continue;
    const n = num(v.n, 0, 1e6);
    const ok = num(v.ok, 0, 1e6);
    const d = num(v.d, 0, 1e6);
    if (n !== undefined && ok !== undefined && d !== undefined) out[id] = { n: Math.round(n), ok: Math.min(Math.round(ok), Math.round(n)), d: Math.round(d) };
  }
  return out;
};

/** Reflejos: como el oído, más la demora media en ms. */
export const sanitizeReflejos: Sanitizer = (raw) => {
  const base = sanitizeEar(raw) as Record<string, object> | null;
  return base && Object.fromEntries(Object.entries(base).map(([id, v]) => [id, { ...v, ms: Math.round(num(((raw as Record<string, unknown>)[id] as Record<string, unknown>).ms, 0, 600000) ?? 0) }]));
};
/** Entrenar: niveles, tandas y chequeos. */
export const sanitizeEntrenar: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = {};
  const [eco, lectura] = [num(raw.eco, 1, 5), num(raw.lectura, 1, 4)];
  if (eco !== undefined) out.eco = Math.round(eco);
  if (lectura !== undefined) out.lectura = Math.round(lectura);
  const que = PRUEBAS.map(([p]) => p);
  const lista = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(-max).filter(isObj) : []);
  const hist = lista(raw.hist, MAX_TANDAS).flatMap((r) => {
    const [d, pct, n, q] = [num(r.d, 0, 1e6), num(r.pct, 0, 100), num(r.n, 1, 9), oneOf(r.que, que)];
    return d === undefined || pct === undefined || !q ? [] : [{ d: Math.round(d), que: q, pct: Math.round(pct), ...(n === undefined ? {} : { n: Math.round(n) }) }];
  });
  if (hist.length) out.hist = hist;
  const chequeos = lista(raw.chequeos, MAX_CHEQUEOS).flatMap((r) => {
    const d = num(r.d, 0, 1e6);
    const v = que.flatMap((p) => { const x = num(r[p], 0, 100); return x === undefined ? [] : [[p, Math.round(x)]]; });
    return d === undefined || !v.length ? [] : [{ d: Math.round(d), ...Object.fromEntries(v) }];
  });
  if (chequeos.length) out.chequeos = chequeos;
  return out;
};
/** Partes de cada tema reconstruidas de memoria: día y espera. */
export const sanitizeFormas: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, Record<string, { d: number; i: number }>> = {};
  for (const [tema, ps] of Object.entries(raw).slice(0, 600)) {
    if (tema.length > 60 || !isObj(ps)) continue;
    const l = Object.entries(ps).slice(0, 64).flatMap(([k, v]) => {
      const [d, i] = isObj(v) ? [num(v.d, 0, 1e6), num(v.i, 1, 365)] : [];
      return !/^\d{1,3}-\d{1,3}$/.test(k) || d === undefined || i === undefined ? [] : [[k, { d: Math.round(d), i: Math.round(i) }] as const];
    });
    if (l.length) out[tema] = Object.fromEntries(l);
  }
  return out;
};

/** Ajustes de la pantalla Oído (qué ejercicio y con qué opciones). */
export const sanitizeEarSet: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = {};
  const set = (k: string, v: unknown) => v !== undefined && (out[k] = v);
  set('kind', oneOf(raw.kind, ['int', 'chord', 'prog', 'pat', 'dict', 'gt', 'mod', 'sig', 'rit', 'sep', 'inv', 'baj'] as const));
  set('intMode', oneOf(raw.intMode, ['asc', 'desc', 'harm', 'mix'] as const));
  set('chSet', oneOf(raw.chSet, ['triads', 'sevenths'] as const));
  set('chMode', oneOf(raw.chMode, ['arp', 'block', 'mix'] as const));
  return out;
};

/** Focos del mes ya trabajados (para el camino sugerido). */
export const sanitizeCamino: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const done = Array.isArray(raw.done) ? [...new Set(raw.done.filter((d): d is string => typeof d === 'string' && d.length <= 40))].slice(0, 100) : [];
  return { done };
};

/** Currícula: materias aprobadas, la que está en curso y los criterios de cierre tildados. */
export const sanitizeCurricula: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const ints = (v: unknown, lo: number, hi: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi))] : []);
  const checks: Record<string, number[]> = {};
  if (isObj(raw.checks)) for (const [k, v] of Object.entries(raw.checks).slice(0, 36)) if (/^\d{1,2}$/.test(k) && Number(k) >= 1 && Number(k) <= 36) checks[k] = ints(v, 0, 11);
  const actual = typeof raw.actual === 'number' && Number.isInteger(raw.actual) && raw.actual >= 1 && raw.actual <= 36 ? raw.actual : null;
  return { aprobadas: ints(raw.aprobadas, 1, 36), actual, checks };
};

/** El tema que se está estudiando ahora (su identificador; el nombre sale de la lista de temas, que puede cambiar) y el patrón elegido para tocar encima. */
export const sanitizeTemaEstudio: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  const patron = typeof raw.patron === 'string' && /^[a-z0-9]{1,20}$/.test(raw.patron) ? raw.patron : undefined;
  return { ...(id ? { id } : {}), ...(patron ? { patron } : {}) };
};

/** Mi repertorio: por tema, pasos logrados, último día que se tocó y día en que se empezó. */
export const sanitizeRepertorio: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, { hechos: number[]; ultimo: number; inicio: number; detalle?: Record<number, { bpm?: number; keys: string[] }>; retos?: Record<string, { dia: number; bpm?: number; key?: string }> }> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 300)) {
    if (id.length > 80 || !isObj(v)) continue;
    const hechos = Array.isArray(v.hechos) ? [...new Set(v.hechos.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 6))].sort((a, b) => a - b) : [];
    const detalle: Record<number, { bpm?: number; keys: string[] }> = {};
    if (isObj(v.detalle)) {
      for (const [k, d] of Object.entries(v.detalle)) {
        const paso = Number(k);
        if (!Number.isInteger(paso) || paso < 0 || paso > 6 || !isObj(d)) continue;
        const bpm = num(d.bpm, BPM.min, BPM.max);
        const keys = Array.isArray(d.keys) ? CONCERT_KEYS.filter((c) => (d.keys as unknown[]).includes(c)) : [];
        if (bpm !== undefined || keys.length) detalle[paso] = { ...(bpm !== undefined ? { bpm: Math.round(bpm) } : {}), keys };
      }
    }
    const retos: Record<string, { dia: number; bpm?: number; key?: string }> = {};
    if (isObj(v.retos)) {
      for (const [k, r] of Object.entries(v.retos).slice(0, 40)) {
        if (!/^[a-z0-9]{1,20}$/.test(k) || !isObj(r)) continue;
        const dia = num(r.dia, 0, 100000);
        if (dia === undefined) continue;
        const bpm = num(r.bpm, BPM.min, BPM.max);
        const key = oneOf(r.key, CONCERT_KEYS);
        retos[k] = { dia: Math.floor(dia), ...(bpm !== undefined ? { bpm: Math.round(bpm) } : {}), ...(key ? { key } : {}) };
      }
    }
    out[id] = { hechos, ultimo: Math.round(num(v.ultimo, 0, 100000) ?? 0), inicio: Math.round(num(v.inicio, 0, 100000) ?? 0), ...(Object.keys(detalle).length ? { detalle } : {}), ...(Object.keys(retos).length ? { retos } : {}) };
  }
  return out;
};

const TIPOS_ITEM: ReadonlySet<string> = new Set<Item['tipo']>(['forma', 'concierto', 'escuchar', 'primera', 'mental', 'oido', 'entrenar', 'calentar', 'frio', 'cargar', 'flojos', 'paso', 'solo', 'set', 'grabar']);
/** La sesión guiada: si algo no cierra, se descarta entera (se arma otra con un toque). */
export const sanitizeSesion: Sanitizer = (raw) => {
  const s = isObj(raw) ? raw.sesion : undefined;
  if (!isObj(s) || !Array.isArray(s.items)) return {};
  const dia = num(s.dia, 0, 100000);
  const t = num(s.t, 0, 1e14);
  const largo = LARGOS_SESION.find((l) => l === s.largo);
  const texto = (x: unknown, max: number) => (typeof x === 'string' && x && x.length <= max ? x : undefined);
  const items = s.items.slice(0, MAX_ITEMS_SESION).map((x): Item | null => {
    if (!isObj(x) || typeof x.tipo !== 'string' || !TIPOS_ITEM.has(x.tipo)) return null;
    const titulo = texto(x.titulo, 300);
    const que = texto(x.que, 1500);
    if (!titulo || !que) return null;
    const href = texto(x.href, 2000);
    const actual = texto(x.actual, 80);
    const tema = texto(x.tema, 80);
    const paso = typeof x.paso === 'number' && PASOS[x.paso] ? x.paso : undefined;
    return { tipo: x.tipo as Item['tipo'], titulo, que, ...(href?.startsWith('#/') ? { href } : {}), ...(actual ? { actual } : {}), ...(tema ? { tema } : {}), ...(paso !== undefined ? { paso } : {}) };
  });
  const i = num(s.i, 0, items.length);
  if (dia === undefined || t === undefined || i === undefined || !largo || !items.length || items.includes(null)) return {};
  return { sesion: { dia: Math.floor(dia), t, items, i: Math.floor(i), largo, ...(s.pausa === true ? { pausa: true } : {}) } };
};

/** Compases donde hubo que mirar la grilla, por tema. */
export const sanitizeCaidas: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, number[]> = {};
  for (const [id, l] of Object.entries(raw).slice(0, 500)) {
    if (id.length > 80 || !Array.isArray(l)) continue;
    const c = l.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < 2000).slice(-MAX_CAIDAS);
    if (c.length) out[id] = c;
  }
  return out;
};

/** Play-along: intro y final. */
export const sanitizeArreglo: Sanitizer = (raw) => (isObj(raw) ? { ...(raw.intro === true ? { intro: true } : {}), ...(raw.final === true ? { final: true } : {}) } : null);

/** Las frases elegidas para cada tema (ids). */
export const sanitizeFrasesTema: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, string[]> = {};
  for (const [id, l] of Object.entries(raw).slice(0, 500)) {
    if (id.length > 80 || !Array.isArray(l)) continue;
    const ids = [...new Set(l.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 80))].slice(0, MAX_FRASES_TEMA);
    if (ids.length) out[id] = ids;
  }
  return out;
};

/** Modo concierto: lista de temas (sin repetir), pausa, si graba y el último. */
export const sanitizeConcierto: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const temas = new Map<string, TemaConcierto>();
  for (const t of Array.isArray(raw.temas) ? raw.temas : []) {
    if (!isObj(t) || temas.size >= MAX_TEMAS_CONCIERTO) continue;
    const id = str(t.id, 80);
    if (!id) continue;
    const bpm = num(t.bpm, 40, 320);
    temas.set(id, { id, vueltas: Math.round(num(t.vueltas, VUELTAS_TEMA.min, VUELTAS_TEMA.max) ?? VUELTAS_INICIAL), ...(bpm !== undefined ? { bpm: Math.round(bpm) } : {}) });
  }
  const u = isObj(raw.ultimo) ? [num(raw.ultimo.d, 0, 100000), num(raw.ultimo.n, 0, MAX_TEMAS_CONCIERTO), num(raw.ultimo.c, 0, MAX_TEMAS_CONCIERTO)] : [];
  const [d, n, c] = u;
  return {
    temas: [...temas.values()], pausa: PAUSAS.find((p) => p === raw.pausa) ?? CONCIERTO_VACIO.pausa, grabar: raw.grabar !== false, ...(raw.arreglo === false ? { arreglo: false } : {}), ...(raw.silencios === true ? { silencios: true } : {}), ...(raw.otroTono === true ? { otroTono: true } : {}),
    ...(d !== undefined && n !== undefined && c !== undefined ? { ultimo: { d, n, c } } : {}),
  };
};

/** Días de las tomas para comparar de cada tema. */
export const sanitizeTomas: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, { primera?: number; ahora?: number }> = {};
  for (const [id, t] of Object.entries(raw).slice(0, 300)) {
    if (id.length > 80 || !isObj(t)) continue;
    const primera = num(t.primera, 0, 100000);
    const ahora = num(t.ahora, 0, 100000);
    if (primera !== undefined || ahora !== undefined) out[id] = { ...(primera !== undefined ? { primera: Math.floor(primera) } : {}), ...(ahora !== undefined ? { ahora: Math.floor(ahora) } : {}) };
  }
  return out;
};

/** Mi meta: títulos, plazo, última sesión y repasos en frío. Sin lista o sin día de inicio válidos, no hay meta. */
export const sanitizeMeta: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const m = raw.meta;
  if (!isObj(m) || !Array.isArray(m.temas)) return {};
  const inicio = num(m.inicio, 0, 100000);
  if (inicio === undefined) return {};
  const temas = [...new Set(m.temas.flatMap((t) => (typeof t === 'string' && t.trim() ? [t.trim().slice(0, 80)] : [])))].slice(0, MAX_TEMAS_META);
  const frio: Record<string, { d: number; i: number }> = {};
  if (isObj(m.frio)) {
    for (const [id, f] of Object.entries(m.frio).slice(0, 300)) {
      if (id.length > 80 || !isObj(f)) continue;
      const d = num(f.d, 0, 100000);
      const i = num(f.i, 1, 60);
      if (d !== undefined && i !== undefined) frio[id] = { d: Math.floor(d), i: Math.round(i) };
    }
  }
  const escucha: Record<string, { v: string[]; d: number[] }> = {};
  if (isObj(m.escucha)) {
    for (const [t, e] of Object.entries(m.escucha).slice(0, 100)) {
      if (t.length > 80 || !isObj(e)) continue;
      const v = Array.isArray(e.v) ? e.v.flatMap((x) => (typeof x === 'string' && x.trim() ? [x.trim().slice(0, MAX_TEXTO_VERSION)] : [])).slice(0, MAX_VERSIONES) : [];
      const d = Array.isArray(e.d) ? e.d.flatMap((x) => num(x, 0, 100000) ?? []).map(Math.floor).slice(-30) : [];
      if (v.length || d.length) escucha[t] = { v: [...new Set(v)], d: [...new Set(d)] };
    }
  }
  const empezo: Record<string, number> = {};
  if (isObj(m.empezo)) {
    for (const [t, x] of Object.entries(m.empezo).slice(0, 100)) {
      const d = num(x, 0, 100000);
      if (t.length <= 80 && d !== undefined) empezo[t] = Math.floor(d);
    }
  }
  const donde: Record<string, Donde> = {};
  if (isObj(m.donde)) {
    for (const [id, x] of Object.entries(m.donde).slice(0, 300)) {
      if (id.length > 80 || !isObj(x)) continue;
      const d = num(x.d, 0, 100000);
      const bpm = num(x.bpm, BPM.min, BPM.max);
      const p = typeof x.p === 'number' && PASOS[x.p] ? x.p : undefined;
      const nota = typeof x.nota === 'string' && x.nota.trim() ? x.nota.slice(0, MAX_NOTA) : undefined;
      if (d !== undefined && (nota || (bpm && p !== undefined))) donde[id] = { d: Math.floor(d), ...(bpm && p !== undefined ? { p, bpm: Math.round(bpm) } : {}), ...(nota ? { nota } : {}) };
    }
  }
  const dias = Array.isArray(m.dias) ? [...new Set(m.dias.flatMap((x) => num(x, 0, 100000) ?? []).map(Math.floor))].sort((a, b) => a - b).slice(-MAX_DIAS) : [];
  let logros: Record<string, Record<number, number>> | undefined;
  if (isObj(m.logros)) {
    logros = {};
    for (const [id, l] of Object.entries(m.logros).slice(0, 300)) {
      if (id.length > 80 || !isObj(l)) continue;
      logros[id] = Object.fromEntries(PASOS.flatMap((_, i) => { const d = num(l[i], 0, 100000); return d === undefined ? [] : [[i, Math.floor(d)]]; }));
    }
  }
  const tardo: Record<string, number> = {};
  if (isObj(m.tardo)) {
    for (const [id, x] of Object.entries(m.tardo).slice(0, 300)) {
      const d = num(x, 1, 5000);
      if (id.length <= 80 && d !== undefined) tardo[id] = Math.round(d);
    }
  }
  const revision = num(m.revision, 0, 100000);
  const concierto = num(m.concierto, 0, MAX_TEMAS_META);
  const sesion = num(m.sesion, 0, 100000);
  const largo = LARGOS_SESION.find((l) => l === m.largo);
  return {
    meta: {
      temas, inicio: Math.floor(inicio), semanas: Math.round(num(m.semanas, SEMANAS.min, SEMANAS.max) ?? 12), frio,
      ...(sesion !== undefined ? { sesion: Math.floor(sesion) } : {}), ...(largo ? { largo } : {}), ...(concierto !== undefined ? { concierto: Math.floor(concierto) } : {}),
      ...(Object.keys(escucha).length ? { escucha } : {}), ...(Object.keys(empezo).length ? { empezo } : {}), ...(Object.keys(donde).length ? { donde } : {}),
      ...(dias.length ? { dias } : {}), ...(logros ? { logros } : {}), ...(Object.keys(tardo).length ? { tardo } : {}), ...(revision !== undefined ? { revision: Math.floor(revision) } : {}),
    },
  };
};

/** Retos de solo logrados: id del reto → día en que se logró. */
export const sanitizeRetosSolo: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 40)) {
    const d = num(v, 0, 100000);
    if (/^[a-z0-9]{1,20}$/.test(id) && d !== undefined) out[id] = Math.floor(d);
  }
  return out;
};

const CAMPOS_REGISTRO = ['n', 'g', 'f', 'e', 'c', 's', 'a', 'r', 'p'] as const;

/** Historial de tomas: por tema, hasta 12 registros de números cortos. */
export const sanitizeSolos: Sanitizer = (raw) => {
  if (!isObj(raw)) return null;
  const out: Record<string, Record<string, number>[]> = {};
  for (const [id, v] of Object.entries(raw).slice(0, 300)) {
    if (id.length > 80 || !Array.isArray(v)) continue;
    const lista: Record<string, number>[] = [];
    for (const r of v.slice(-12)) {
      if (!isObj(r)) continue;
      const d = num(r.d, 0, 100000);
      if (d === undefined) continue;
      const reg: Record<string, number> = { d: Math.floor(d) };
      for (const k of CAMPOS_REGISTRO) reg[k] = Math.round(num(r[k], 0, 10000) ?? 0);
      lista.push(reg);
    }
    if (lista.length) out[id] = lista;
  }
  return out;
};

export const SANITIZERS: Record<string, Sanitizer> = {
  settings: sanitizeSettings,
  log: sanitizeLog,
  mastery: sanitizeMastery,
  seen: sanitizeSeen,
  month: sanitizeMonth,
  library: sanitizeLibrary,
  phrases: sanitizePhrases,
  atril: sanitizeAtril,
  solista: sanitizeSolista,
  memoria: sanitizeMemoria,
  flojos: sanitizeFlojos,
  editor: sanitizeEditor,
  metro: sanitizeMetro,
  longnotes: sanitizeLongNotes,
  registro: sanitizeRegistro,
  ear: sanitizeEar,
  earset: sanitizeEarSet,
  reflejos: sanitizeReflejos,
  entrenar: sanitizeEntrenar,
  formas: sanitizeFormas,
  camino: sanitizeCamino,
  curricula: sanitizeCurricula,
  repertorio: sanitizeRepertorio,
  temaestudio: sanitizeTemaEstudio,
  retossolo: sanitizeRetosSolo,
  meta: sanitizeMeta,
  tomas: sanitizeTomas,
  concierto: sanitizeConcierto,
  arreglo: sanitizeArreglo,
  frasestema: sanitizeFrasesTema,
  sesionhoy: sanitizeSesion,
  caidas: sanitizeCaidas,
  solos: sanitizeSolos,
};

/**
 * Dato limpio de una clave (sin el prefijo), o null si hay que descartarlo. Las claves que no se conocen pasan sin
 * cambios mientras sean datos simples.
 */
export function sanitizeKey(key: string, raw: unknown): unknown {
  const s = SANITIZERS[key];
  if (s) {
    try {
      return s(raw);
    } catch {
      return null;
    }
  }
  return raw === undefined ? null : raw;
}
