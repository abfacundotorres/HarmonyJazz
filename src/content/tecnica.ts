import type { Lick } from './licks';

/**
 * Técnica de trompeta: ejercicios de flexibilidad (ligaduras por armónicos), registro y rutina de calentamiento.
 * Los patrones están escritos en concierto sobre una raíz de referencia (C) y la app los lleva a las doce raíces.
 */
export interface PatronFlex {
  id: string;
  nombre: string;
  ayuda: string;
  chart: string;
  line: string;
}

export const PATRONES_FLEX: PatronFlex[] = [
  {
    id: 'dos', nombre: 'Dos notas: fundamental y quinta', chart: 'C7',
    line: 'C4 G4 C4 G4 C4 G4 C4 G4',
    ayuda: 'Ligá todo con el aire y la lengua suave: el cambio lo hace la embocadura, no el pistón. Cuidá que la nota de llegada no se aplaste.',
  },
  {
    id: 'tres', nombre: 'Tres notas: arpegio de la serie', chart: 'C7',
    line: 'C4 G4 C5 E5 C5 G4 C4 r',
    ayuda: 'Fundamental, quinta, octava y tercera de la serie, ida y vuelta sin cortar el aire. La tercera de la serie sale algo baja: se corrige con los labios.',
  },
  {
    id: 'cinco', nombre: 'Cinco notas, ida y vuelta (dos compases)', chart: 'C7 | C7',
    line: 'C4 G4 C5 E5 G5 E5 C5 G4 C4 G4 C5 E5 G5 E5 C5 G4',
    ayuda: 'La serie completa hasta la quinta del registro agudo. Si la última nota no sale, bajá el tempo y no apretes: subí cuando salga limpia.',
  },
  {
    id: 'octavas', nombre: 'Saltos de octava ligados', chart: 'C7',
    line: 'C4 C5 C4 C5 G4 G5 G4 G5',
    ayuda: 'Octavas ligadas sobre la fundamental y la quinta. Pensá la nota de llegada antes de saltar.',
  },
];

export const flexLick = (p: PatronFlex): Lick => ({ id: `flex-${p.id}`, name: p.nombre, key: 'C', mode: 'major', tempo: 70, chart: p.chart, line: p.line, idea: p.ayuda });

/**
 * Pedales y contrapedales. Las notas están en concierto y no se transportan ni se acomodan al registro elegido: la gracia es justo
 * dónde caen. Escritas para la trompeta en Si♭ van un tono arriba: el pedal «Do3» suena Si♭2.
 */
export interface EjercicioPedal {
  id: string;
  nombre: string;
  ayuda: string;
  chart: string;
  line: string;
  tempo: number;
}

export const EJERCICIOS_PEDAL: EjercicioPedal[] = [
  {
    id: 'serie', nombre: 'Serie cromática de pedales', chart: 'Bb7 | Bb7', tempo: 60,
    line: 'Bb2:2 A2:2 Ab2:2 G2:2 Gb2:2 F2:2 E2:2 r:2',
    ayuda: 'Del pedal de Do3 (escrito) hacia abajo, un semitono por vez, hasta Fa♯2: las siete posiciones de los pistones. Aire abierto y labios flojos; no empujes con la presión. Con la nota que no sale, parás y volvés a empezar.',
  },
  {
    id: 'octavas', nombre: 'Del pedal a la octava, ida y vuelta', chart: 'Bb7 | Bb7', tempo: 60,
    line: 'Bb2:2 Bb3:2 F4:2 Bb3:2 | Bb2:2 F3:2 Bb3:2 r:2',
    ayuda: 'Pedal, octava, quinta y vuelta ligado, sin cortar el aire. Sirve para que la embocadura no se cierre al volver de lo agudo a lo grave.',
  },
  {
    id: 'contra', nombre: 'Contrapedales (Si♭1 hacia abajo)', chart: 'Bb7 | Bb7', tempo: 50,
    line: 'Bb1:4 A1:4 | Ab1:4 G1:4',
    ayuda: 'El primer contrapedal (Do2 escrito) y tres semitonos hacia abajo, cada uno largo. Es un registro de efecto: tocalo sólo si te sale sin tensión, y descansá entre repeticiones.',
  },
];

export const pedalLick = (e: EjercicioPedal): Lick => ({ id: `pedal-${e.id}`, name: e.nombre, key: 'Bb', mode: 'major', tempo: e.tempo, chart: e.chart, line: e.line, idea: e.ayuda });

/** Un paso de la rutina de calentamiento. */
export interface PasoRutina {
  id: string;
  titulo: string;
  minutos: number;
  que: string;
  href: string;
}

const BASE: { id: string; titulo: string; peso: number; que: string; href: string }[] = [
  { id: 'respirar', titulo: 'Respiración y buzzing', peso: 10, que: 'Aire largo y relajado; zumbido de labios sin boquilla y con ella, sin presionar.', href: '#/tecnica' },
  { id: 'largas', titulo: 'Notas largas', peso: 20, que: 'Notas sostenidas y parejas en el registro medio; el afinador te muestra cuánto se mueven.', href: '#/escucha' },
  { id: 'flex', titulo: 'Flexibilidad', peso: 25, que: 'Ligaduras por armónicos, despacio y sin forzar.', href: '#/tecnica' },
  { id: 'escalas', titulo: 'Escalas', peso: 20, que: 'Una escala en las doce tonalidades, o la que toque hoy.', href: '#/escalas' },
  { id: 'frase', titulo: 'Una frase por las 12 tonalidades', peso: 25, que: 'Una frase del Vocabulario por las doce, de corrido.', href: '#/vocabulario' },
];

/** La rutina para `minutos` minutos (de 5 a 60): cada paso lleva su parte, sin pasos de menos de un minuto y sumando justo el total. */
export function rutina(minutos: number): PasoRutina[] {
  const total = Math.max(5, Math.min(60, Math.round(minutos)));
  const pesos = BASE.reduce((a, b) => a + b.peso, 0);
  const min = BASE.map((b) => Math.max(1, Math.floor((total * b.peso) / pesos)));
  let falta = total - min.reduce((a, b) => a + b, 0);
  // lo que sobra o falta se reparte de a un minuto empezando por los pasos de más peso
  const orden = BASE.map((_, i) => i).sort((a, b) => BASE[b].peso - BASE[a].peso);
  for (let k = 0; falta !== 0 && k < 1000; k++) {
    const i = orden[k % orden.length];
    if (falta > 0) {
      min[i]++;
      falta--;
    } else if (min[i] > 1) {
      min[i]--;
      falta++;
    }
  }
  return BASE.map((b, i) => ({ id: b.id, titulo: b.titulo, minutos: min[i], que: b.que, href: b.href }));
}

/** Un tramo de la rutina guiada: un paso o un descanso entre pasos. */
export interface TramoGuiado {
  id: string;
  titulo: string;
  segundos: number;
  que: string;
  descanso: boolean;
  href: string;
}

/** Descanso de labios entre un paso y el siguiente (no cuenta en los minutos de la rutina: se suma aparte). */
export const DESCANSO_SEG = 30;

/** La rutina como una lista de tramos para el temporizador: cada paso, con un descanso corto entre uno y otro. */
export function secuenciaGuiada(pasos: PasoRutina[], descanso = DESCANSO_SEG): TramoGuiado[] {
  const out: TramoGuiado[] = [];
  pasos.forEach((p, i) => {
    if (i > 0 && descanso > 0) out.push({ id: `descanso-${i}`, titulo: 'Descanso', segundos: descanso, que: 'Sacá la boquilla de los labios, respirá y relajá la cara.', descanso: true, href: '#/tecnica' });
    out.push({ id: p.id, titulo: p.titulo, segundos: p.minutos * 60, que: p.que, descanso: false, href: p.href });
  });
  return out;
}

/** Registro: la nota más aguda y la más grave que salieron limpias cada día. */
export interface FilaRegistro {
  day: number;
  midi: number;
  /** Verdadero si es la nota más grave del día (si falta, es la más aguda). */
  grave?: true;
}
export const MAX_FILAS_REGISTRO = 400;

const porDia = (a: FilaRegistro, b: FilaRegistro) => a.day - b.day;

/** Anota la nota más aguda de hoy (si ya había una, queda la más aguda). */
export function anotarRegistro(rows: FilaRegistro[], day: number, midi: number): FilaRegistro[] {
  const graves = rows.filter((r) => r.grave);
  const agudas = rows.filter((r) => !r.grave);
  const hoy = agudas.find((r) => r.day === day);
  const nuevas = [...agudas.filter((r) => r.day !== day), { day, midi: Math.max(midi, hoy?.midi ?? 0) }];
  return [...nuevas, ...graves].sort(porDia).slice(-MAX_FILAS_REGISTRO);
}

/** Anota la nota más grave de hoy (si ya había una, queda la más grave). */
export function anotarGrave(rows: FilaRegistro[], day: number, midi: number): FilaRegistro[] {
  const agudas = rows.filter((r) => !r.grave);
  const graves = rows.filter((r) => r.grave);
  const hoy = graves.find((r) => r.day === day);
  const nuevas = [...graves.filter((r) => r.day !== day), { day, midi: Math.min(midi, hoy?.midi ?? 999), grave: true as const }];
  return [...agudas, ...nuevas].sort(porDia).slice(-MAX_FILAS_REGISTRO);
}

/** Mejor nota aguda de siempre y mejor de los últimos `dias` días. */
export function resumenRegistro(rows: FilaRegistro[], hoy: number, dias = 14): { mejor: number | null; reciente: number | null } {
  const agudas = rows.filter((r) => !r.grave);
  const m = (xs: FilaRegistro[]) => (xs.length ? Math.max(...xs.map((r) => r.midi)) : null);
  return { mejor: m(agudas), reciente: m(agudas.filter((r) => r.day > hoy - dias)) };
}

/** Lo mismo para la nota más grave: «mejor» es la más baja de siempre. */
export function resumenGrave(rows: FilaRegistro[], hoy: number, dias = 14): { mejor: number | null; reciente: number | null } {
  const graves = rows.filter((r) => r.grave);
  const m = (xs: FilaRegistro[]) => (xs.length ? Math.min(...xs.map((r) => r.midi)) : null);
  return { mejor: m(graves), reciente: m(graves.filter((r) => r.day > hoy - dias)) };
}
