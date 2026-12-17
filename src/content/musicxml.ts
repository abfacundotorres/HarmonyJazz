/**
 * Importar un MusicXML (el que exportan MuseScore, Finale, Sibelius, o las apps que leen partituras de un PDF o una foto) como
 * un tema de la app: acordes por compás, melodía y datos (tonalidad, tempo, compás). Se desarrolla en el texto de la
 * «Carga masiva», así pasa por la misma revisión antes de guardarse y después se edita en la grilla.
 * Funciones puras (sin DOM): un lector de XML mínimo, el desarrollo de repeticiones y finales, y la cuantización a corcheas.
 */
import { parseChord } from '../theory/chords';
import { type ChartDoc, compileDoc, type DocBar, unrollOrder } from './chartDoc';

// ───────────────────────── XML mínimo ─────────────────────────

export interface Nodo {
  tag: string;
  attrs: Record<string, string>;
  hijos: Nodo[];
  texto: string;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e.toLowerCase()] ?? m;
  });

/** Lee un XML bien formado a un árbol. Devuelve un mensaje si no se puede. */
export function leerXml(src: string): Nodo | string {
  const limpio = src.replace(/^﻿/, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/gi, '');
  const raiz: Nodo = { tag: '#raiz', attrs: {}, hijos: [], texto: '' };
  const pila: Nodo[] = [raiz];
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g;
  let m: RegExpExecArray | null;
  let fin = 0;
  while ((m = re.exec(limpio))) {
    fin = re.lastIndex;
    const actual = pila[pila.length - 1];
    if (m[2]) {
      if (m[1]) {
        if (pila.length < 2 || actual.tag !== m[2]) return 'El archivo no es un XML válido (etiquetas mal cerradas)';
        pila.pop();
      } else {
        const attrs: Record<string, string> = {};
        for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decodificar(a[2] ?? a[3] ?? '');
        const n: Nodo = { tag: m[2], attrs, hijos: [], texto: '' };
        actual.hijos.push(n);
        if (!m[4]) pila.push(n);
        if (pila.length > 64) return 'El archivo no es un XML válido (demasiado anidado)';
      }
    } else if (m[5] !== undefined) actual.texto += m[5];
    else if (m[6] !== undefined) actual.texto += decodificar(m[6]);
  }
  if (pila.length !== 1 || fin < limpio.trimEnd().length) return 'El archivo no es un XML válido';
  return raiz.hijos[0] ?? 'El archivo no es un XML válido';
}

const hijo = (n: Nodo | undefined, tag: string) => n?.hijos.find((h) => h.tag === tag);
const hijos = (n: Nodo | undefined, tag: string) => n?.hijos.filter((h) => h.tag === tag) ?? [];
const txt = (n: Nodo | undefined, tag: string) => hijo(n, tag)?.texto.trim();
const num = (n: Nodo | undefined, tag: string) => {
  const t = txt(n, tag);
  const v = t === undefined || t === '' ? NaN : Number(t);
  return Number.isFinite(v) ? v : undefined;
};

// ───────────────────────── .mxl (zip) ─────────────────────────

/** Saca el XML principal de un .mxl (zip con `META-INF/container.xml`). */
export async function leerMxl(buf: ArrayBuffer): Promise<string> {
  const b = new Uint8Array(buf);
  const dv = new DataView(buf);
  const u16 = (o: number) => dv.getUint16(o, true);
  const u32 = (o: number) => dv.getUint32(o, true);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) if (u32(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El .mxl no es un zip válido');
  const total = u16(eocd + 10);
  let o = u32(eocd + 16);
  const entradas = new Map<string, { metodo: number; comp: number; local: number }>();
  const dec = new TextDecoder();
  for (let k = 0; k < total; k++) {
    if (u32(o) !== 0x02014b50) throw new Error('El .mxl no es un zip válido');
    const nombre = dec.decode(b.subarray(o + 46, o + 46 + u16(o + 28)));
    entradas.set(nombre, { metodo: u16(o + 10), comp: u32(o + 20), local: u32(o + 42) });
    o += 46 + u16(o + 28) + u16(o + 30) + u16(o + 32);
  }
  const sacar = async (nombre: string): Promise<string> => {
    const e = entradas.get(nombre);
    if (!e) throw new Error(`Al .mxl le falta ${nombre}`);
    const ini = e.local + 30 + u16(e.local + 26) + u16(e.local + 28);
    const datos = b.subarray(ini, ini + e.comp);
    if (e.metodo === 0) return dec.decode(datos);
    if (e.metodo !== 8) throw new Error('El .mxl usa una compresión que no entiendo');
    const flujo = new Blob([datos as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const out = await new Response(flujo).arrayBuffer();
    if (out.byteLength > 20_000_000) throw new Error('El archivo es demasiado grande');
    return dec.decode(out);
  };
  const cont = leerXml(await sacar('META-INF/container.xml'));
  const ruta = typeof cont === 'string' ? undefined : (function buscar(n: Nodo): string | undefined {
    if (n.tag === 'rootfile' && n.attrs['full-path']) return n.attrs['full-path'];
    for (const h of n.hijos) { const r = buscar(h); if (r) return r; }
    return undefined;
  })(cont);
  if (!ruta) throw new Error('El .mxl no indica cuál es la partitura');
  return sacar(ruta);
}

// ───────────────────────── acordes ─────────────────────────

const KIND: Record<string, string> = {
  major: '', minor: 'm', augmented: '7#5', diminished: 'dim', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7',
  'diminished-seventh': 'dim7', 'augmented-seventh': '7#5', 'half-diminished': 'm7b5', 'major-minor': 'mMaj7', 'major-sixth': '6',
  'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'm9', 'dominant-11th': '7', 'major-11th': 'maj7',
  'minor-11th': 'm11', 'dominant-13th': '13', 'major-13th': 'maj13', 'minor-13th': 'm13', 'suspended-second': 'sus', 'suspended-fourth': 'sus',
  power: '', 'Neapolitan': '', Italian: '7', French: '7', German: '7',
};
const ALTERA = (n: number) => (n === 1 ? '#' : n === -1 ? 'b' : n === 2 ? '##' : n === -2 ? 'bb' : '');

/** El símbolo de un `<harmony>`, o null si no se entiende (con el aviso en `av`). */
function simboloAcorde(h: Nodo, av: Set<string>): string | null {
  const raiz = hijo(h, 'root');
  const paso = txt(raiz, 'root-step');
  if (!paso || !/^[A-G]$/.test(paso)) return null; // cifrado por funciones (I, IV…): no se importa
  const r = paso + ALTERA(num(raiz, 'root-alter') ?? 0);
  const kind = txt(h, 'kind') ?? 'major';
  if (kind === 'none') return null;
  if (!(kind in KIND)) av.add(`No conozco el tipo de acorde «${kind}»: lo dejé como acorde mayor`);
  const base = KIND[kind] ?? '';
  const bajo = hijo(h, 'bass');
  const bps = txt(bajo, 'bass-step');
  const slash = bps && /^[A-G]$/.test(bps) ? '/' + bps + ALTERA(num(bajo, 'bass-alter') ?? 0) : '';
  const alts = hijos(h, 'degree')
    .filter((d) => txt(d, 'degree-type') !== 'subtract')
    .map((d) => ({ v: num(d, 'degree-value'), a: num(d, 'degree-alter') ?? 0, t: txt(d, 'degree-type') }))
    .filter((d) => d.v !== undefined && (d.a !== 0 || d.t === 'add'))
    .map((d) => (d.a === 0 ? '' : ALTERA(d.a)) + d.v);
  const intentos = [r + base + alts.join('') + slash, r + base + alts.join(''), r + base + slash, r + base];
  for (const s of intentos) {
    try {
      parseChord(s);
      if (s !== intentos[0]) av.add(`Simplifiqué ${intentos[0]} a ${s} (la app no entiende ese acorde)`);
      return s;
    } catch { /* probar el siguiente */ }
  }
  av.add(`No pude entender el acorde ${intentos[0]}`);
  return null;
}

// ───────────────────────── compases ─────────────────────────

interface Nota { ini: number; fin: number; pitch: string | null; ligada: boolean }
interface Compas {
  /** Acordes con su posición (corcheas desde el comienzo del compás). */
  acordes: { en: number; sym: string }[];
  notas: Nota[];
  repiteDesde: boolean;
  repiteHasta: boolean;
  veces: number;
  finales: number[] | null;
  cierraFinal: boolean;
  omitido?: boolean;
  /** Marcas de salto (D.C., D.S., coda, fine) que trae el archivo en este compás. */
  marcas: Marcas;
}

export interface Marcas {
  segno?: string;
  coda?: string;
  tocoda?: string;
  dalsegno?: string;
  dacapo?: boolean;
  fine?: boolean;
}

/**
 * Orden en que se tocan los compases con D.C., D.S., coda y fine. `orden` es el recorrido con las repeticiones ya hechas (la primera pasada);
 * al llegar al primer D.C. o D.S. se salta al comienzo o al segno y se toca de corrido, SIN repeticiones (lo habitual) y con la 2.ª casilla
 * en lugar de la 1.ª. En esa segunda pasada, «fine» corta y «to coda» salta a la coda. Devuelve `null` si no hay saltos o no se pueden seguir.
 */
export function expandirSaltos(orden: number[], marcas: Marcas[], casilla: (number | null)[]): number[] | null {
  const p = orden.findIndex((ci) => marcas[ci].dacapo || marcas[ci].dalsegno);
  if (p < 0) return null;
  const m = marcas[orden[p]];
  let i = 0;
  if (!m.dacapo) {
    // el segno con ese nombre; si el nombre no coincide con ninguno, el primero que haya
    i = marcas.findIndex((x) => x.segno === m.dalsegno);
    if (i < 0) i = marcas.findIndex((x) => x.segno !== undefined);
  }
  if (i < 0) return null;
  const out = orden.slice(0, p + 1);
  let saltoCoda = false;
  // sin «fine» ni «to coda» que lo corte, se toca hasta el compás del salto: lo que viene después es la coda, que no suena
  const hastaElSalto = i <= orden[p];
  while (i < marcas.length) {
    if (hastaElSalto && !saltoCoda && i > orden[p]) break;
    if (casilla[i] !== 1) out.push(i);
    const x = marcas[i];
    if (x.fine) break;
    if (x.tocoda !== undefined && !saltoCoda) {
      const c = marcas.findIndex((y) => y.coda === x.tocoda);
      if (c >= 0) {
        saltoCoda = true;
        i = c;
        continue;
      }
    }
    i++;
    if (out.length > 1024) return null;
  }
  return out;
}

const MAYOR = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MENOR = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];

export interface TemaMusicXml {
  /** El texto en el formato de la carga masiva. */
  texto: string;
  /** Cosas que se simplificaron o no se pudieron importar. */
  avisos: string[];
  compases: number;
  conMelodia: boolean;
  /** La grilla con sus repeticiones y casillas (si el tema las tiene), para editarla como está escrita. */
  doc?: ChartDoc;
}

/** Pasa un MusicXML (texto) al texto de la carga masiva, o devuelve un mensaje de por qué no se puede. */
export interface OpcionesXml {
  /** Acordes ya leídos por otro medio (OCR), por compás del archivo: `en` va de 0 (comienzo del compás) a 1 (final). Reemplazan a los `<harmony>`. */
  acordes?: { en: number; sym: string }[][];
  /** Un compás que la app no soporta (o un cambio de compás) no rechaza el archivo: se toma como 4/4 y se avisa. */
  tolerante?: boolean;
  /** Compases del archivo (por posición) que no son parte del tema: una introducción o anacrusa sin acorde, indicaciones del final. */
  omitir?: Set<number>;
  /** Casillas 1.ª y 2.ª (por posición de compás del archivo) cuando el archivo no las trae: `desde`–`hasta` inclusive. */
  casillas?: { desde: number; hasta: number; numero: 1 | 2 }[];
}

export function musicXmlATexto(xml: string, nombreArchivo = '', op: OpcionesXml = {}): TemaMusicXml | string {
  try {
    return convertir(xml, nombreArchivo, op);
  } catch (e) {
    return (e as Error).message;
  }
}

function marcar(m: Marcas, a: Record<string, string>) {
  if (a.segno) m.segno = a.segno;
  if (a.coda) m.coda = a.coda;
  if (a.tocoda) m.tocoda = a.tocoda;
  if (a.dalsegno) m.dalsegno = a.dalsegno;
  if (a.dacapo === 'yes') m.dacapo = true;
  if (a.fine) m.fine = true;
}

function convertir(xml: string, nombreArchivo: string, op: OpcionesXml): TemaMusicXml | string {
  if (xml.length > 8_000_000) return 'El archivo es demasiado grande';
  const raiz = leerXml(xml);
  if (typeof raiz === 'string') return raiz;
  if (raiz.tag !== 'score-partwise') {
    return raiz.tag === 'score-timewise' ? 'Este MusicXML está organizado por compases (timewise); exportalo de nuevo como «partwise» o como .mxl' : 'Este archivo no parece un MusicXML';
  }
  const av = new Set<string>();
  const parte = hijo(raiz, 'part');
  if (!parte) return 'El MusicXML no tiene ninguna parte con música';
  if (hijos(raiz, 'part').length > 1) av.add('Tiene varias partes: se usó la primera');

  let compases: Compas[] = [];
  let divisiones = 1;
  let largo = op.tolerante ? 8 : 0; // corcheas por compás
  let metro: '4/4' | '3/4' | '6/8' | null = op.tolerante ? '4/4' : null;
  let fifths: number | undefined;
  let modo = 'major';
  let transp = 0;
  let tempo: number | undefined;
  let usoAnacrusa = false;

  hijos(parte, 'measure').forEach((m, idx) => {
    const c: Compas = { acordes: [], notas: [], repiteDesde: false, repiteHasta: false, veces: 2, finales: null, cierraFinal: false, marcas: {} };
    let pos = 0;
    let maximo = 0;
    let voz: string | null = null;
    const ev = (d: number) => (d * 2) / divisiones;
    for (const e of m.hijos) {
      if (e.tag === 'attributes') {
        const d = num(e, 'divisions');
        if (d && d > 0) divisiones = d;
        const k = hijo(e, 'key');
        if (k && fifths === undefined) {
          fifths = num(k, 'fifths');
          modo = txt(k, 'mode') ?? 'major';
        }
        const t = hijo(e, 'time');
        if (t) {
          const b = num(t, 'beats'), tipo = num(t, 'beat-type');
          const sig = b && tipo ? `${b}/${tipo}` : '';
          let nuevo = sig === '4/4' || sig === '2/2' ? '4/4' : sig === '3/4' ? '3/4' : sig === '6/8' ? '6/8' : null;
          if (!nuevo) {
            if (!op.tolerante) throw new Error(`El compás ${sig || '?'} no está soportado (la app trabaja en 4/4, 3/4 y 6/8)`);
            av.add(`Leí un compás de ${sig || '?'} que la app no soporta: lo tomé como 4/4, revisalo`);
            nuevo = '4/4';
          }
          if (metro && metro !== nuevo) {
            if (!op.tolerante) throw new Error('El tema cambia de compás a mitad de camino: la app todavía no lo soporta');
            av.add('Leí un cambio de compás a mitad del tema: lo ignoré');
            nuevo = metro;
          }
          metro = nuevo as '4/4' | '3/4' | '6/8';
          largo = metro === '4/4' ? 8 : 6;
        }
        const tr = hijo(e, 'transpose');
        if (tr && idx === 0) transp = (num(tr, 'chromatic') ?? 0) + 12 * (num(tr, 'octave-change') ?? 0);
      } else if (e.tag === 'direction') {
        const s = hijo(e, 'sound');
        const mt = hijo(hijo(e, 'direction-type'), 'metronome');
        if (tempo === undefined) {
          const t1 = s ? Number(s.attrs.tempo) : NaN;
          const t2 = mt && txt(mt, 'beat-unit') === 'quarter' ? num(mt, 'per-minute') : undefined;
          const t = Number.isFinite(t1) && t1 > 0 ? t1 : t2;
          if (t) tempo = Math.round(t);
        }
        if (s) marcar(c.marcas, s.attrs);
        // el dibujo del segno o de la coda también cuenta como marca (sin nombre: «segno» / «coda»)
        const dt = hijo(e, 'direction-type');
        if (dt && hijo(dt, 'segno') && c.marcas.segno === undefined) c.marcas.segno = 'segno';
        if (dt && hijo(dt, 'coda') && c.marcas.coda === undefined) c.marcas.coda = 'coda';
      } else if (e.tag === 'sound') {
        if (tempo === undefined && Number(e.attrs.tempo) > 0) tempo = Math.round(Number(e.attrs.tempo));
        marcar(c.marcas, e.attrs);
      } else if (e.tag === 'barline') {
        const rep = hijo(e, 'repeat');
        if (rep?.attrs.direction === 'forward') c.repiteDesde = true;
        if (rep?.attrs.direction === 'backward') { c.repiteHasta = true; if (Number(rep.attrs.times) > 1) c.veces = Number(rep.attrs.times); }
        const fin = hijo(e, 'ending');
        if (fin?.attrs.type === 'start') c.finales = (fin.attrs.number ?? '1').split(/[,\s]+/).map(Number).filter((n) => n > 0);
        if (fin && (fin.attrs.type === 'stop' || fin.attrs.type === 'discontinue')) c.cierraFinal = true;
      } else if (e.tag === 'harmony') {
        const s = simboloAcorde(e, av);
        if (s) c.acordes.push({ en: Math.round(ev(pos)), sym: s });
      } else if (e.tag === 'backup') pos -= num(e, 'duration') ?? 0;
      else if (e.tag === 'forward') pos += num(e, 'duration') ?? 0;
      else if (e.tag === 'note') {
        const dur = num(e, 'duration') ?? 0;
        const v = txt(e, 'voice') ?? '1';
        if (voz === null) voz = v;
        const esAcorde = !!hijo(e, 'chord');
        const gracia = !!hijo(e, 'grace');
        if (!gracia && !esAcorde && v === voz) {
          const p = hijo(e, 'pitch');
          let pitch: string | null = null;
          if (p) {
            const paso = txt(p, 'step') ?? 'C';
            const alt = num(p, 'alter') ?? 0;
            const oct = num(p, 'octave') ?? 4;
            pitch = paso + ALTERA(Math.round(alt)) + String(oct);
          }
          const ligada = hijos(e, 'tie').some((t) => t.attrs.type === 'stop');
          c.notas.push({ ini: Math.round(ev(pos)), fin: Math.round(ev(pos + dur)), pitch, ligada });
        } else if (!gracia && v !== voz) av.add('Hay más de una voz: se importó sólo la primera');
        if (!esAcorde && !gracia) pos += dur;
      }
      if (pos > maximo) maximo = pos;
    }
    // anacrusa: un primer compás corto se completa con silencios al comienzo
    if (idx === 0 && largo && ev(maximo) < largo - 0.5 && (m.attrs.implicit === 'yes' || ev(maximo) > 0)) {
      const falta = Math.round(largo - ev(maximo));
      if (falta > 0) {
        usoAnacrusa = true;
        for (const a of c.acordes) a.en += falta;
        if (c.acordes.length) c.acordes[0].en = 0; // el acorde de la anacrusa vale desde el comienzo del compás
        for (const n of c.notas) { n.ini += falta; n.fin += falta; }
      }
    }
    if (op.omitir?.has(idx)) c.omitido = true;
    const ext = op.acordes?.[idx];
    if (ext) {
      c.acordes = ext.map((a) => ({ en: Math.min(largo - 1, Math.max(0, Math.round(a.en * largo))), sym: a.sym }));
    }
    compases.push(c);
  });

  for (const k of op.casillas ?? []) {
    for (let i = k.desde; i <= k.hasta && i < compases.length; i++) {
      compases[i].finales = [k.numero];
      compases[i].cierraFinal = i === k.hasta;
    }
  }
  compases = compases.filter((c) => !c.omitido);
  if (!compases.length) return 'El MusicXML no tiene compases';
  if (!metro) return 'El MusicXML no indica el compás (4/4, 3/4 o 6/8)';
  if (usoAnacrusa) av.add('Tiene anacrusa: el primer compás se completó con silencios');
  if (op.acordes && compases.every((c) => c.acordes.length === 0)) {
    compases[0].acordes.push({ en: 0, sym: 'C' });
    av.add('No pude leer ningún acorde del papel: puse C en todo el tema, escribí los acordes en la grilla');
  }
  if (compases.every((c) => c.acordes.length === 0)) return 'Este MusicXML no trae acordes (símbolos de cifrado): para que la app arme la grilla necesita los acordes escritos arriba del pentagrama';

  // los acordes de cada compás del archivo (el que viene del anterior vale hasta el primero escrito)
  const tope = metro === '4/4' ? 4 : metro === '3/4' ? 3 : 2;
  const selPor: string[][] = [];
  let ultimo: string | null = null;
  for (const c of compases) {
    const lista: string[] = [];
    const poner = (sym: string | null) => { if (sym && lista[lista.length - 1] !== sym) lista.push(sym); };
    const ordenados = [...c.acordes].sort((x, y) => x.en - y.en);
    if (!ordenados.length || ordenados[0].en > 0) poner(ultimo);
    for (const a of ordenados) poner(a.sym);
    if (!lista.length) return 'Al principio del tema hay compases sin acorde: poné el acorde en el primer compás';
    selPor.push(lista.slice(0, tope));
    ultimo = lista[lista.length - 1];
  }

  // la grilla tal como está escrita: repeticiones y casillas 1.ª/2.ª
  let activo: 1 | 2 | null = null;
  const barrasDoc: DocBar[] = compases.map((c, i) => {
    if (c.finales) activo = c.finales[0] === 1 ? 1 : 2;
    const b: DocBar = { chords: selPor[i] };
    if (c.repiteDesde) b.repeatStart = true;
    if (activo) b.ending = activo;
    else if (c.repiteHasta) b.repeatEnd = true;
    if (c.cierraFinal) activo = null;
    return b;
  });
  // una repetición sin su «|:» (el lector a veces no lo ve): vuelve al principio del tema
  if (barrasDoc.some((b) => b.repeatEnd || b.ending) && !barrasDoc.some((b) => b.repeatStart) && barrasDoc.length) barrasDoc[0].repeatStart = true;
  let docFinal: ChartDoc = { bars: barrasDoc, ...(metro !== '4/4' ? { meter: metro as '3/4' | '6/8' } : {}) };
  try {
    compileDoc(docFinal);
  } catch {
    av.add('Las repeticiones o las casillas 1.ª/2.ª que leí no son consistentes: las ignoré, revisalas a mano');
    docFinal = { ...docFinal, bars: barrasDoc.map((b) => ({ chords: b.chords })) };
  }
  let orden: number[];
  try {
    orden = unrollOrder(docFinal.bars);
  } catch {
    return 'No pude desarrollar las repeticiones (¿quedaron en un ciclo?)';
  }
  const hayMarcas = compases.some((c) => Object.keys(c.marcas).length > 0);
  if (hayMarcas) {
    const antes = orden.length;
    const exp = expandirSaltos(orden, compases.map((c) => c.marcas), barrasDoc.map((b) => b.ending ?? null));
    if (exp) {
      orden = exp;
      docFinal = { ...docFinal, bars: exp.map((ci) => ({ chords: selPor[ci] })), };
      av.add(`Desarrollé los saltos (D.C./D.S./coda/fine): el tema pasó de ${antes} a ${exp.length} compases; la segunda pasada va sin repeticiones y con la 2.ª casilla. Revisá el orden`);
    } else if (compases.some((c) => c.marcas.coda !== undefined || c.marcas.tocoda !== undefined || c.marcas.fine || c.marcas.segno !== undefined)) {
      av.add('Tiene coda, segno o fine pero ningún D.C./D.S. que los use: no armé saltos, revisá el orden de los compases');
    }
  }
  if (orden.length > 256) return `El tema tiene ${orden.length} compases ya desarrollado (máximo 256)`;
  const barras = orden.map((ci) => selPor[ci].join(' '));

  // melodía continua sobre el tema ya desarrollado
  const tokens: string[] = [];
  let cursor = 0;
  let prev: { pitch: string; fin: number; idxToken: number; dur: number } | null = null;
  const hasta = (n: number, sym: string) => {
    while (n > 0) { const d = Math.min(n, 32); tokens.push(d > 1 ? `${sym}:${d}` : sym); n -= d; }
  };
  orden.forEach((ci, b) => {
    const c = compases[ci];
    // melodía: se pone cada nota en su lugar absoluto; los huecos son silencios y las ligaduras se unen
    const base = b * largo;
    for (const n of [...c.notas].sort((x, y) => x.ini - y.ini)) {
      let ini = base + n.ini;
      const fin = Math.min(base + n.fin, base + largo);
      if (ini < cursor) ini = cursor;
      if (fin <= ini) continue;
      if (n.ligada && prev && n.pitch === prev.pitch && ini === prev.fin) {
        // alargar la nota anterior: se rearma su token
        const total = prev.dur + (fin - ini);
        if (total <= 32) {
          tokens[prev.idxToken] = `${prev.pitch}:${total}`;
          prev = { ...prev, fin, dur: total };
          cursor = fin;
          continue;
        }
      }
      if (ini > cursor) hasta(ini - cursor, 'r');
      const idxToken = tokens.length;
      hasta(fin - ini, n.pitch ?? 'r');
      prev = n.pitch ? { pitch: n.pitch, fin, idxToken, dur: fin - ini } : null;
      cursor = fin;
    }
  });
  const melodia = tokens.filter((t) => t.startsWith('r')).length === tokens.length ? '' : tokens.join(' ');

  // datos del tema
  const titulo = txt(hijo(raiz, 'work'), 'work-title') || txt(raiz, 'movement-title') || nombreArchivo.replace(/\.[^.]+$/, '') || 'Tema importado';
  const comp = hijos(hijo(raiz, 'identification'), 'creator').find((x) => x.attrs.type === 'composer')?.texto.trim() ?? '';
  const lineas: string[] = ['# ' + titulo.replace(/\s+/g, ' ').slice(0, 80)];
  if (comp) lineas.push('compositor: ' + comp.replace(/\s+/g, ' ').slice(0, 80));
  if (fifths !== undefined && fifths >= -7 && fifths <= 7) {
    const menor = modo === 'minor';
    lineas.push(`tonalidad: ${(menor ? MENOR : MAYOR)[fifths + 7]} ${menor ? 'menor' : 'mayor'}`);
  }
  if (tempo && tempo >= 40 && tempo <= 320) lineas.push(`tempo: ${tempo}`);
  if (metro !== '4/4') lineas.push(`compás: ${metro}`);
  if (transp === -2) lineas.push('lectura: Bb');
  else if (transp !== 0) av.add('La partitura está escrita para un instrumento transpositor que no es Si♭: se tomó como concierto, revisá la tonalidad y las notas');
  for (let i = 0; i < barras.length; i += 4) lineas.push(barras.slice(i, i + 4).join(' | '));
  if (melodia) {
    // se parte en líneas de ~16 notas para que se pueda leer y corregir
    const toks = melodia.split(' ');
    for (let i = 0; i < toks.length; i += 16) lineas.push('melodía: ' + toks.slice(i, i + 16).join(' '));
  } else av.add('No encontré notas de melodía en el archivo');
  if (compases.some((c) => c.notas.some((n) => n.pitch && /(##|bb)/.test(n.pitch)))) av.add('Hay notas con doble sostenido o bemol: revisalas');
  return { texto: lineas.join('\n'), avisos: [...av], compases: barras.length, conMelodia: !!melodia, doc: docFinal };
}
