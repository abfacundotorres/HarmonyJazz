/**
 * Preguntas de análisis sobre el tema que se está tocando, armadas con lo que reconoce el Mapa armónico: a qué centro llevan
 * unos acordes, qué dominante resuelve a cierto acorde, qué patrón es un tramo. Sin melodía: sólo el cifrado.
 */
import type { Hallazgo, Mapa, TipoHallazgo } from './mapaArmonico';
import { nombrePc, rangoCompases } from './mapaArmonico';

export interface PreguntaAnalisis {
  texto: string;
  opciones: string[];
  acierto: number;
  explicacion: string;
  desde: number;
  hasta: number;
}

const TIPO_NOMBRE: Record<TipoHallazgo, string> = {
  iiVI: 'ii–V–I',
  iiVi: 'ii–V–i (menor)',
  iiV: 'ii–V sin resolver',
  VI: 'Dominante secundario (V–I)',
  cadena: 'Cadena de dominantes',
  tritono: 'Sustitución tritonal',
  turnaround: 'Turnaround',
  puerta: 'Puerta de atrás',
  disminuido: 'Disminuido de paso',
};

function barajar<T>(a: T[], rnd: () => number): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function armar(texto: string, correcta: string, distractores: string[], explicacion: string, h: Hallazgo, rnd: () => number): PreguntaAnalisis | null {
  const unicos = [...new Set(distractores.filter((d) => d !== correcta))];
  if (unicos.length < 2) return null;
  const opciones = barajar([correcta, ...barajar(unicos, rnd).slice(0, 3)], rnd);
  return { texto, opciones, acierto: opciones.indexOf(correcta), explicacion, desde: h.desde, hasta: h.hasta };
}

export const hayPreguntas = (m: Mapa) => m.hallazgos.length > 0;

export function preguntaAnalisis(m: Mapa, rnd: () => number = Math.random, evitar: number | null = null): { q: PreguntaAnalisis; indice: number } | null {
  const idx = m.hallazgos.map((_, i) => i).filter((i) => i !== evitar || m.hallazgos.length === 1);
  for (const i of barajar(idx, rnd)) {
    const h = m.hallazgos[i];
    const tipos = barajar(['centro', 'tipo', 'resuelve'], rnd);
    for (const t of tipos) {
      let q: PreguntaAnalisis | null = null;
      if (t === 'centro' && h.centro !== undefined) {
        const menor = !!h.centroMenor;
        const buena = nombrePc(h.centro, menor);
        const otros = [1, 2, 5, 7, 9, 10, 11].map((s) => nombrePc(h.centro! + s, rnd() < 0.3 ? !menor : menor));
        q = armar(
          `${rangoCompases(h.desde, h.hasta)}: ${h.acordes.join(' · ')}. ¿A qué centro tonal apuntan?`,
          buena,
          [...otros, ...m.centros.map((c) => c.nombre)],
          `Apuntan a ${buena}: ${h.titulo}.`,
          h,
          rnd,
        );
      } else if (t === 'tipo') {
        q = armar(
          `${rangoCompases(h.desde, h.hasta)}: ${h.acordes.join(' · ')}. ¿Qué es?`,
          TIPO_NOMBRE[h.tipo],
          Object.values(TIPO_NOMBRE),
          `${TIPO_NOMBRE[h.tipo]}. ${h.titulo}.`,
          h,
          rnd,
        );
      } else if (t === 'resuelve' && (h.tipo === 'VI' || h.tipo === 'iiV' || h.tipo === 'iiVI' || h.tipo === 'iiVi') && h.acordes.length >= 2) {
        const dest = h.acordes[h.tipo === 'VI' ? 1 : h.acordes.length - 1];
        const dom = h.acordes[h.tipo === 'VI' ? 0 : h.acordes.length - 2];
        const resto = m.hallazgos.flatMap((x) => x.acordes);
        q = armar(
          `En ${rangoCompases(h.desde, h.hasta)}: ¿qué acorde resuelve a ${dest}?`,
          dom,
          resto,
          `${dom} → ${dest}: ${h.titulo}.`,
          h,
          rnd,
        );
      }
      if (q) return { q, indice: i };
    }
  }
  return null;
}
