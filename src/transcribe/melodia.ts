import type { DetectedNote } from './pitch';

/**
 * De muchas notas simultáneas a la línea del solista.
 *
 * Un transcriptor polifónico (el modelo de IA) devuelve TODO lo que suena: el solo, los acordes del piano, el bajo.
 * Acá se elige la melodía con tres ideas simples:
 *  1. el solista toca dentro del registro de su instrumento y más fuerte que el acompañamiento;
 *  2. un acorde son varias notas que arrancan juntas: se descarta, salvo que una destaque claramente por encima;
 *  3. un solista toca de a una nota: si dos se pisan, queda la más fuerte, con preferencia por la más cercana a la anterior.
 * Es una heurística: sirve cuando el solista está claramente por encima de la base; no separa audio.
 */
export interface NotaPoli {
  start: number;
  end: number;
  /** Nota MIDI entera (concierto). */
  midi: number;
  /** 0..1, la fuerza que da el modelo. */
  amp: number;
}

export interface OpcionesSolista {
  /** Registro del instrumento (MIDI, concierto). */
  minMidi: number;
  maxMidi: number;
  /** Se descartan las notas con menos de esta fracción de la amplitud típica (percentil 90). */
  minRel?: number;
  /** Ventana (s) en la que varias notas que arrancan juntas se consideran un acorde. */
  ventanaAcorde?: number;
  /** Un acorde se descarta salvo que su nota más fuerte supere a la segunda por este factor. */
  destacar?: number;
}

const percentil = (v: number[], p: number) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))];
};

/** Une las repeticiones del mismo tono con menos de `hueco` s entre una y otra (re-ataques por vibrato). */
function unirReataques(notes: NotaPoli[], hueco = 0.06): NotaPoli[] {
  const out: NotaPoli[] = [];
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    let prev: NotaPoli | undefined;
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].midi === n.midi) {
        prev = out[i];
        break;
      }
    }
    // sólo si la anterior ya terminó y la nueva no es un ataque más fuerte (eso es una nota repetida, no una continuación); si se pisan son dos fuentes distintas, no una nota con vibrato
    if (prev && n.start >= prev.end - 0.01 && n.start - prev.end < hueco && n.amp <= prev.amp * 1.15) {
      prev.end = Math.max(prev.end, n.end);
      prev.amp = Math.max(prev.amp, n.amp);
    } else out.push({ ...n });
  }
  return out;
}

export function elegirSolista(todas: NotaPoli[], o: OpcionesSolista): DetectedNote[] {
  const ventana = o.ventanaAcorde ?? 0.05;
  const destacar = o.destacar ?? 1.3;
  // 1. registro del instrumento
  let notas = todas.filter((n) => n.midi >= o.minMidi && n.midi <= o.maxMidi && n.end > n.start);
  if (!notas.length) return [];
  // 1b. fuerza relativa: lo flojo respecto de lo típico del tramo es acompañamiento o ruido
  const ref = percentil(notas.map((n) => n.amp), 0.9);
  notas = unirReataques(notas).filter((n) => n.amp >= ref * (o.minRel ?? 0.6));
  notas.sort((a, b) => a.start - b.start || b.amp - a.amp);

  // 2. acordes: grupos de ≥ 3 notas distintas que arrancan casi juntas
  const quedan: NotaPoli[] = [];
  for (let i = 0; i < notas.length; ) {
    let j = i + 1;
    while (j < notas.length && notas[j].start - notas[i].start <= ventana) j++;
    const grupo = notas.slice(i, j);
    if (new Set(grupo.map((n) => n.midi)).size >= 3) {
      const [a, b] = [...grupo].sort((x, y) => y.amp - x.amp);
      if (a.amp >= b.amp * destacar) quedan.push(a); // el solista por encima del acorde
    } else quedan.push(...grupo);
    i = j;
  }

  // 3. monofonía: si dos notas se pisan, queda la más fuerte (y la más cercana a la anterior)
  const out: NotaPoli[] = [];
  for (const n of quedan) {
    const p = out[out.length - 1];
    if (!p) {
      out.push(n);
      continue;
    }
    const pisa = Math.min(p.end, n.end) - n.start;
    if (pisa <= 0.4 * Math.min(p.end - p.start, n.end - n.start)) {
      out.push(n);
      continue;
    }
    // un ataque nuevo, no mucho más flojo, corta a la nota anterior (una nota larga de fondo no tapa la melodía)
    if (n.start - p.start >= 0.06 && n.amp >= 0.7 * p.amp) {
      out.push(n);
      continue;
    }
    const antes = out[out.length - 2];
    const cerca = (m: NotaPoli) => (antes ? 0.15 * (1 - Math.min(12, Math.abs(m.midi - antes.midi)) / 12) : 0);
    if (n.amp + cerca(n) > p.amp + cerca(p)) out[out.length - 1] = n;
  }
  // las que quedaron no se pisan entre sí: se recorta el final al comienzo de la siguiente
  return out.map((n, i) => ({
    start: n.start,
    end: i + 1 < out.length ? Math.min(n.end, out[i + 1].start) : n.end,
    midi: n.midi,
    cents: 0,
    strength: Math.max(0, Math.min(1, n.amp)),
  }));
}
