/**
 * Mi meta: una lista corta de temas para tocar de memoria en unas semanas. De ahí sale la sesión de hoy, según cuánto tiempo hay: qué
 * repasar en frío (sin mirar la grilla, con intervalos que se alargan cuando sale y vuelven a empezar cuando no), el paso que sigue del tema
 * que se está aprendiendo y, con más tiempo, un reto de solo y una toma. Núcleo puro; la pantalla está en `ui/components/MetaSesion.tsx`.
 */
import type { Tomas } from './tomas';
import { idEnMisTemas, normalizarTitulo, TEMAS_ESTUDIO } from './estudio';
import { PASOS, type Repertorio } from './repertorio';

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
  /** Escucha por título: las versiones elegidas y los días en que se escuchó. */
  escucha?: Record<string, Escucha>;
  /** Día en que se empezó cada tema, por título. */
  empezo?: Record<string, number>;
  /** Con cuántos temas fue el último miniconcierto. */
  concierto?: number;
  /** Dónde se dejó cada tema (por id), para seguir desde ahí. */
  donde?: Record<string, Donde>;
  /** Para la revisión semanal (`semana.ts`): días con sesión, qué día se logró cada paso por tema (id), cuántos días llevó cada tema terminado y cuándo se vio la última revisión. */
  dias?: number[];
  logros?: Record<string, Record<number, number>>;
  tardo?: Record<string, number>;
  revision?: number;
}
/** Día, tempo de práctica con el paso en que se usó, y lo que quedó por resolver en palabras propias. */
export interface Donde {
  d: number;
  p?: number;
  bpm?: number;
  nota?: string;
}
export const MAX_NOTA = 200;
export interface Escucha {
  v: string[];
  d: number[];
}
export const MAX_VERSIONES = 5;
export const MAX_TEXTO_VERSION = 200;
export const MAX_TEMAS_META = 20;
export const SEMANAS = { min: 1, max: 60 };
/** Tres semanas por tema dan lugar a varios repasos en frío antes de pasar al siguiente. */
export const SEMANAS_POR_TEMA = 3;
export const semanasSugeridas = (temas: number) => Math.min(SEMANAS.max, Math.max(SEMANAS.min, temas * SEMANAS_POR_TEMA));

/**
 * Lista de arranque: ocho standards muy tocados. El orden es criterio propio: primero una forma corta, después alternando baladas y temas a
 * tempo, y al final los que cambian más de tonalidad.
 */
export const TEMAS_INICIALES = [
  'My Ideal', 'There Will Never Be Another You', 'Misty', 'Oleo', 'Everything Happens to Me', 'All the Things You Are', 'My One and Only Love', 'Body and Soul',
];

export const metaNueva = (dia: number, temas: readonly string[] = TEMAS_INICIALES): Meta => ({ temas: [...temas], inicio: dia, semanas: semanasSugeridas(temas.length), frio: {}, logros: {} });

/** Grabaciones para escuchar de los temas de arranque: sólo intérprete, disco y año. */
export const VERSIONES: Record<string, string[]> = {
  'My Ideal': ['Kenny Dorham, Quiet Kenny (1959)', 'Chet Baker, Chet Baker Sings'],
  'There Will Never Be Another You': ['Chet Baker, Chet Baker Sings', 'Woody Shaw, Solid (1987)'],
  Misty: ['Erroll Garner, Contrasts (1954)', 'Ella Fitzgerald, Let No Man Write My Epitaph (1960)'],
  Oleo: ['Miles Davis, Relaxin’'],
  'Everything Happens to Me': ['Chet Baker, It Could Happen to You (1958)', 'Thelonious Monk, Solo Monk (1965)'],
  'All the Things You Are': ['Dizzy Gillespie y Charlie Parker (1945)', 'Ella Fitzgerald, The Jerome Kern Songbook'],
  'My One and Only Love': ['John Coltrane y Johnny Hartman (1963)', 'Art Tatum y Ben Webster (1956)'],
  'Body and Soul': ['Freddie Hubbard, The Body & the Soul (1963)', 'Coleman Hawkins (1939)'],
};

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

/** Las tres etapas de un tema. Se avanza cuando sale, no por calendario; el orden es el de la memoria: primero la melodía. */
export const ETAPAS_TEMA: { titulo: string; pasos: number[] }[] = [
  { titulo: 'melodía y forma', pasos: [P.melodia, P.forma] },
  { titulo: 'fundamentales, guide tones y solo', pasos: [P.raices, P.guide, P.improvisar] },
  { titulo: 'de memoria, a tempo y grabado', pasos: [P.memoria, P.grabado] },
];
const ORDEN = ETAPAS_TEMA.flatMap((e) => e.pasos);
/** El paso que sigue en el orden de las etapas (null si están todos). */
export const pasoDeMeta = (rep: Repertorio, id: string): number | null => ORDEN.find((p) => !rep[id]?.hechos.includes(p)) ?? null;
/** En qué etapa está un tema (0 a 2). */
export function etapaDe(rep: Repertorio, id: string | null): number {
  const p = id ? pasoDeMeta(rep, id) : ORDEN[0];
  return p === null ? ETAPAS_TEMA.length - 1 : ETAPAS_TEMA.findIndex((e) => e.pasos.includes(p));
}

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
export const RITMO_MINIMO = 10;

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

/** Temas de la meta que toca probar en frío, el más atrasado primero. Cuentan desde que se sabe la melodía o la forma y nunca el mismo día en que se tocaron por primera vez. */
export function paraFrio(m: Meta, rep: Repertorio, tunes: readonly Tema[], hoy: number): Tema[] {
  return m.temas
    .flatMap((titulo) => {
      const id = idDeTitulo(titulo, tunes);
      if (!id || !rep[id]?.hechos.some((p) => p === P.melodia || p === P.forma)) return [];
      const f = m.frio[id];
      const vence = f ? f.d + f.i : rep[id].ultimo + 1;
      return vence <= hoy ? [{ id, name: titulo, atraso: hoy - vence }] : [];
    })
    .sort((a, b) => b.atraso - a.atraso)
    .map(({ id, name }) => ({ id, name }));
}

// ---------- miniconciertos ----------

/** Cada dos temas aprendidos hay un miniconcierto: tocarlos todos seguidos, para alguien o grabando. */
export const CADA_CUANTOS = 2;
/** Con cuántos temas toca el miniconcierto pendiente, o null si no hay. */
export function conciertoPendiente(m: Meta, sabidos: number): number | null {
  const n = Math.floor(sabidos / CADA_CUANTOS) * CADA_CUANTOS;
  return n > (m.concierto ?? 0) ? n : null;
}
/** Cuántos temas faltan para el próximo (null si hay uno pendiente o la lista no da para otro). */
export function faltanParaConcierto(m: Meta, e: Pick<EstadoMeta, 'sabidos' | 'temas'>): number | null {
  if (conciertoPendiente(m, e.sabidos) !== null) return null;
  const proximo = (Math.floor(e.sabidos / CADA_CUANTOS) + 1) * CADA_CUANTOS;
  return proximo <= e.temas.length ? proximo - e.sabidos : null;
}

// ---------- escucha ----------

/** Días distintos de escucha antes de que la sesión deje de pedirla. */
export const DIAS_ESCUCHA = 3;
export const escuchaDe = (m: Meta, titulo: string): Escucha => m.escucha?.[titulo] ?? { v: [], d: [] };
const conEscucha = (m: Meta, titulo: string, e: Escucha): Meta => ({ ...m, escucha: { ...m.escucha, [titulo]: e } });
/** Suma una versión para escuchar (texto o enlace). */
export function agregarVersion(m: Meta, titulo: string, version: string): Meta {
  const e = escuchaDe(m, titulo);
  const v = version.trim().slice(0, MAX_TEXTO_VERSION);
  return !v || e.v.includes(v) || e.v.length >= MAX_VERSIONES ? m : conEscucha(m, titulo, { ...e, v: [...e.v, v] });
}
export const quitarVersion = (m: Meta, titulo: string, version: string): Meta => {
  const e = escuchaDe(m, titulo);
  return conEscucha(m, titulo, { ...e, v: e.v.filter((x) => x !== version) });
};
/** Anota que hoy se escuchó el tema (una vez por día). */
export function escuchado(m: Meta, titulo: string, dia: number): Meta {
  const e = escuchaDe(m, titulo);
  return { ...empezar(conEscucha(m, titulo, { ...e, d: e.d.includes(dia) ? e.d : [...e.d, dia].slice(-30) }), titulo, dia), sesion: dia };
}
/** El día en que se empezó un tema; lo anterior a un «volver a empezar» no cuenta. */
const comienzo = (m: Meta, titulo: string): number | undefined => ((m.empezo?.[titulo] ?? -1) >= m.inicio ? m.empezo![titulo] : undefined);
/** Anota el día en que se empezó un tema (sólo la primera vez). */
export const empezar = (m: Meta, titulo: string, dia: number): Meta => (comienzo(m, titulo) !== undefined ? m : { ...m, empezo: { ...m.empezo, [titulo]: dia } });
/** Qué día es hoy con ese tema (1 = el primero), o null si no se empezó. */
export const diaConTema = (m: Meta, titulo: string, hoy: number): number | null => {
  const d = comienzo(m, titulo);
  return d === undefined ? null : Math.max(1, hoy - d + 1);
};

// ---------- seguir donde quedó ----------

/** Anota el tempo o lo que quedó pendiente de un tema. */
export const dejarEn = (m: Meta, id: string, x: Pick<Donde, 'p' | 'bpm' | 'nota'>, dia: number): Meta => ({ ...m, donde: { ...m.donde, [id]: { ...m.donde?.[id], ...x, d: dia } } });
/** El tempo en que se dejó un paso de un tema; el de otro paso no sirve de punto de partida. */
export const tempoDe = (m: Meta | undefined, id: string, paso: number): number | null => {
  const x = m?.donde?.[id];
  return x?.p === paso && x.bpm ? x.bpm : null;
};
/** Los ítems en que se trabaja un tema: los que pueden dejar algo pendiente. */
export const deTrabajo = (i: Item) => !!i.tema && (['paso', 'flojos', 'solo', 'forma', 'primera', 'grabar', 'frio'] as Item['tipo'][]).includes(i.tipo);
export const notaDeTema = (m: Meta, id: string): string => m.donde?.[id]?.nota?.trim() ?? '';
export const notaDe = (m: Meta, i: Item): string => (deTrabajo(i) ? notaDeTema(m, i.tema!) : '');

/** Minutos de calentamiento según el largo de la sesión: lo demás es para el tema. */
export const CALENTAR: Record<LargoSesion, number> = { 10: 5, 20: 5, 40: 10, 60: 15 };

// ---------- la sesión ----------

export interface Item {
  tipo: 'forma' | 'concierto' | 'escuchar' | 'primera' | 'mental' | 'oido' | 'entrenar' | 'calentar' | 'frio' | 'cargar' | 'flojos' | 'paso' | 'solo' | 'set' | 'grabar';
  titulo: string;
  que: string;
  /** Adónde lleva (la escucha no lleva a ningún lado: es fuera de la app). */
  href?: string;
  /** Título en la meta, si es sobre el tema que se aprende. */
  actual?: string;
  /** Tema (id de Mis temas) sobre el que es. */
  tema?: string;
  /** Paso de la escalera que se puede dar por logrado. */
  paso?: number;
}

const tocar = (id: string, extra: string) => `#/playalong?p=${encodeURIComponent(id)}${extra}`;

const concierto = (ids: string[]) => `#/concierto?temas=${ids.map(encodeURIComponent).join(',')}`;

/** Qué hacer en cada paso, pensado para que quede en la memoria, y con qué se abre el Play-along. */
const COMO: Record<string, { que: string; extra: string }> = {
  forma: { que: 'Seguí una versión con la grilla a la vista. Después decí en voz alta dónde empieza cada parte y cuántos compases tiene, sólo con los comienzos a la vista.', extra: '&estudio=1&memo=pistas' },
  raices: { que: 'La fundamental de cada acorde, en blancas o redondas. En cada vuelta se ve menos la grilla: si te perdés, seguí y reenganchá en la parte siguiente.', extra: '&estudio=1&memo=gradual' },
  guide: { que: 'La 3.ª o la 7.ª de cada acorde, moviéndote lo menos posible. En cada vuelta se ve menos la grilla.', extra: '&estudio=1&memo=gradual' },
  melodia: { que: 'Una frase por vez: escuchala, cantala y tocala sin leer. Recién cuando sale, sumá la siguiente.', extra: '&memo=off' },
  improvisar: { que: 'Un chorus con una sola idea: tocala, repetila y cambiala. «Motivo y desarrollo» te da una y la comprueba; «Frases para este tema» te muestra cuáles entran.', extra: '&estudio=1&memo=pistas' },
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
  /** Primera toma y toma de cierre guardadas de cada tema. */
  tomas?: Tomas;
  /** El reto que trabaja lo más flojo de las últimas tomas, si hay tomas para saberlo. */
  retoFlojo?: string;
  /** Hoy no hay trompeta: escuchar, cantar y recordar. */
  sinTrompeta?: boolean;
}

const itemEscuchar = (titulo: string): Item => ({
  tipo: 'escuchar', actual: titulo, titulo: `Escuchar ${titulo}`, que: 'Una versión entera, sin hacer otra cosa. La segunda vez, cantá la melodía encima.',
});

/** Sin trompeta: escuchar el tema que se aprende, recorrer de cabeza los que ya se empezaron y un rato de oído. */
function sesionSinTrompeta(e: EstadoMeta, rep: Repertorio, hoy: number, largo: LargoSesion): Item[] {
  const out: Item[] = e.actual ? [itemEscuchar(e.actual.titulo)] : [];
  const empezados = e.temas.filter((t) => t.id && rep[t.id]?.hechos.some((p) => p === P.melodia || p === P.forma));
  const cuantos = Math.min(empezados.length, largo >= 40 ? 2 : 1);
  for (let k = 0; k < cuantos; k++) {
    const t = empezados[(hoy + k) % empezados.length];
    out.push({ tipo: 'mental', tema: t.id!, titulo: `De cabeza: ${t.titulo}`, que: 'Sin mirar, cantá la melodía moviendo los dedos y después decí los acordes en voz alta. Al final abrí la grilla y comprobá.', href: tocar(t.id!, '&memo=off') });
  }
  // un día oído y otro la forma: las dos cosas se pueden hacer en un colectivo
  if (largo >= 20 && cuantos && hoy % 2) {
    const t = empezados[hoy % empezados.length];
    out.push({ tipo: 'entrenar', tema: t.id!, titulo: `Reconstruir ${t.titulo}`, que: 'Completá los acordes de una parte, de memoria. Una parte bien vale más que el tema entero a medias.', href: `#/entrenar?que=forma&t=${encodeURIComponent(t.id!)}` });
  } else if (largo >= 20 || !out.length) out.push({ tipo: 'oido', titulo: 'Oído', que: 'Progresiones o dictado de frases, unos minutos.', href: '#/oido' });
  return out;
}

/** Cuántas cosas entran para hacerlas bien: cortas (en frío o escuchar) y de fondo (el paso que sigue, un solo, una toma…). */
export const ENTRAN: Record<LargoSesion, { cortas: number; fondo: number }> = { 10: { cortas: 1, fondo: 1 }, 20: { cortas: 1, fondo: 1 }, 40: { cortas: 2, fondo: 2 }, 60: { cortas: 2, fondo: 3 } };

/** La sesión de hoy: pocas cosas, en orden, con tiempo para cada una y ninguna para elegir. Lo que no entra hoy, rota a otro día. */
export function armarSesion(m: Meta, { rep, tunes, flojos, hoy, largo, retos, tomas = {}, sinTrompeta, retoFlojo }: Contexto): Item[] {
  const e = estadoMeta(m, rep, tunes, hoy);
  if (sinTrompeta) return sesionSinTrompeta(e, rep, hoy, largo);
  const entran = ENTRAN[largo];
  const inicio: Item[] = [];
  const cortas: Item[] = [];
  const extras: Item[] = [];
  let paso1: Item | null = null;
  if (largo >= 20) {
    inicio.push({ tipo: 'calentar', titulo: 'Calentar', que: 'Notas largas suaves y ligaduras; cerrá bajando a los pedales sin forzar.', href: `#/tecnica?min=${CALENTAR[largo]}` });
  }

  // en frío, antes de tocar otra cosa: recordar es lo que fija el tema
  const hechosHoy = Object.values(m.frio).filter((f) => f.d === hoy).length;
  for (const t of paraFrio(m, rep, tunes, hoy).slice(0, Math.max(0, (largo >= 40 ? 2 : 1) - hechosHoy))) {
    const conMelodia = rep[t.id].hechos.includes(P.melodia);
    cortas.push({
      tipo: 'frio', tema: t.id, titulo: `En frío: ${t.name}`,
      que: conMelodia ? 'La melodía entera de memoria, sin mirar nada antes. Un solo intento.' : 'La fundamental de cada acorde de memoria, sin mirar nada antes. Un solo intento.',
      href: tocar(t.id, '&memo=oculto'),
    });
  }

  const a = e.actual;
  if (a) {
    const { d } = escuchaDe(m, a.titulo);
    if (d.length < DIAS_ESCUCHA && !d.includes(hoy)) cortas.push(itemEscuchar(a.titulo));
  }
  if (a && !a.id) {
    paso1 = { tipo: 'cargar', titulo: `Cargar ${a.titulo}`, que: 'Todavía no está en Mis temas. Buscalo en tu colección o cargá su cifrado; después aparece acá lo que sigue.', href: `#/repertorio?buscar=${encodeURIComponent(a.titulo)}` };
  } else if (a?.id) {
    // el punto de partida, para comparar cuando el tema esté: sólo al principio, después ya no es una primera toma
    if (largo >= 20 && !tomas[a.id]?.primera && escuchaDe(m, a.titulo).d.length > 0 && (rep[a.id]?.hechos.length ?? 0) < 3) {
      extras.push({ tipo: 'primera', tema: a.id, actual: a.titulo, titulo: `Primera toma de ${a.titulo}`, que: 'Grabá lo que te salga hoy, con la grilla y sin corregir, y guardala como «primera toma». La vas a comparar cuando cierres el tema.', href: tocar(a.id, '&toma=1&memo=off') });
    }
    if (largo >= 20 && flojos[a.id]?.length) {
      extras.push({ tipo: 'flojos', tema: a.id, titulo: `Compases flojos de ${a.titulo}`, que: 'Sólo los que marcaste, en loop y lento. Tres veces bien y seguís.', href: tocar(a.id, '&flojos=1&memo=off') });
    }
    // «Grabado» no frena: el tema se da por sabido antes de grabarlo
    const paso = pasoDeMeta(rep, a.id);
    if (paso !== null) {
      const c = COMO[PASOS[paso].id];
      paso1 = { tipo: 'paso', tema: a.id, actual: a.titulo, paso, titulo: `${a.titulo}: ${PASOS[paso].titulo.toLowerCase()}`, que: c.que, href: tocar(a.id, `${c.extra}&etapa=${paso}`) };
    }
  }

  if (largo >= 20) {
    // el solo, sobre un tema cuya forma ya se conoce: el actual o el último aprendido
    const conForma = [a, ...e.temas.filter((t) => t.sabido).reverse()].find((t) => t?.id && rep[t.id]?.hechos.includes(P.forma));
    if (conForma?.id) {
      const faltan = retos.filter((x) => !rep[conForma.id!]?.retos?.[x.id]);
      const r = faltan.find((x) => x.id === retoFlojo) ?? faltan[0] ?? retos[hoy % retos.length];
      if (r) extras.push({ tipo: 'solo', tema: conForma.id, titulo: `Solo sobre ${conForma.titulo}`, que: `Grabá un chorus con el reto «${r.titulo}» y evaluá la toma.${r.id === retoFlojo ? ' Es lo más flojo de tus últimas tomas.' : ''}`, href: tocar(conForma.id, `&reto=${r.id}&memo=off`) });
    }
  }

  // sostener la forma cuando la banda se calla: es lo que evita perderse en una jam.
  if (largo >= 20) {
    const t = [a, ...e.temas.filter((x) => x.sabido).reverse()].find((x) => x?.id && rep[x.id]?.hechos.includes(P.raices));
    if (t?.id) extras.push({ tipo: 'forma', tema: t.id, titulo: `Seguí la forma: ${t.titulo}`, que: 'La banda se calla sin avisar y vos seguís. Primero sólo fundamentales; cuando no te pierdas, improvisá. Tres vueltas.', href: tocar(t.id, '&silencios=1&memo=oculto') });
  }

  // con las guide tones ya sabidas, encontrarlas sin pensar y contestar de oído: es lo que se usa en un solo
  if (largo >= 20 && a?.id && rep[a.id]?.hechos.includes(P.guide)) {
    extras.push(Math.floor(hoy / 3) % 2
      ? { tipo: 'entrenar', titulo: 'Eco', que: 'La app toca una frase y vos la contestás de oído. Una o dos tandas.', href: '#/entrenar?que=eco' }
      : { tipo: 'entrenar', tema: a.id, titulo: `Reflejos sobre ${a.titulo}`, que: 'Los acordes del tema en orden: tocá la 3.ª o la 7.ª sin pensarla. Dos pasadas.', href: `#/entrenar?que=reflejos&t=${encodeURIComponent(a.id)}` });
  }

  // cerrar lo aprendido con una grabación y, con tiempo o con todo aprendido, tocar temas seguidos como en una jam
  if (largo >= 20 || !a) {
    const sabidos = e.temas.filter((t) => t.sabido && t.id);
    const sinGrabar = sabidos.find((t) => !rep[t.id!]?.hechos.includes(P.grabado));
    if (sinGrabar) extras.push({ tipo: 'grabar', tema: sinGrabar.id!, paso: P.grabado, titulo: `Grabar ${sinGrabar.titulo}`, que: `${COMO.grabado.que} Guardala como «toma de ahora» para compararla con la primera.`, href: tocar(sinGrabar.id!, COMO.grabado.extra) });
    const n = conciertoPendiente(m, sabidos.length);
    if (n !== null) {
      extras.unshift({
        tipo: 'concierto', tema: sabidos[0].id!, titulo: `Miniconcierto: ${sabidos.length} temas`,
        que: `${sabidos.map((t) => t.titulo).join(', ')}. De corrido, de memoria y sin repetir nada, como en vivo. Se abren en orden y se graban; al final marcás qué se te cayó y vuelve en frío.`,
        href: concierto(sabidos.map((t) => t.id!)),
      });
    } else if (sabidos.length >= 2 && (largo >= 60 || !a)) {
      const [x, y] = [sabidos[hoy % sabidos.length], sabidos[(hoy + 1) % sabidos.length]];
      extras.push({ tipo: 'set', tema: x.id!, titulo: `Dos seguidos: ${x.titulo} y ${y.titulo}`, que: 'Como en una jam: melodía, solo y melodía, y pasás al otro sin parar ni corregir.', href: concierto([x.id!, y.id!]) });
    }
  }
  // lo que acompaña al paso rota, para que con sesiones cortas también toque improvisar y grabar; lo que tiene su momento (el miniconcierto, la primera toma) no espera turno
  const conMomento = (i: Item) => i.tipo === 'concierto' || i.tipo === 'primera';
  const urgentes = extras.filter(conMomento);
  const resto = extras.filter((i) => !conMomento(i));
  // con un solo lugar de fondo, dos días el paso y uno lo demás (al revés si hay algo que no espera): ninguno frena al otro
  const turnoExtra = entran.fondo === 1 && extras.length > 0 && hoy % 3 >= (urgentes.length ? 1 : 2);
  const giro = resto.length ? (entran.fondo === 1 ? Math.floor(hoy / 3) : hoy) % resto.length : 0;
  const orden = [...urgentes, ...resto.slice(giro), ...resto.slice(0, giro)];
  const fondo = turnoExtra || !paso1 ? orden.slice(0, entran.fondo) : [paso1, ...orden.slice(0, entran.fondo - 1)];
  // la primera toma va antes de trabajar el tema; el miniconcierto, al final
  const lugar = (i: Item) => (i.tipo === 'primera' ? 0 : i.tipo === 'concierto' || i.tipo === 'set' ? 2 : 1);
  return [...inicio, ...cortas.slice(0, entran.cortas), ...fondo.sort((x, y) => lugar(x) - lugar(y))];
}

/** Tras varios días sin tocar, la vuelta es corta: es más fácil volver con diez minutos que con una hora. */
export const DIAS_PARA_VOLVER = 4;
export const diasSinSesion = (m: Meta, hoy: number) => (m.sesion === undefined ? 0 : Math.max(0, hoy - m.sesion));
export const largoSugerido = (m: Meta, hoy: number): LargoSesion => (diasSinSesion(m, hoy) >= DIAS_PARA_VOLVER ? 10 : (m.largo ?? 20));

// ---------- volver a empezar ----------

/** ¿Se empezó la meta y todavía no se hizo nada? (abrir una pantalla no cuenta) */
export const sinEstrenar = (m: Meta, rep: Repertorio, tunes: readonly Tema[]) =>
  !Object.keys(m.frio).length && !Object.values(m.escucha ?? {}).some((x) => x.d.length) && !m.temas.some((t) => rep[idDeTitulo(t, tunes) ?? '']?.ultimo >= m.inicio);
/** Cuenta los días desde hoy: el plazo entero y el día 1 del tema. Quedan la lista, las versiones, los repasos y lo logrado. */
export function reiniciarMeta(m: Meta, hoy: number): Meta {
  const { sesion: _s, empezo: _e, revision: _r, ...queda } = m;
  return { ...queda, inicio: hoy };
}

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
