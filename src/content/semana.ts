/**
 * La revisión semanal de Mi meta: qué avanzó, qué está trabado y qué conviene hacer, con lo que la app ya sabe; y el ritmo real (cuántos
 * días llevó cada tema terminado). Lo trabado se mide en días de práctica, no de calendario: no haber tocado no es estar trabado.
 */
import { tramosFlojos } from './flojos';
import { type EstadoMeta, estadoMeta, idDeTitulo, type Meta, notaDeTema, pasoDeMeta, sabido, SEMANAS } from './meta';
import { PASOS, type Repertorio } from './repertorio';

type Tema = { id: string; name: string };
export const MAX_DIAS = 120;

/**
 * Pone al día lo que hace falta para la revisión: los días con sesión, qué día se logró cada paso (0: no se sabe) y cuánto llevó cada tema
 * terminado. Los pasos se pueden marcar desde varias pantallas, por eso se comparan acá con el repertorio. Sin cambios devuelve la misma meta.
 */
export function registrar(m: Meta, rep: Repertorio, tunes: readonly Tema[]): Meta {
  const primera = m.logros === undefined;
  const dias = m.sesion !== undefined && !m.dias?.includes(m.sesion) ? [...(m.dias ?? []), m.sesion].sort((a, b) => a - b).slice(-MAX_DIAS) : m.dias;
  const logros: Record<string, Record<number, number>> = { ...m.logros };
  const tardo: Record<string, number> = { ...m.tardo };
  let cambio = primera || dias !== m.dias;
  for (const titulo of m.temas) {
    const id = idDeTitulo(titulo, tunes);
    if (!id) continue;
    const a = rep[id];
    const antes = logros[id];
    const empezo = m.empezo?.[titulo];
    // de un tema que ya venía avanzado no se sabe cuándo se logró cada paso
    const seSabe = !primera && (!!antes || (empezo !== undefined && !!a && a.inicio >= empezo));
    const hechos = a?.hechos ?? [];
    if (!antes || hechos.some((p) => antes[p] === undefined) || Object.keys(antes).some((p) => !hechos.includes(Number(p)))) {
      logros[id] = Object.fromEntries(hechos.map((p) => [p, antes?.[p] ?? (seSabe ? a!.ultimo : 0)]));
      cambio = true;
    }
    if (tardo[id] === undefined && empezo !== undefined && sabido(rep, id)) {
      const fechas = PASOS.flatMap((p, i) => (p.id === 'grabado' || logros[id][i] === undefined ? [] : [logros[id][i]]));
      if (fechas.every((d) => d >= empezo)) {
        tardo[id] = Math.max(...fechas) - empezo + 1;
        cambio = true;
      }
    }
  }
  return cambio ? { ...m, logros, ...(dias ? { dias } : {}), ...(Object.keys(tardo).length ? { tardo } : {}) } : m;
}

// ---------- la revisión ----------

/** Días de práctica sin un paso nuevo para decir que un tema está trabado. */
export const DIAS_TRABADO = 5;
const SEMANA = 7;
export const tocaRevisar = (m: Meta, hoy: number) => hoy - Math.max(m.inicio, m.revision ?? 0) >= SEMANA;

/** El tramo de cuatro compases donde más se miró la grilla (con tres marcas o más), contando desde 1. */
export function dondeSeCae(caidas: readonly number[] = []): [number, number] | null {
  let mejor: [number, number] | null = null;
  let max = 2;
  for (const d of new Set(caidas.map((c) => Math.floor(c / 4) * 4))) {
    const n = caidas.filter((c) => c >= d && c < d + 4).length;
    if (n > max) [max, mejor] = [n, [d + 1, d + 4]];
  }
  return mejor;
}

const CONSEJO: Record<string, string> = {
  forma: 'Dejá la trompeta: seguí una versión con el dedo en la grilla y decí en voz alta dónde empieza cada parte. Dos vueltas por día.',
  raices: 'Hacé sólo una parte del tema por día, no la forma entera.',
  guide: 'Escribí la línea de una parte y tocala leyendo; recién después sacá el papel.',
  melodia: 'Una sola frase de cuatro compases por día, cantada antes de tocarla.',
  improvisar: 'Un chorus con tres notas nada más. El ritmo es lo que lo hace música.',
  memoria: 'Memorizá una parte por día y unila con la anterior.',
  grabado: 'Grabá hoy como salga. Se corrige escuchando, no esperando.',
};

export interface Revision {
  /** Días con sesión en los últimos siete. */
  dias: number;
  /** Pasos logrados en los últimos siete días. */
  avances: { titulo: string; pasos: string[] }[];
  /** El tema que se aprende, si hace varios días de práctica que no avanza. */
  trabado: { titulo: string; paso: string; dias: number } | null;
  /** Qué hacer la semana que viene, y dónde. */
  consejo: string;
  href?: string;
}

export function revisar(m: Meta, rep: Repertorio, tunes: readonly Tema[], hoy: number, x: { caidas?: Record<string, number[]>; flojos?: Record<string, number[]> } = {}): Revision {
  const dias = new Set((m.dias ?? []).filter((d) => d > hoy - SEMANA && d <= hoy)).size;
  const avances = m.temas.flatMap((titulo) => {
    const l = m.logros?.[idDeTitulo(titulo, tunes) ?? ''] ?? {};
    const pasos = PASOS.flatMap((p, i) => (l[i] > hoy - SEMANA ? [p.titulo.toLowerCase()] : []));
    return pasos.length ? [{ titulo, pasos }] : [];
  });
  const base = { dias, avances, trabado: null };
  if (dias === 0) return { ...base, consejo: 'Esta semana no hubo sesiones. Elegí dos días concretos y empezá con 20 minutos.' };
  const a = estadoMeta(m, rep, tunes, hoy).actual;
  if (!a) return { ...base, consejo: 'Ya los sabés todos: tocalos seguidos una vez por semana y sumá uno nuevo cuando quieras.' };
  if (!a.id) return { ...base, consejo: `Cargá ${a.titulo} en Mis temas: sin sus acordes no se puede avanzar.`, href: `#/repertorio?buscar=${encodeURIComponent(a.titulo)}` };
  const paso = pasoDeMeta(rep, a.id)!;
  const desde = Math.max(m.empezo?.[a.titulo] ?? m.inicio, m.inicio, ...Object.values(m.logros?.[a.id] ?? {}));
  const sin = new Set((m.dias ?? []).filter((d) => d > desde && d <= hoy)).size;
  const abre = `#/playalong?p=${encodeURIComponent(a.id)}`;
  if (sin < DIAS_TRABADO) {
    return { ...base, href: '#/hoy', consejo: dias < 3 ? `${a.titulo} viene bien, pero ${dias === 1 ? 'un día' : 'dos días'} por semana es poco para que quede en la memoria. Sumá uno más, aunque sean 10 minutos.` : `Vas bien con ${a.titulo}. Seguí igual, sin sumar nada.` };
  }
  const trabado = { titulo: a.titulo, paso: PASOS[paso].titulo.toLowerCase(), dias: sin };
  const nota = notaDeTema(m, a.id);
  const cae = dondeSeCae(x.caidas?.[a.id]);
  const flojo = tramosFlojos(x.flojos?.[a.id] ?? []).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
  if (nota) return { ...base, trabado, consejo: `Anotaste «${nota}». Que la próxima sesión sea sólo eso.`, href: `${abre}&memo=off` };
  if (cae) return { ...base, trabado, consejo: `Donde más mirás la grilla es entre los compases ${cae[0]} y ${cae[1]}. Trabajá sólo ese tramo.`, href: `${abre}&estudio=1&memo=pistas` };
  if (flojo) return { ...base, trabado, consejo: `Marcaste ${flojo[0] === flojo[1] ? `el compás ${flojo[0] + 1}` : `los compases ${flojo[0] + 1} a ${flojo[1] + 1}`}. Trabajá sólo eso, en loop y lento.`, href: `${abre}&flojos=1&memo=off` };
  const bpm = m.donde?.[a.id]?.p === paso ? m.donde[a.id].bpm : undefined;
  const lento = bpm && bpm >= 60 ? ` Y bajá de ${bpm} a ${Math.round((bpm * 0.8) / 2) * 2} bpm hasta que salga.` : '';
  return { ...base, trabado, consejo: CONSEJO[PASOS[paso].id] + lento, href: `${abre}&memo=off` };
}

// ---------- el ritmo real ----------

/** Con cuántos temas terminados ya se puede hablar de un ritmo. */
export const TEMAS_PARA_RITMO = 2;
/** Días que lleva un tema, según los terminados, o null si todavía son pocos. */
export function ritmoReal(m: Meta): number | null {
  const t = Object.values(m.tardo ?? {});
  return t.length >= TEMAS_PARA_RITMO ? Math.max(1, Math.round(t.reduce((a, b) => a + b, 0) / t.length)) : null;
}
/** Cuántos de los que faltan entran en el plazo a ese ritmo, y qué plazo haría falta para todos. */
export function plazoReal(m: Meta, e: EstadoMeta, hoy: number): { ritmo: number; faltan: number; entran: number; semanas: number } | null {
  const ritmo = ritmoReal(m);
  const faltan = e.temas.length - e.sabidos;
  if (ritmo === null || !faltan) return null;
  // lo que ya se le dedicó al actual cuenta, pero nunca como si estuviera terminado
  const empezo = m.empezo?.[e.actual!.titulo];
  const hecho = empezo === undefined ? 0 : Math.min(ritmo - 1, Math.max(0, hoy - empezo));
  const semanas = Math.ceil((hoy - m.inicio + faltan * ritmo - hecho) / 7);
  return { ritmo, faltan, entran: Math.min(faltan, Math.floor((e.diasQuedan + hecho) / ritmo)), semanas: Math.min(SEMANAS.max, Math.max(SEMANAS.min, semanas)) };
}
