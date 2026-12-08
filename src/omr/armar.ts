/**
 * De lo que lee el lector de partituras (MusicXML de las notas + los textos sobre cada pentagrama) al texto de la carga masiva.
 * El MusicXML trae los compases y la melodía; los acordes vienen del OCR, que en una hoja manuscrita sale sucio: se limpian las
 * confusiones típicas, cada acorde se ubica en su compás por su posición horizontal y un compás sin símbolo sigue con el acorde anterior.
 */
import { leerXml, musicXmlATexto, type Nodo, type TemaMusicXml } from '../content/musicxml';
import { parseChord } from '../theory/chords';
import type { PaginaLeida } from './leer';

const ACC: Record<string, string> = { '♯': '#', '$': '#', '＃': '#', '♭': 'b' };

/** Un texto del OCR → símbolo de acorde que la app entienda, o null. */
export function normalizarAcorde(crudo: string): string | null {
  let s = crudo.trim().replace(/[\s·.,;:'"`´()[\]{}（）]+$/g, '').replace(/^[\s·.,;:'"`´()[\]{}（）]+/g, '');
  if (!s) return null;
  s = s.replace(/[♯$＃♭]/g, (c) => ACC[c]);
  const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(s);
  if (!m) return null;
  const raiz = m[1].toUpperCase() + m[2];
  let r = m[3];
  r = r
    .replace(/[△∆▵Δ^]/g, 'Δ')
    .replace(/[~_—–−]/g, '-')
    .replace(/=/g, '')
    .replace(/\?/g, '7')
    .replace(/^[4AsS]7?$/, 'Δ7') // «A47», «DA7», «Cs7» son △7 escritos a mano
    .replace(/^[4AsS](?=7)/, 'Δ')
    .replace(/(?<=7)6(?=[59])/g, 'b') // «7b9» leído «769»
    .replace(/(?<=b)[sS]/g, '5')
    .replace(/(?<=[b#])[qgQ]/g, '9')
    .replace(/(?<=-7)[6b]?[sS5]$/g, 'b5')
    .replace(/[^0-9#b\-Δ+oø/dimajsu]/g, '');
  if (r.startsWith('Δ') && !/\d/.test(r)) r = 'Δ7';
  if (/^7b5$/.test(r)) r = '-7b5'; // el «-» fino se pierde en el OCR; en un cifrado de jazz «7b5» suelto es casi siempre un ii semidisminuido
  for (const cand of [raiz + r, raiz + r.replace(/\/.*$/, ''), raiz + r.replace(/[^0-9#b\-Δ]/g, ''), raiz + (/^[-m]/.test(r) ? '-7' : '')]) {
    if (!cand || cand === raiz) continue;
    try {
      parseChord(cand);
      return cand;
    } catch { /* probar la siguiente */ }
  }
  try {
    parseChord(raiz);
    return raiz;
  } catch {
    return null;
  }
}

/** Parte un texto con varios acordes pegados («F#-7 F7», «E-7Eb7») en piezas, con la posición relativa (0–1) de cada una. */
export function partirAcordes(t: string): { texto: string; pos: number }[] {
  const piezas: { texto: string; ini: number; fin: number }[] = [];
  const re = /[A-Ga-g][#b♯♭$]?[^\sA-G]*(?:b[^\sA-G]*)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    if (!m[0]) { re.lastIndex++; continue; }
    piezas.push({ texto: m[0], ini: m.index, fin: m.index + m[0].length });
  }
  const largo = Math.max(1, t.length);
  return piezas.map((p) => ({ texto: p.texto, pos: (p.ini + p.fin) / 2 / largo }));
}

interface Medida { idx: number; lo: number | null; hi: number | null }

const hijosDe = (n: Nodo, tag: string) => n.hijos.filter((h) => h.tag === tag);

export interface TemaLeido extends TemaMusicXml {
  /** Lo que se leyó del papel donde hubo dudas, por compás. */
  dudas: string[];
}

/** Arma el tema (texto de carga masiva + avisos) a partir de la lectura de una página. */
export function armarTemaLeido(l: PaginaLeida, nombreArchivo = ''): TemaLeido | string {
  const raiz = leerXml(l.musicXml);
  if (typeof raiz === 'string') return 'El lector devolvió una partitura que no pude abrir.';
  const parte = hijosDe(raiz, 'part')[0];
  if (!parte) return 'El lector no encontró ninguna parte con música.';
  const compases = hijosDe(parte, 'measure');

  // posición horizontal (en la página, 0–1) de cada compás: la de sus notas
  const { x0: cx0, x1: cx1 } = l.recorte;
  const aPagina = (x: number) => cx0 + x * (cx1 - cx0);
  let k = 0;
  const medidas: Medida[] = compases.map((m, idx) => {
    const xs: number[] = [];
    for (const n of m.hijos) if (n.tag === 'note') { const x = l.columnas[k++]; if (typeof x === 'number') xs.push(aPagina(x)); }
    return { idx, lo: xs.length ? Math.min(...xs) : null, hi: xs.length ? Math.max(...xs) : null };
  });

  // renglones: un compás que empieza más a la izquierda que el anterior abre otro. Los compases sin posición (sólo silencios) pegados
  // antes de un corte pueden ser el final de ese renglón o el comienzo del siguiente: se elige lo que deja renglones más parejos
  const cortes: number[] = [0];
  let ult = -1;
  medidas.forEach((m, i) => {
    if (m.lo === null) return;
    if (ult >= 0 && m.lo < ult - 0.05) cortes.push(i);
    ult = m.lo;
  });
  const largos = cortes.map((c, i) => (cortes[i + 1] ?? medidas.length) - c).sort((x, y) => x - y);
  const tipico = largos[Math.floor(largos.length / 2)] ?? 4;
  for (let i = 1; i < cortes.length; i++) {
    let mejor = cortes[i];
    for (let j = cortes[i] - 1; j > cortes[i - 1] && medidas[j].lo === null; j--) {
      if (Math.abs(j - cortes[i - 1] - tipico) < Math.abs(mejor - cortes[i - 1] - tipico)) mejor = j;
    }
    cortes[i] = mejor;
  }
  const sistemas: Medida[][] = cortes.map((c, i) => medidas.slice(c, cortes[i + 1] ?? medidas.length));
  const av: string[] = [];
  const dudas: string[] = [];
  const acordes: { en: number; sym: string }[][] = medidas.map(() => []);

  if (sistemas.length !== l.pentagramas.length) {
    av.push(`Encontré ${l.pentagramas.length} pentagramas pero ${sistemas.length} renglones de compases: no pude ubicar los acordes en sus compases, escribilos en la grilla`);
  } else {
    sistemas.forEach((sis, s) => {
      // límites de cada compás: a mitad de camino entre la última nota de uno y la primera del siguiente
      const p = l.pentagramas[s];
      const izq = aPagina(p.cx - p.w / 2);
      const der = aPagina(p.cx + p.w / 2);
      const lo = sis.map((m) => m.lo), hi = sis.map((m) => m.hi);
      // un compás sin notas (sólo silencios) no tiene posición: se lo pone a mitad de camino entre sus vecinos con notas
      for (let i = 0; i < sis.length; i++) {
        if (lo[i] !== null) continue;
        let a = i - 1;
        while (a >= 0 && hi[a] === null) a--;
        let b = i + 1;
        while (b < sis.length && lo[b] === null) b++;
        const x0 = a >= 0 ? (hi[a] as number) : izq;
        const x1 = b < sis.length ? (lo[b] as number) : der;
        const c = x0 + ((x1 - x0) * (i - a)) / (b - a);
        lo[i] = c;
        hi[i] = c;
      }
      const corte = (i: number) => (i < 0 ? izq : i >= sis.length - 1 ? der : ((hi[i] as number) + (lo[i + 1] as number)) / 2);
      for (const t of l.textos.filter((x) => x.staff === s && !/[[\],]/.test(x.text))) {
        const w = t.x1 - t.x0;
        for (const pz of partirAcordes(t.text)) {
          const sym = normalizarAcorde(pz.texto);
          const x = t.x0 + pz.pos * w;
          let ci = 0;
          while (ci < sis.length - 1 && x >= corte(ci)) ci++;
          if (!sym) {
            if (/^[A-Ga-g]/.test(pz.texto)) dudas.push(`Compás ${sis[ci].idx + 1}: leí «${pz.texto}» y no lo entendí`);
            continue;
          }
          if (sym !== pz.texto) dudas.push(`Compás ${sis[ci].idx + 1}: leí «${pz.texto}» y puse ${sym}`);
          const ini = corte(ci - 1), fin = corte(ci);
          acordes[sis[ci].idx].push({ en: Math.min(0.99, Math.max(0, (x - ini) / Math.max(1e-6, fin - ini))), sym });
        }
      }
    });
  }
  // los acordes de un compás en el orden en que están escritos; el primero vale desde el comienzo del compás
  for (const a of acordes) {
    a.sort((x, y) => x.en - y.en);
    if (a.length) a[0].en = 0;
    // dos acordes muy pegados son uno solo mal partido: se queda el último
    for (let i = a.length - 2; i >= 0; i--) if (a[i + 1].en - a[i].en < 0.2) a.splice(i, 1);
    if (a.length > 4) a.length = 4;
  }
  // el primer acorde del tema vale desde el compás 1 (si el primer símbolo aparece más adelante, se arrastra hacia atrás)
  const primero = acordes.findIndex((a) => a.length);
  if (primero > 0) { acordes[0].push({ en: 0, sym: acordes[primero][0].sym }); av.push(`Los primeros ${primero} compases no tenían acorde legible: puse el del compás ${primero + 1}`); }

  const r = musicXmlATexto(l.musicXml, nombreArchivo, { acordes, tolerante: true });
  if (typeof r === 'string') return r;
  const sinAcorde = acordes.filter((a) => !a.length).length;
  if (sinAcorde) av.push(`${sinAcorde} compases no tienen símbolo leído: siguen con el acorde anterior (revisalos con la partitura al lado)`);
  av.push('La lectura es automática y puede equivocarse (con letra manuscrita sobre todo en las notas): repasá notas y acordes contra la partitura antes de usarla');
  return { ...r, avisos: [...av, ...r.avisos], dudas };
}
