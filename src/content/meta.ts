/**
 * Mi meta: una lista corta de temas para tocar de memoria en unas semanas. De ahí sale la sesión de hoy, según cuánto tiempo hay: qué
 * repasar en frío (sin mirar la grilla, con intervalos que se alargan cuando sale y vuelven a empezar cuando no), el paso que sigue del tema
 * que se está aprendiendo y, con más tiempo, un reto de solo y una toma. Núcleo puro; la pantalla está en `ui/components/MetaSesion.tsx`.
 */
import { idEnMisTemas, normalizarTitulo, TEMAS_ESTUDIO } from './estudio';
import { PASOS, siguientePaso, type Repertorio } from './repertorio';

export const LARGOS_SESION = [10, 20, 40, 60] as const;
export type LargoSesion = (typeof LARGOS_SESION)[number];

export interface Meta {
  /** Títulos, en el orden en que se aprenden. */
  temas: string[];
  /** Día en que empezó y cuántas semanas dura. */
  inicio: number;
  semanas: number;
  /** Último día en que se abrió algo de la sesión. */
  sesion?: number;
  largo?: LargoSesion;
  /** Repaso en frío por tema (id): día de la última prueba y cuántos días esperar hasta la próxima. */
  frio: Record<string, { d: number; i: number }>;
}
export const MAX_TEMAS_META = 20;
export const SEMANAS = { min: 1, max: 52 };

/**
 * Lista de arranque: ocho standards muy tocados. El orden es criterio propio: primero una forma corta, después alternando baladas y temas a
 * tempo, y al final los que cambian más de tonalidad.
 */
export const TEMAS_INICIALES = [
  'My Ideal', 'There Will Never Be Another You', 'Misty', 'Oleo', 'Everything Happens to Me', 'All the Things You Are', 'My One and Only Love', 'Body and Soul',
];

export const metaNueva = (dia: number, temas: readonly string[] = TEMAS_INICIALES): Meta => ({ temas: [...temas], inicio: dia, semanas: 12, frio: {} });

type Tema = { id: string; name: string };
/** Id en Mis temas de un título de la meta (con los otros nombres del tema, si se conocen), o null si no está cargado. */
export function idDeTitulo(titulo: string, tunes: readonly Tema[]): string | null {
  const clave = normalizarTitulo(titulo);
  const conocido = TEMAS_ESTUDIO.find((t) => normalizarTitulo(t.titulo) === clave);
  return conocido ? idEnMisTemas(conocido, tunes) : (tunes.find((t) => normalizarTitulo(t.name) === clave)?.id ?? null);
}

const P = Object.fromEntries(PASOS.map((p, i) => [p.id, i])) as Record<string, number>;
/** «De memoria»: la melodía y la forma completa sin mirar. */
export const sabido = (rep: Repertorio, id: string | null) => !!id && [P.melodia, P.improvisar, P.memoria].every((p) => rep[id]?.hechos.includes(p));

export interface EstadoMeta {
  temas: { titulo: string; id: string | null; sabido: boolean }[];
  sabidos: number;
  /** El que se aprende ahora: el primero de la lista que todavía no se sabe. */
  actual: { titulo: string; id: string | null } | null;
  diasQuedan: number;
  /** Días por cada tema que falta (null si no falta ninguno). */
  porTema: number | null;
  /** Cuántos entran en lo que queda a `RITMO_MINIMO` días cada uno. */
  alcanzan: number;
}
/** Con menos días que éstos por tema no se llega a asentar la memoria: conviene cerrar menos temas. */
export const RITMO_MINIMO = 6;

export function estadoMeta(m: Meta, rep: Repertorio, tunes: readonly Tema[], hoy: number): EstadoMeta {
  const temas = m.temas.map((titulo) => {
    const id = idDeTitulo(titulo, tunes);
    return { titulo, id, sabido: sabido(rep, id) };
  });
  const faltan = temas.filter((t) => !t.sabido);
  const diasQuedan = Math.max(0, m.inicio + m.semanas * 7 - hoy);
  return {
    temas,
    sabidos: temas.length - faltan.length,
    actual: faltan[0] ?? null,
    diasQuedan,
    porTema: faltan.length ? Math.floor(diasQuedan / faltan.length) : null,
    alcanzan: Math.min(faltan.length, Math.floor(diasQuedan / RITMO_MINIMO)),
  };
}

// ---------- repaso en frío ----------

/** Días de espera entre pruebas en frío mientras va saliendo. */
export const ESPERAS = [1, 3, 7, 14, 30];

/** Anota una prueba en frío: si salió, la próxima se aleja; si no, vuelve mañana. */
export function anotarFrio(m: Meta, id: string, salio: boolean, dia: number): Meta {
  const antes = m.frio[id]?.i ?? 0;
  const i = salio ? (ESPERAS.find((e) => e > antes) ?? ESPERAS[ESPERAS.length - 1]) : ESPERAS[0];
  return { ...m, sesion: dia, frio: { ...m.frio, [id]: { d: dia, i } } };
}

/** Temas de la meta que toca probar en frío, el más atrasado primero. Cuentan desde que se sabe la forma y nunca el mismo día en que se tocaron por primera vez. */
export function paraFrio(m: Meta, rep: Repertorio, tunes: readonly Tema[], hoy: number): Tema[] {
  return m.temas
    .flatMap((titulo) => {
      const id = idDeTitulo(titulo, tunes);
      if (!id || !rep[id]?.hechos.includes(P.forma)) return [];
      const f = m.frio[id];
      const vence = f ? f.d + f.i : rep[id].ultimo + 1;
      return vence <= hoy ? [{ id, name: titulo, atraso: hoy - vence }] : [];
    })
    .sort((a, b) => b.atraso - a.atraso)
    .map(({ id, name }) => ({ id, name }));
}

// ---------- la sesión ----------

export interface Item {
  tipo: 'calentar' | 'frio' | 'cargar' | 'flojos' | 'paso' | 'solo' | 'set' | 'grabar';
  titulo: string;
  que: string;
  href: string;
  /** Tema (id de Mis temas) sobre el que es. */
  tema?: string;
  /** Paso de la escalera que se puede dar por logrado. */
  paso?: number;
}

const tocar = (id: string, extra: string) => `#/playalong?p=${encodeURIComponent(id)}${extra}`;

/** Qué hacer en cada paso, pensado para que quede en la memoria, y con qué se abre el Play-along. */
const COMO: Record<string, { que: string; extra: string }> = {
  forma: { que: 'Escuchá una versión que te guste siguiendo la grilla. Después decí en voz alta dónde empieza cada parte y cuántos compases tiene, sólo con los comienzos a la vista.', extra: '&estudio=1&memo=pistas' },
  raices: { que: 'La fundamental de cada acorde, en blancas o redondas. En cada vuelta se ve menos la grilla: si te perdés, seguí y reenganchá en la parte siguiente.', extra: '&estudio=1&memo=gradual' },
  guide: { que: 'La 3.ª o la 7.ª de cada acorde, moviéndote lo menos posible. En cada vuelta se ve menos la grilla.', extra: '&estudio=1&memo=gradual' },
  melodia: { que: 'Una frase por vez: escuchala, cantala y tocala sin leer. Recién cuando sale, sumá la siguiente.', extra: '&memo=off' },
  improvisar: { que: 'Un chorus con una sola idea: tocala, repetila y cambiala. «Motivo y desarrollo» te da una y la comprueba.', extra: '&estudio=1&memo=pistas' },
  memoria: { que: 'Melodía y solo sin grilla, lento. Subí el tempo cuando salga dos veces seguidas.', extra: '&memo=oculto' },
  grabado: { que: 'Melodía, solo y melodía, de un tirón. Escuchala una vez y anotá una sola cosa para mejorar.', extra: '&toma=1&memo=off' },
};

export interface Contexto {
  rep: Repertorio;
  tunes: readonly Tema[];
  flojos: Record<string, number[]>;
  hoy: number;
  largo: LargoSesion;
  /** Retos de solo, en orden. */
  retos: readonly { id: string; titulo: string }[];
}

/** La sesión de hoy: pocas cosas, en orden, y ninguna para elegir. */
export function armarSesion(m: Meta, { rep, tunes, flojos, hoy, largo, retos }: Contexto): Item[] {
  const e = estadoMeta(m, rep, tunes, hoy);
  const out: Item[] = [];
  if (largo >= 20) {
    out.push({ tipo: 'calentar', titulo: 'Calentar', que: 'Notas largas suaves y ligaduras; cerrá bajando a los pedales sin forzar.', href: '#/tecnica' });
  }

  // en frío, antes de tocar otra cosa: recordar es lo que fija el tema
  const hechosHoy = Object.values(m.frio).filter((f) => f.d === hoy).length;
  for (const t of paraFrio(m, rep, tunes, hoy).slice(0, Math.max(0, (largo >= 40 ? 2 : 1) - hechosHoy))) {
    const conMelodia = rep[t.id].hechos.includes(P.melodia);
    out.push({
      tipo: 'frio', tema: t.id, titulo: `En frío: ${t.name}`,
      que: conMelodia ? 'La melodía entera de memoria, sin mirar nada antes. Un solo intento.' : 'La fundamental de cada acorde de memoria, sin mirar nada antes. Un solo intento.',
      href: tocar(t.id, '&memo=oculto'),
    });
  }

  const a = e.actual;
  if (a && !a.id) {
    out.push({ tipo: 'cargar', titulo: `Cargar ${a.titulo}`, que: 'Todavía no está en Mis temas. Buscalo en tu colección o cargá su cifrado; después aparece acá lo que sigue.', href: `#/repertorio?buscar=${encodeURIComponent(a.titulo)}` });
  } else if (a?.id) {
    const av = rep[a.id];
    if (largo >= 20 && flojos[a.id]?.length) {
      out.push({ tipo: 'flojos', tema: a.id, titulo: `Compases flojos de ${a.titulo}`, que: 'Sólo los que marcaste, en loop y lento. Tres veces bien y seguís.', href: tocar(a.id, '&flojos=1&memo=off') });
    }
    const paso = siguientePaso(av);
    // «Grabado» no frena: el tema se da por sabido antes de grabarlo
    if (paso !== null) {
      const c = COMO[PASOS[paso].id];
      out.push({ tipo: 'paso', tema: a.id, paso, titulo: `${a.titulo}: ${PASOS[paso].titulo.toLowerCase()}`, que: c.que, href: tocar(a.id, c.extra) });
    }
  }

  if (largo >= 40) {
    // el solo, sobre un tema cuya forma ya se conoce: el actual o el último aprendido
    const conForma = [a, ...e.temas.filter((t) => t.sabido).reverse()].find((t) => t?.id && rep[t.id]?.hechos.includes(P.forma));
    if (conForma?.id) {
      const r = retos.find((x) => !rep[conForma.id!]?.retos?.[x.id]) ?? retos[hoy % retos.length];
      if (r) out.push({ tipo: 'solo', tema: conForma.id, titulo: `Solo sobre ${conForma.titulo}`, que: `Grabá un chorus con el reto «${r.titulo}» y evaluá la toma.`, href: tocar(conForma.id, `&reto=${r.id}&memo=off`) });
    }
  }

  // con todo aprendido, o en una sesión larga: grabar lo que falta y tocar temas seguidos, como en una jam
  if (largo >= 60 || !a) {
    const sabidos = e.temas.filter((t) => t.sabido && t.id);
    const sinGrabar = sabidos.find((t) => !rep[t.id!]?.hechos.includes(P.grabado));
    if (sinGrabar) out.push({ tipo: 'grabar', tema: sinGrabar.id!, paso: P.grabado, titulo: `Grabar ${sinGrabar.titulo}`, que: COMO.grabado.que, href: tocar(sinGrabar.id!, COMO.grabado.extra) });
    if (sabidos.length >= 2) {
      const [x, y] = [sabidos[hoy % sabidos.length], sabidos[(hoy + 1) % sabidos.length]];
      out.push({ tipo: 'set', tema: x.id!, titulo: `Dos seguidos: ${x.titulo} y ${y.titulo}`, que: 'Como en una jam: contá vos el tempo, melodía, solo y melodía, y pasá al otro sin parar ni corregir.', href: tocar(x.id!, '&memo=oculto') });
    }
  }
  return out;
}

/** Tras varios días sin tocar, la vuelta es corta: es más fácil volver con diez minutos que con una hora. */
export const DIAS_PARA_VOLVER = 4;
export const diasSinSesion = (m: Meta, hoy: number) => (m.sesion === undefined ? 0 : Math.max(0, hoy - m.sesion));
export const largoSugerido = (m: Meta, hoy: number): LargoSesion => (diasSinSesion(m, hoy) >= DIAS_PARA_VOLVER ? 10 : (m.largo ?? 20));

// ---------- la lista ----------

const mismo = (a: string, b: string) => normalizarTitulo(a) === normalizarTitulo(b);
export function agregarTemaMeta(m: Meta, titulo: string): Meta {
  const t = titulo.trim().slice(0, 80);
  if (!normalizarTitulo(t) || m.temas.length >= MAX_TEMAS_META || m.temas.some((x) => mismo(x, t))) return m;
  return { ...m, temas: [...m.temas, t] };
}
export const quitarTemaMeta = (m: Meta, titulo: string): Meta => ({ ...m, temas: m.temas.filter((t) => t !== titulo) });
/** Pasa un tema al primer lugar: es el que se aprende ahora. */
export const primeroMeta = (m: Meta, titulo: string): Meta => (m.temas.includes(titulo) ? { ...m, temas: [titulo, ...m.temas.filter((t) => t !== titulo)] } : m);
