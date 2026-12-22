/**
 * Diagnóstico de tu solo: con el historial de tus tomas (de todos los temas) mira qué aspectos están por debajo de lo esperable y cuáles
 * conviene practicar primero, con el reto de solo que lo trabaja. Son números de lo que el micrófono detectó, no una opinión musical:
 * sirven para elegir qué practicar, no para juzgar cómo tocás.
 */
import type { Registro } from './historialSolo';
import { RETOS } from './retosSolo';

export interface Aspecto {
  id: keyof Pick<Registro, 'g' | 'f' | 'e' | 'c' | 's' | 'a' | 'r'>;
  nombre: string;
  /** Mínimo esperable (y máximo, si el aspecto tiene un tope: el silencio). */
  minimo: number;
  maximo?: number;
  unidad: string;
  /** Reto de solo que lo trabaja. */
  reto?: string;
  consejoBajo: string;
  consejoAlto?: string;
}

export const ASPECTOS: Aspecto[] = [
  { id: 'g', nombre: 'Aterrizar en guide tones', minimo: 70, unidad: '%', reto: 'guide', consejoBajo: 'Al cambiar el acorde, buscá la 3.ª o la 7.ª antes de seguir. Practicá la línea de guide tones del tema sola, y recién después improvisá.' },
  { id: 'f', nombre: 'Notas del acorde en los tiempos fuertes', minimo: 65, unidad: '%', reto: 'fuertes', consejoBajo: 'Apoyá lo fuerte (1, 2, 3, 4) en notas del acorde y dejá las notas de paso para los contratiempos.' },
  { id: 'e', nombre: 'Cerrar las frases en el acorde', minimo: 70, unidad: '%', reto: 'final', consejoBajo: 'Antes de arrancar una frase, decidí en qué nota del acorde va a terminar.' },
  { id: 'c', nombre: 'Empezar frases en contratiempo', minimo: 60, unidad: '%', reto: 'contratiempo', consejoBajo: 'Empezá las frases en el «y» del tiempo: es lo que más ayuda a que suene a swing.' },
  { id: 's', nombre: 'Aire entre frases', minimo: 20, maximo: 65, unidad: '%', reto: 'respiro', consejoBajo: 'Casi no hay silencios: tocá frases más cortas y respirá entre ellas.', consejoAlto: 'Hay mucho espacio vacío. Si no es intencional, probá frases más largas que crucen los cambios.' },
  { id: 'a', nombre: 'Aproximaciones cromáticas', minimo: 3, unidad: 'por toma', reto: 'aproximacion', consejoBajo: 'Sumá notas que lleguen a una nota del acorde desde medio tono: es el recurso básico del bebop.' },
  { id: 'r', nombre: 'Registro', minimo: 18, unidad: 'semitonos', reto: 'registro', consejoBajo: 'Tocás en un registro estrecho: usá más de una octava y media, con un arranque grave y un clímax agudo.' },
];

/** Cuántas tomas recientes entran en el promedio. */
export const TOMAS_RECIENTES = 5;

export interface FilaDiagnostico {
  aspecto: Aspecto;
  promedio: number;
  /** ok = dentro de lo esperable; bajo = por debajo del mínimo; alto = por encima del máximo. */
  estado: 'ok' | 'bajo' | 'alto';
  /** Cuánto falta, en proporción de lo esperable (0 = nada). Ordena las prioridades. */
  brecha: number;
}

export interface Diagnostico {
  tomas: number;
  filas: FilaDiagnostico[];
  /** Los aspectos a trabajar primero, del más flojo al menos. */
  prioridades: FilaDiagnostico[];
  /** «Mejoraste en…» entre las tomas más viejas y las más nuevas, si hay suficientes. */
  tendencia: string[];
}

const media = (r: Registro[], k: Aspecto['id']) => r.reduce((s, x) => s + x[k], 0) / r.length;

export function diagnosticar(historial: Record<string, Registro[]>): Diagnostico | null {
  const todas = Object.values(historial).flat().sort((a, b) => a.d - b.d);
  if (todas.length < 2) return null;
  const recientes = todas.slice(-TOMAS_RECIENTES);
  const filas: FilaDiagnostico[] = ASPECTOS.map((aspecto) => {
    const promedio = Math.round(media(recientes, aspecto.id) * 10) / 10;
    let estado: FilaDiagnostico['estado'] = 'ok';
    let brecha = 0;
    if (promedio < aspecto.minimo) {
      estado = 'bajo';
      brecha = (aspecto.minimo - promedio) / aspecto.minimo;
    } else if (aspecto.maximo !== undefined && promedio > aspecto.maximo) {
      estado = 'alto';
      brecha = (promedio - aspecto.maximo) / aspecto.maximo;
    }
    return { aspecto, promedio, estado, brecha };
  });
  const prioridades = filas.filter((f) => f.estado !== 'ok').sort((a, b) => b.brecha - a.brecha).slice(0, 3);

  const tendencia: string[] = [];
  if (todas.length >= 6) {
    const mitad = Math.floor(todas.length / 2);
    const viejas = todas.slice(0, mitad);
    const nuevas = todas.slice(mitad);
    for (const a of ASPECTOS) {
      if (a.id === 's') continue;
      const d = media(nuevas, a.id) - media(viejas, a.id);
      const umbral = a.unidad === '%' ? 10 : a.id === 'r' ? 4 : 1;
      if (d >= umbral) tendencia.push(`Mejoraste en «${a.nombre.toLowerCase()}».`);
      else if (d <= -umbral) tendencia.push(`Bajó «${a.nombre.toLowerCase()}» respecto de tus primeras tomas.`);
    }
  }
  return { tomas: todas.length, filas, prioridades, tendencia };
}

/** El consejo para una fila (según esté por debajo o por encima de lo esperable). */
export const consejoDe = (f: FilaDiagnostico) => (f.estado === 'alto' ? f.aspecto.consejoAlto ?? '' : f.aspecto.consejoBajo);

export const tituloReto = (id?: string) => RETOS.find((r) => r.id === id)?.titulo;
