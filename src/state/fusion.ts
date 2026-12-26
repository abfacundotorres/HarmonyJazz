/**
 * Junta los datos de dos equipos con lo último que tenían en común (`base`): lo que cambió uno solo se toma de ese; lo que cambiaron los
 * dos se combina. Sin base (la primera vez) no se borra nada: se suman las dos partes. Función pura.
 */
export type Datos = Record<string, unknown>;
type Obj = Record<string, unknown>;

/** No viajan: son de cada equipo (o hablan de audios que sólo están en uno). */
export const NO_VIAJA = new Set(['atril', 'editor', 'tomas']);
/** Ajustes que dependen del equipo: parlantes, volumen y pantalla. */
export const AJUSTES_DEL_EQUIPO = ['output', 'volume', 'mixer', 'keepAwake'];

const esObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (!esObj(a) || !esObj(b)) return false;
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => igual(a[k], b[k]));
}

/** Datos que valen enteros (mezclar la mitad de cada uno daría algo que nadie eligió): el campo dice cuál es más nuevo. */
function entero(p: readonly string[]): string | null {
  const [clave, , tercero] = p;
  if (p.length === 1) return ({ month: 'startDay', temaestudio: '', metro: '', solista: '', memoria: '', arreglo: '', earset: '' } as Record<string, string>)[clave] ?? null;
  if (p.length === 2 && clave === 'sesionhoy') return 't';
  if (p.length === 2 && clave === 'concierto' && p[1] === 'ultimo') return 'd';
  if (p.length === 3 && clave === 'formas') return 'd';
  if (p.length === 4 && clave === 'repertorio' && tercero === 'retos') return 'dia';
  if (p.length === 4 && clave === 'meta' && (tercero === 'frio' || tercero === 'donde')) return 'd';
  return null;
}
/** Contadores: lo hecho en cada equipo se suma. */
const suma = (p: readonly string[]) => {
  const campo = p[p.length - 1];
  return (p[0] === 'log' && campo === 'minutes') || ((p[0] === 'ear' || p[0] === 'reflejos') && (campo === 'n' || campo === 'ok')) || (p[0] === 'seen' && campo === 'n');
};
/** El día en que algo empezó: vale el primero. */
// el comienzo de la meta es al revés: el más nuevo es un «volver a empezar» y no se deshace
const elMenor = (p: readonly string[]) => (p[p.length - 1] === 'inicio' && p[0] !== 'meta') || p[2] === 'empezo' || p[2] === 'logros';
/** Números de preferencia (no son marcas): no se toma el mayor. */
const preferencia = (p: readonly string[]) => p[0] === 'settings' || p[0] === 'concierto' || p[0] === 'library' || p[0] === 'phrases' || p[0] === 'entrenar' || p[p.length - 1] === 'semanas' || p[p.length - 1] === 'largo';

const claveDe = (x: unknown, p: readonly string[]): string => {
  if (!esObj(x)) return JSON.stringify(x);
  if (typeof x.id === 'string') return x.id;
  if (p[0] === 'entrenar' && p[1] === 'chequeos') return String(x.d);
  if (p[0] === 'registro') return `${x.day}${x.grave === true ? 'g' : ''}`;
  return JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k]]));
};

export interface OpcionesFusion {
  /** Sin base común: primera vez que se juntan. */
  primera?: boolean;
  /** Id nuevo para la copia cuando los dos equipos editaron el mismo tema o la misma frase. */
  nuevoId?: (prefijo: string) => string;
}
const idAlAzar = (prefijo: string) => `${prefijo}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;

function listas(p: string[], b: unknown[], l: unknown[], r: unknown[], o: OpcionesFusion): unknown[] {
  // compases donde se miró la grilla: es un historial con repetidos, no un conjunto
  if (p[0] === 'caidas') return l.length >= r.length ? l : r;
  const mapa = (xs: unknown[]) => new Map(xs.map((x) => [claveDe(x, p), x]));
  const [mb, ml, mr] = [mapa(b), mapa(l), mapa(r)];
  const out: unknown[] = [];
  const editable = p[0] === 'library' || p[0] === 'phrases';
  for (const k of new Set([...ml.keys(), ...mr.keys()])) {
    const [vb, vl, vr] = [mb.get(k), ml.get(k), mr.get(k)];
    if (editable && esObj(vl) && esObj(vr) && !igual(vl, vr) && !igual(vl, vb) && !igual(vr, vb)) {
      // editado en los dos: quedan las dos versiones
      out.push(vl, { ...vr, id: (o.nuevoId ?? idAlAzar)(k.split(':')[0]), name: `${String(vr.name ?? '')} (otro equipo)` });
      continue;
    }
    const v = p[0] === 'registro' && esObj(vl) && esObj(vr) ? { ...vl, midi: (vl.grave ? Math.min : Math.max)(Number(vl.midi), Number(vr.midi)) } : unir([...p, k], vb, vl, vr, o);
    if (v !== undefined) out.push(v);
  }
  const dia = (x: unknown) => (esObj(x) ? (x.day ?? x.d) : undefined);
  if (out.length && out.every((x) => dia(x) !== undefined)) out.sort((x, y) => (dia(x)! < dia(y)! ? -1 : dia(x)! > dia(y)! ? 1 : 0));
  return out;
}

function unir(p: string[], b: unknown, l: unknown, r: unknown, o: OpcionesFusion): unknown {
  if (igual(l, r)) return l;
  if (igual(l, b)) return r;
  if (igual(r, b)) return l;
  // borrado en uno y cambiado en el otro: se conserva
  if (l === undefined) return r;
  if (r === undefined) return l;
  const mio = o.primera ? r : l; // la primera vez manda lo que ya estaba guardado; después, el equipo que se está usando
  const campo = entero(p);
  if (campo !== null) {
    const [x, y] = [Number((l as Obj)?.[campo]), Number((r as Obj)?.[campo])];
    return campo && x > y ? l : campo && y > x ? r : mio;
  }
  if (Array.isArray(l) && Array.isArray(r)) return listas(p, Array.isArray(b) ? b : [], l, r, o);
  if (esObj(l) && esObj(r)) {
    const base = esObj(b) ? b : {};
    const out: Obj = {};
    for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
      const v = unir([...p, k], base[k], l[k], r[k], o);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (typeof l === 'number' && typeof r === 'number' && !preferencia(p)) {
    if (suma(p) && !o.primera) {
      const antes = typeof b === 'number' ? b : 0;
      return Math.max(l, r, l + r - antes);
    }
    return elMenor(p) ? Math.min(l, r) : Math.max(l, r);
  }
  return mio;
}

/** Junta todas las claves. Una clave que falta entera en un equipo no es un borrado: puede ser que ahí nunca se usó. */
export function fusionar(base: Datos | null, local: Datos, remoto: Datos, o: OpcionesFusion = {}): Datos {
  const out: Datos = {};
  for (const k of new Set([...Object.keys(remoto), ...Object.keys(local)])) {
    const v = local[k] === undefined ? remoto[k] : remoto[k] === undefined ? local[k] : unir([k], base?.[k], local[k], remoto[k], { ...o, primera: base === null });
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Lo que viaja: sin las claves ni los ajustes propios de cada equipo. */
export function viajeros(datos: Datos): Datos {
  const out: Datos = {};
  for (const [k, v] of Object.entries(datos)) {
    if (NO_VIAJA.has(k)) continue;
    out[k] = k === 'settings' && esObj(v) ? Object.fromEntries(Object.entries(v).filter(([c]) => !AJUSTES_DEL_EQUIPO.includes(c))) : v;
  }
  return out;
}

/** Las claves que cambian de una versión a la otra. */
export const cambiadas = (antes: Datos, ahora: Datos): string[] => Object.keys(ahora).filter((k) => !igual(antes[k], ahora[k]));
