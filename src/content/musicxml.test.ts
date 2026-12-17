import { describe, expect, it } from 'vitest';
import { musicXmlATexto } from './musicxml';
import { parseBulk } from './library';

const h = (step: string, kind: string, alter = 0, extra = '') =>
  `<harmony><root><root-step>${step}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root><kind>${kind}</kind>${extra}</harmony>`;
const n = (step: string, oct: number, dur: number, extra = '', alter = 0) =>
  `<note><pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${oct}</octave></pitch><duration>${dur}</duration>${extra}</note>`;
const r = (dur: number) => `<note><rest/><duration>${dur}</duration></note>`;
const medida = (num: number, cuerpo: string, attrs = '', barras = '') =>
  `<measure number="${num}">${num === 1 ? '<attributes><divisions>2</divisions><key><fifths>-2</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="140"/></direction>' : ''}${attrs}${cuerpo}${barras}</measure>`;
const doc = (medidas: string, cabecera = '<work><work-title>Mi tema</work-title></work><identification><creator type="composer">Alguien</creator></identification>') =>
  `<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd"><score-partwise>${cabecera}<part-list><score-part id="P1"/></part-list><part id="P1">${medidas}</part></score-partwise>`;

describe('MusicXML → tema', () => {
  it('lee título, compositor, tonalidad, tempo, acordes y melodía, y el resultado pasa la revisión de la carga masiva', () => {
    const xml = doc(
      medida(1, h('D', 'minor-seventh') + n('F', 4, 4) + n('A', 4, 4)) +
        medida(2, h('G', 'dominant') + n('B', 4, 2, '', -1) + r(2) + n('G', 4, 4)) +
        medida(3, h('C', 'major-seventh') + n('E', 4, 8)),
    );
    const t = musicXmlATexto(xml);
    expect(typeof t).toBe('object');
    if (typeof t === 'string') return;
    expect(t.texto).toContain('# Mi tema');
    expect(t.texto).toContain('compositor: Alguien');
    expect(t.texto).toContain('tonalidad: Bb mayor');
    expect(t.texto).toContain('tempo: 140');
    expect(t.texto).toContain('Dm7 | G7 | Cmaj7');
    expect(t.texto).toContain('melodía: F4:4 A4:4 Bb4:2 r:2 G4:4 E4:8');
    const [e] = parseBulk(t.texto);
    expect(e.error).toBeNull();
    expect(e.tune?.chart).toBe('Dm7 | G7 | Cmaj7');
    expect(e.tune?.melody).toBeTruthy();
  });

  it('reparte dos acordes en un compás, une ligaduras y pone los silencios', () => {
    const xml = doc(
      medida(1, h('D', 'minor-seventh') + n('F', 4, 4, '<tie type="start"/>') + h('G', 'dominant') + n('F', 4, 2, '<tie type="stop"/>') + r(2)),
    );
    const t = musicXmlATexto(xml);
    if (typeof t === 'string') throw new Error(t);
    expect(t.texto).toContain('Dm7 G7');
    expect(t.texto).toContain('melodía: F4:6 r:2');
  });

  it('desarrolla repeticiones y finales 1.º/2.º', () => {
    const ini = '<barline location="left"><repeat direction="forward"/></barline>';
    const f1 = '<barline location="left"><ending number="1" type="start"/></barline>';
    const f1fin = '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>';
    const f2 = '<barline location="left"><ending number="2" type="start"/></barline>';
    const f2fin = '<barline location="right"><ending number="2" type="discontinue"/></barline>';
    const xml = doc(
      medida(1, h('C', 'major') + n('C', 4, 8), '', '').replace('<note>', ini + '<note>') +
        medida(2, h('F', 'major') + n('F', 4, 8), f1, f1fin) +
        medida(3, h('G', 'dominant') + n('G', 4, 8), f2, f2fin),
    );
    const t = musicXmlATexto(xml);
    if (typeof t === 'string') throw new Error(t);
    expect(t.compases).toBe(4);
    expect(t.texto).toContain('C | F | C | G7');
  });

  it('completa una anacrusa con silencios', () => {
    const xml = doc(
      medida(1, h('C', 'major') + n('G', 4, 2)).replace('<measure number="1">', '<measure number="1" implicit="yes">') +
        medida(2, n('C', 5, 8)),
    );
    const t = musicXmlATexto(xml);
    if (typeof t === 'string') throw new Error(t);
    expect(t.texto).toContain('melodía: r:6 G4:2 C5:8');
    expect(t.avisos.join(' ')).toMatch(/anacrusa/);
  });

  it('simplifica los acordes que la app no entiende y lo avisa; los alterados se conservan', () => {
    const alt = '<degree><degree-value>9</degree-value><degree-alter>-1</degree-alter><degree-type>alter</degree-type></degree>';
    const xml = doc(medida(1, h('C', 'dominant', 0, alt) + n('C', 4, 8)) + medida(2, h('F', 'major-sixth', 1) + n('C', 4, 8)));
    const t = musicXmlATexto(xml);
    if (typeof t === 'string') throw new Error(t);
    expect(t.texto).toContain('C7b9 | F#6');
  });

  it('un tema escrito para Si♭ se marca con «lectura: Bb»', () => {
    const xml = doc(medida(1, h('C', 'major') + n('C', 4, 8), '<attributes><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>'));
    const t = musicXmlATexto(xml);
    if (typeof t === 'string') throw new Error(t);
    expect(t.texto).toContain('lectura: Bb');
  });

  it('rechaza con un mensaje claro lo que no se puede', () => {
    expect(musicXmlATexto('esto no es xml')).toMatch(/XML/);
    expect(musicXmlATexto('<otra-cosa/>')).toMatch(/MusicXML/);
    expect(musicXmlATexto(doc(medida(1, n('C', 4, 8))))).toMatch(/acordes/);
    const cinco = doc(medida(1, h('C', 'major') + n('C', 4, 8)).replace('<beats>4</beats><beat-type>4</beat-type>', '<beats>5</beats><beat-type>4</beat-type>'));
    expect(musicXmlATexto(cinco)).toMatch(/no está soportado/);
  });
});

describe('.mxl', () => {
  it('saca la partitura de un zip comprimido (container.xml → rootfile)', async () => {
    const { deflateRawSync } = await import('node:zlib');
    const archivos = [
      ['META-INF/container.xml', '<container><rootfiles><rootfile full-path="tema.xml"/></rootfiles></container>', 8],
      ['tema.xml', '<score-partwise>hola</score-partwise>', 0],
    ] as const;
    const partes: Buffer[] = [];
    const central: Buffer[] = [];
    let off = 0;
    for (const [nombre, texto, metodo] of archivos) {
      const crudo = Buffer.from(texto);
      const datos = metodo === 8 ? deflateRawSync(crudo) : crudo;
      const nom = Buffer.from(nombre);
      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(metodo, 8); lh.writeUInt32LE(datos.length, 18); lh.writeUInt32LE(crudo.length, 22); lh.writeUInt16LE(nom.length, 26);
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(metodo, 10); ch.writeUInt32LE(datos.length, 20); ch.writeUInt32LE(crudo.length, 24); ch.writeUInt16LE(nom.length, 28); ch.writeUInt32LE(off, 42);
      partes.push(lh, nom, datos);
      central.push(ch, nom);
      off += 30 + nom.length + datos.length;
    }
    const cd = Buffer.concat(central);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(archivos.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
    const zip = Buffer.concat([...partes, cd, eocd]);
    const { leerMxl } = await import('./musicxml');
    expect(await leerMxl(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length))).toBe('<score-partwise>hola</score-partwise>');
  });
});

describe('MusicXML: D.C., D.S., coda y fine', () => {
  const m = (num: number, acorde: string, snd = '', barra = '') =>
    medida(num, (snd ? `<direction><sound ${snd}/></direction>` : '') + h(acorde, 'major') + n('C', 5, 8), '', barra);
  const textoDe = (xml: string) => {
    const t = musicXmlATexto(xml);
    expect(typeof t).toBe('object');
    return t as Exclude<typeof t, string>;
  };
  it('D.C. al fine: vuelve al comienzo y corta en el fine', () => {
    const t = textoDe(doc(m(1, 'C') + m(2, 'D') + m(3, 'E', 'fine="yes"') + m(4, 'F', 'dacapo="yes"')));
    expect(t.compases).toBe(4 + 3);
    expect(t.texto).toContain('C | D | E | F');
    expect(t.texto).toContain('C | D | E');
    expect(t.avisos.join(' ')).toMatch(/Desarrollé los saltos/);
  });
  it('D.S. al coda: salta al segno, y en la segunda pasada «to coda» salta a la coda', () => {
    const t = textoDe(doc(m(1, 'C') + m(2, 'D', 'segno="s"') + m(3, 'E', 'tocoda="c"') + m(4, 'F', 'dalsegno="s"') + m(5, 'G', 'coda="c"')));
    // C D E F | D E · G
    expect(t.compases).toBe(4 + 3);
    expect(t.texto).toContain('C | D | E | F');
    expect(t.texto).toContain('D | E | G');
  });
  it('un D.C. sin fine ni to coda no toca la coda que viene después', () => {
    const t = textoDe(doc(m(1, 'C') + m(2, 'D') + m(3, 'E', 'dacapo="yes"') + m(4, 'G', 'coda="c"')));
    // C D E · C D E · (la coda G no se toca)
    expect(t.compases).toBe(3 + 3);
    expect(t.texto).not.toContain('G');
  });
  it('sin saltos no avisa nada y deja la grilla como está', () => {
    const t = textoDe(doc(m(1, 'C') + m(2, 'D')));
    expect(t.compases).toBe(2);
    expect(t.avisos.join(' ')).not.toMatch(/saltos/);
  });
  it('un D.C. con repetición: la primera pasada las hace y la segunda no', () => {
    const t = textoDe(
      doc(
        medida(1, h('C', 'major') + n('C', 5, 8), '', '<barline location="left"><repeat direction="forward"/></barline>') +
          medida(2, h('D', 'major') + n('C', 5, 8), '', '<barline location="right"><repeat direction="backward"/></barline>') +
          medida(3, h('E', 'major') + n('C', 5, 8), '<direction><sound dacapo="yes"/></direction>'),
      ),
    );
    // C D C D E · C D E
    expect(t.compases).toBe(5 + 3);
  });
});
