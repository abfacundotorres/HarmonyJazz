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

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const aXml = (n: Nodo): string => {
  const at = Object.entries(n.attrs).map(([k, v]) => ` ${k}="${esc(v).replace(/"/g, '&quot;')}"`).join('');
  return n.hijos.length ? `<${n.tag}${at}>${n.hijos.map(aXml).join('')}</${n.tag}>` : n.texto.trim() ? `<${n.tag}${at}>${esc(n.texto.trim())}</${n.tag}>` : `<${n.tag}${at}/>`;
};
const nota = (n: Nodo) => n.tag === 'note' && !hijosDe(n, 'chord').length && !hijosDe(n, 'grace').length;
const durNota = (n: Nodo) => Number(hijosDe(n, 'duration')[0]?.texto) || 0;

/** Parte un compás en `k` compases de `lleno` de duración, si las notas caen exactamente en esos límites. */
function partirCompas(m: Nodo, lleno: number, k: number): Nodo[] | null {
  const piezas: Nodo[] = Array.from({ length: k }, () => ({ tag: 'measure', attrs: {}, hijos: [], texto: '' }));
  let acum = 0;
  let actual = 0;
  for (const h of m.hijos) {
    if (h.tag === 'barline' && h.attrs.location === 'right') { piezas[k - 1].hijos.push(h); continue; }
    if (h.tag === 'barline' && h.attrs.location === 'left') { piezas[0].hijos.push(h); continue; }
    if (nota(h)) {
      const d = durNota(h);
      const lim = lleno * (actual + 1);
      if (actual < k - 1 && acum + d > lim + 0.01 * lleno) {
        // la nota cruza el límite: se corta del lado que deja el compás más cerca de lleno (el lector a veces lee mal una duración)
        if (acum + d - lim < lim - acum) { acum += d; piezas[actual].hijos.push(h); actual++; continue; }
        actual++;
        acum += d;
        piezas[actual].hijos.push(h);
        continue;
      }
      acum += d;
      piezas[actual].hijos.push(h);
      if (Math.abs(acum - lim) <= 0.01 * lleno && actual < k - 1) actual++;
    } else piezas[actual].hijos.push(h);
  }
  return actual === k - 1 && Math.abs(acum - lleno * k) <= 0.15 * lleno * k ? piezas : null;
}

/** Dónde está un compás en la página (fracciones 0–1 de la imagen leída), con lugar arriba para los acordes. */
export interface Zona { x0: number; x1: number; y0: number; y1: number }

export interface TemaLeido extends TemaMusicXml {
  /** Una zona por compás de la grilla (vacía si no se pudieron ubicar). */
  zonas: Zona[];
  /** Lo que se leyó del papel donde hubo dudas, por compás. */
  dudas: string[];
}

interface Renglon {
  sis: Medida[];
  izq: number;
  der: number;
  lo: (number | null)[];
  hi: (number | null)[];
  /** Posición (x de la página) del límite derecho del compás `i` del renglón (-1 = el borde izquierdo). */
  corte: (i: number) => number;
}

/** Arma el tema (texto de carga masiva + avisos) a partir de la lectura de una página. */
export function armarTemaLeido(l: PaginaLeida, nombreArchivo = '', yaDividido = false): TemaLeido | string {
  const raiz = leerXml(l.musicXml);
  if (typeof raiz === 'string') return 'El lector devolvió una partitura que no pude abrir.';
  const parte = hijosDe(raiz, 'part')[0];
  if (!parte) return 'El lector no encontró ninguna parte con música.';
  const compases = hijosDe(parte, 'measure');

  // posición horizontal (en la página, 0–1) de cada compás: la de sus notas
  const { x0: cx0, x1: cx1, y0: cy0, y1: cy1 } = l.recorte;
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
  const casillas: { desde: number; hasta: number; numero: 1 | 2 }[] = [];
  const omitir = new Set<number>();

  const ys = l.pentagramas.map((p) => cy0 + p.cy * (cy1 - cy0)).sort((a, b) => a - b);
  // cuánto se puede alejar algo de su pentagrama: la mitad de la separación entre pentagramas (con uno solo, bastante)
  const holgura = ys.length > 1 ? Math.max(0.02, Math.min(...ys.slice(1).map((y, i) => y - ys[i])) * 0.6) : 0.35;
  const renglones: Renglon[] | null = sistemas.length === l.pentagramas.length
    ? sistemas.map((sis, s) => {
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
      // límites de cada compás: a mitad de camino entre la última nota de uno y la primera del siguiente
      const corte = (i: number) => (i < 0 ? izq : i >= sis.length - 1 ? der : ((hi[i] as number) + (lo[i + 1] as number)) / 2);
      return { sis, izq, der, lo, hi, corte };
    })
    : null;
  // el lector a veces junta varios compases en uno (no ve las barras): si mi propio detector ve más compases en un renglón y las
  // duraciones cierran exactamente, se reparten
  if (!yaDividido && renglones && l.compasesVistos?.length) {
    const lleno0 = (() => {
      const at = hijosDe(compases[0] ?? raiz, 'attributes');
      const dv = Number(at.map((a) => hijosDe(a, 'divisions')[0]?.texto).find(Boolean) ?? 1) || 1;
      const t = at.map((a) => hijosDe(a, 'time')[0]).find(Boolean);
      return dv * (t ? (Number(hijosDe(t, 'beats')[0]?.texto) * 4) / (Number(hijosDe(t, 'beat-type')[0]?.texto) || 4) : 4);
    })();
    let cambio = 0;
    const reemplazo = new Map<Nodo, Nodo[]>();
    renglones.forEach((r, s) => {
      const top = cy0 + (l.pentagramas[s].cy - l.pentagramas[s].h / 2) * (cy1 - cy0);
      const visto = [...l.compasesVistos!].sort((a, b) => Math.abs(a.y - top) - Math.abs(b.y - top))[0];
      if (!visto || Math.abs(visto.y - top) > holgura || visto.n <= r.sis.length) return;
      let faltan = visto.n - r.sis.length;
      const cand = r.sis.map((m) => compases[m.idx]).map((m) => ({ m, k: Math.round(m.hijos.filter(nota).reduce((t, n) => t + durNota(n), 0) / lleno0) })).filter((c) => c.k >= 2).sort((a, b) => b.k - a.k);
      for (const c of cand) {
        if (faltan <= 0) break;
        const k = Math.min(c.k, faltan + 1);
        const partes = partirCompas(c.m, lleno0, k);
        if (!partes) continue;
        reemplazo.set(c.m, partes);
        faltan -= k - 1;
        cambio += k - 1;
      }
    });
    if (cambio) {
      parte.hijos = parte.hijos.flatMap((h) => reemplazo.get(h) ?? [h]);
      parte.hijos.filter((h) => h.tag === 'measure').forEach((m, i) => { m.attrs.number = String(i + 1); });
      const r2 = armarTemaLeido({ ...l, musicXml: aXml(raiz) }, nombreArchivo, true);
      if (typeof r2 !== 'string') r2.avisos.unshift(`El lector había juntado compases: repartí ${cambio} según las barras que veo en la imagen`);
      return r2;
    }
  }
  const compasDe = (r: Renglon, x: number) => {
    let ci = 0;
    while (ci < r.sis.length - 1 && x >= r.corte(ci)) ci++;
    return ci;
  };

  if (!renglones) {
    av.push(`Encontré ${l.pentagramas.length} pentagramas pero ${sistemas.length} renglones de compases: no pude ubicar los acordes en sus compases, escribilos en la grilla`);
  } else {
    renglones.forEach((r, s) => {
      for (const t of l.textos.filter((x) => x.staff === s && !/[[\],]/.test(x.text))) {
        const w = t.x1 - t.x0;
        for (const pz of partirAcordes(t.text)) {
          const sym = normalizarAcorde(pz.texto);
          const x = t.x0 + pz.pos * w;
          const ci = compasDe(r, x);
          if (!sym) {
            if (/^[A-Ga-g]/.test(pz.texto)) dudas.push(`Compás ${r.sis[ci].idx + 1}: leí «${pz.texto}» y no lo entendí`);
            continue;
          }
          if (sym !== pz.texto) dudas.push(`Compás ${r.sis[ci].idx + 1}: leí «${pz.texto}» y puse ${sym}`);
          const ini = r.corte(ci - 1), fin = r.corte(ci);
          acordes[r.sis[ci].idx].push({ en: Math.min(0.99, Math.max(0, (x - ini) / Math.max(1e-6, fin - ini))), sym });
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

  // repeticiones: el lector (homr) lee los |: y :| pero no los corchetes de «1.» y «2.», que se detectaron en la imagen
  const hasta: number[] = [];
  compases.forEach((m, i) => {
    for (const b of hijosDe(m, 'barline')) if (hijosDe(b, 'repeat').some((r) => r.attrs.direction === 'backward')) hasta.push(i);
  });
  if (renglones && l.casillas?.length) {
    const inicios: number[] = [];
    // un corchete va sobre el primer pentagrama que tiene debajo
    const techos = renglones.map((_, s) => cy0 + (l.pentagramas[s].cy - l.pentagramas[s].h / 2) * (cy1 - cy0));
    for (const c of [...l.casillas].sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
      let s = -1;
      for (let i = 0; i < techos.length; i++) if (techos[i] >= c.y - 0.004 && (s < 0 || techos[i] < techos[s])) s = i;
      if (s < 0 || techos[s] - c.y > holgura * 1.5) continue;
      // el corchete nace en la barra de compás: el compás es el primero cuya primera nota queda a su derecha
      const rs = renglones[s];
      let ci = rs.lo.findIndex((x) => x !== null && x >= c.x0 - 0.006);
      if (ci < 0) ci = compasDe(rs, c.x0 + 0.012);
      inicios.push(rs.sis[ci].idx);
    }
    inicios.sort((a, b) => a - b);
    for (let i = 0; i < inicios.length; i++) {
      const s1 = inicios[i];
      const r = hasta.find((h) => h >= s1);
      const sig = inicios[i + 1];
      const fin1 = r !== undefined && (sig === undefined || r < sig) ? r : sig !== undefined ? sig - 1 : undefined;
      if (fin1 === undefined) { av.push(`Vi un corchete de casilla en el compás ${s1 + 1} pero no su repetición: lo ignoré`); continue; }
      const n = fin1 - s1 + 1;
      const s2 = fin1 + 1;
      const fin2 = Math.min(compases.length - 1, s2 + n - 1);
      if (s2 > fin2) { av.push('Vi la 1.ª casilla pero no hay compases después para la 2.ª'); continue; }
      casillas.push({ desde: s1, hasta: fin1, numero: 1 }, { desde: s2, hasta: fin2, numero: 2 });
      av.push(`Casilla 1.ª: compases ${s1 + 1}–${fin1 + 1}; casilla 2.ª: compases ${s2 + 1}–${fin2 + 1}`);
      if (sig !== undefined && sig <= fin2 + 1) i++; // el corchete siguiente era la 2.ª casilla
    }
  }

  // lo que no es parte del tema: una introducción o anacrusa sin acorde antes del primer símbolo, y las indicaciones sin acorde y
  // con compases incompletos que quedan después del último (por ejemplo la repetición «tocá otra vez» entre paréntesis)
  const primero = acordes.findIndex((a) => a.length);
  if (primero > 0) {
    for (let i = 0; i < primero; i++) omitir.add(i);
    av.push(primero === 1 ? 'El compás 1 no tiene acorde (es una introducción o anacrusa): lo dejé afuera de la grilla' : `Los primeros ${primero} compases no tienen acorde (introducción): los dejé afuera de la grilla`);
  }
  const ultimoAcorde = acordes.map((a) => a.length > 0).lastIndexOf(true);
  const attrs = hijosDe(compases[0] ?? raiz, 'attributes');
  const divisiones = Number(attrs.map((a) => hijosDe(a, 'divisions')[0]?.texto).find(Boolean) ?? 1) || 1;
  const tiempo = attrs.map((a) => hijosDe(a, 'time')[0]).find(Boolean);
  const lleno = divisiones * (tiempo ? (Number(hijosDe(tiempo, 'beats')[0]?.texto) * 4) / (Number(hijosDe(tiempo, 'beat-type')[0]?.texto) || 4) : 4);
  const duracion = (m: Nodo) => hijosDe(m, 'note').filter((n) => !hijosDe(n, 'chord').length && !hijosDe(n, 'grace').length).reduce((t, n) => t + (Number(hijosDe(n, 'duration')[0]?.texto) || 0), 0);
  let sobran = 0;
  for (let i = compases.length - 1; i > ultimoAcorde && duracion(compases[i]) < lleno * 0.9; i--) {
    omitir.add(i);
    sobran++;
  }
  if (sobran) av.push(`Los últimos ${sobran} compases no tenían acorde y estaban incompletos (una indicación de repetición): los dejé afuera de la grilla`);

  const r = musicXmlATexto(l.musicXml, nombreArchivo, { acordes, tolerante: true, omitir, casillas });
  if (typeof r === 'string') return r;
  const sinAcorde = acordes.filter((a, i) => !a.length && !omitir.has(i)).length;
  if (sinAcorde) av.push(`${sinAcorde} compases no tienen símbolo leído: siguen con el acorde anterior (revisalos con la partitura al lado)`);
  av.push('La lectura es automática y puede equivocarse (con letra manuscrita sobre todo en las notas): repasá notas y acordes contra la partitura antes de usarla');
  // dónde está cada compás de la grilla en la página (para mostrar el recorte al revisar)
  const zonas: Zona[] = [];
  if (renglones) {
    const lista: { idx: number; z: Zona }[] = [];
    renglones.forEach((rg, s) => {
      const p = l.pentagramas[s];
      const yc = cy0 + p.cy * (cy1 - cy0), h = p.h * (cy1 - cy0);
      rg.sis.forEach((m, i) => {
        if (omitir.has(m.idx)) return;
        lista.push({ idx: m.idx, z: { x0: i === 0 ? rg.izq : rg.corte(i - 1), x1: rg.corte(i), y0: Math.max(0, yc - h * 2.1), y1: Math.min(1, yc + h * 0.75) } });
      });
    });
    lista.sort((a, b) => a.idx - b.idx);
    if (lista.length === (r.doc?.bars.length ?? -1)) zonas.push(...lista.map((x) => x.z));
  }
  return { ...r, avisos: [...av, ...r.avisos], dudas, zonas };
}
