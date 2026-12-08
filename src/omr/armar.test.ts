import { describe, expect, it } from 'vitest';
import { armarTemaLeido, normalizarAcorde, partirAcordes } from './armar';
import type { PaginaLeida } from './leer';

describe('normalizarAcorde: limpia lo que el OCR lee mal en una hoja manuscrita', () => {
  it.each([
    ['B-7', 'B-7'],
    ['E?', 'E7'],
    ['A47', 'AΔ7'],
    ['A△7', 'AΔ7'],
    ['Cs7', 'CΔ7'],
    ['DA7', 'DΔ7'],
    ['C$7', 'C#7'],
    ['G#-765', 'G#-7b5'],
    ['G#7bs', 'G#-7b5'],
    ['C#769', 'C#7b9'],
    ['C#=7bq', 'C#7b9'],
    ['Eb7', 'Eb7'],
    ['F#', 'F#'],
  ])('«%s» → %s', (crudo, esperado) => expect(normalizarAcorde(crudo)).toBe(esperado));

  it('lo que no es un acorde da null', () => {
    expect(normalizarAcorde('')).toBeNull();
    expect(normalizarAcorde('生')).toBeNull();
    expect(normalizarAcorde('（#')).toBeNull();
  });
});

describe('partirAcordes', () => {
  it('separa acordes pegados o con espacio y da la posición relativa de cada uno', () => {
    const p = partirAcordes('E-7Eb7');
    expect(p.map((x) => x.texto)).toEqual(['E-7', 'Eb7']);
    expect(p[0].pos).toBeLessThan(p[1].pos);
    expect(partirAcordes('F#-7 F7').map((x) => x.texto)).toEqual(['F#-7', 'F7']);
  });
});

const nota = (step: string, dur: number) => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration></note>`;
const medida = (n: number, cuerpo: string) =>
  `<measure number="${n}">${n === 1 ? '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' : ''}${cuerpo}</measure>`;
const xml = `<score-partwise><work><work-title>Prueba</work-title></work><part-list><score-part id="P1"/></part-list><part id="P1">${
  [1, 2, 3, 4].map((i) => medida(i, nota('C', 4) + nota('E', 4))).join('')
}</part></score-partwise>`;

describe('armarTemaLeido', () => {
  const lectura = (textos: PaginaLeida['textos']): PaginaLeida => ({
    musicXml: xml,
    textos,
    // dos notas por compás (x de cada una), en un solo renglón
    columnas: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
    recorte: { x0: 0, x1: 1, y0: 0, y1: 1 },
    pentagramas: [{ cx: 0.5, cy: 0.3, w: 0.9, h: 0.02 }],
  });

  it('pone cada acorde en el compás donde está escrito y arrastra el anterior en los compases sin símbolo', () => {
    const r = armarTemaLeido(lectura([
      { staff: 0, text: 'Dm7', x0: 0.08, x1: 0.15, y0: 0, y1: 0 },
      { staff: 0, text: 'E?', x0: 0.48, x1: 0.55, y0: 0, y1: 0 },
    ]));
    if (typeof r === 'string') throw new Error(r);
    expect(r.texto).toContain('Dm7 | Dm7 | E7 | E7');
    expect(r.texto).toMatch(/melodía: C4:4 E4:4 C4:4 E4:4/);
    expect(r.dudas.join(' ')).toContain('«E?» y puse E7');
  });

  it('ignora el texto del título entre corchetes y avisa si no se leyó ningún acorde', () => {
    const r = armarTemaLeido(lectura([{ staff: 0, text: '[MED. JAZZ]', x0: 0.08, x1: 0.2, y0: 0, y1: 0 }]));
    if (typeof r === 'string') throw new Error(r);
    expect(r.avisos.join(' ')).toMatch(/ningún acorde/);
  });

  it('si los renglones no coinciden con los pentagramas, no inventa dónde van los acordes', () => {
    const l = lectura([{ staff: 0, text: 'Dm7', x0: 0.08, x1: 0.15, y0: 0, y1: 0 }]);
    l.pentagramas.push({ cx: 0.5, cy: 0.5, w: 0.9, h: 0.02 });
    const r = armarTemaLeido(l);
    if (typeof r === 'string') throw new Error(r);
    expect(r.avisos.join(' ')).toMatch(/no pude ubicar los acordes/);
  });
});

describe('repartir compases que el lector juntó y casillas 1.ª/2.ª', () => {
  const q = (step: string) => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration></note>`;
  const compas = (n: number, cuerpo: string, barra = '') =>
    `<measure number="${n}">${n === 1 ? '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' : ''}${cuerpo}${barra}</measure>`;
  const cuatro = q('C') + q('D') + q('E') + q('F');
  // el lector leyó 4 compases: el primero trae las notas de tres compases juntas
  const xml = `<score-partwise><part-list><score-part id="P1"/></part-list><part id="P1">${
    compas(1, '<barline location="left"><repeat direction="forward"/></barline>' + cuatro + cuatro + cuatro) +
    compas(2, cuatro, '<barline location="right"><repeat direction="backward"/></barline>') +
    compas(3, cuatro) +
    compas(4, cuatro)
  }</part></score-partwise>`;
  const base = (): PaginaLeida => ({
    musicXml: xml,
    textos: [
      { staff: 0, text: 'Dm7', x0: 0.12, x1: 0.17, y0: 0, y1: 0 },
      { staff: 0, text: 'G7', x0: 0.27, x1: 0.3, y0: 0, y1: 0 },
      { staff: 0, text: 'Cmaj7', x0: 0.41, x1: 0.47, y0: 0, y1: 0 },
      { staff: 0, text: 'A7', x0: 0.57, x1: 0.6, y0: 0, y1: 0 },
      { staff: 0, text: 'Dm7', x0: 0.75, x1: 0.8, y0: 0, y1: 0 },
      { staff: 0, text: 'Cmaj7', x0: 0.9, x1: 0.96, y0: 0, y1: 0 },
    ],
    // 12 notas del primer compás (x de cada una) + 4 + 4 + 4
    columnas: [0.12, 0.15, 0.18, 0.21, 0.27, 0.3, 0.33, 0.36, 0.42, 0.45, 0.48, 0.5, 0.57, 0.6, 0.63, 0.66, 0.75, 0.78, 0.81, 0.84, 0.9, 0.93, 0.96, 0.98],
    recorte: { x0: 0, x1: 1, y0: 0, y1: 1 },
    pentagramas: [{ cx: 0.5, cy: 0.7, w: 0.95, h: 0.1 }],
  });

  it('reparte el compás que juntó tres compases cuando mi detector ve más barras', () => {
    const l = { ...base(), compasesVistos: [{ y: 0.65, n: 6 }] };
    const r = armarTemaLeido(l);
    if (typeof r === 'string') throw new Error(r);
    expect(r.avisos.join(' ')).toMatch(/repartí/);
    expect(r.doc!.bars.map((b) => b.chords[0])).toEqual(['Dm7', 'G7', 'Cmaj7', 'A7', 'Dm7', 'Cmaj7']);
  });

  it('con los corchetes de casilla detectados, la grilla queda con |: y finales 1.º y 2.º', () => {
    // casilla 1 sobre el compás del A7 (x≈0.57) y casilla 2 sobre el del Dm7 (x≈0.75)
    const l = { ...base(), compasesVistos: [{ y: 0.65, n: 6 }], casillas: [{ y: 0.58, x0: 0.55, x1: 0.7 }, { y: 0.58, x0: 0.72, x1: 0.99 }] };
    const r = armarTemaLeido(l);
    if (typeof r === 'string') throw new Error(r);
    const bars = r.doc!.bars;
    expect(bars[0].repeatStart).toBe(true);
    expect(bars.map((b) => b.ending)).toEqual([undefined, undefined, undefined, 1, 2, undefined]);
    expect(r.texto).toContain('Dm7 | G7 | Cmaj7 | A7\nDm7 | G7 | Cmaj7 | Dm7\nCmaj7');
  });

  it('da una zona de la página por compás de la grilla, dentro de la hoja y en orden', () => {
    const r = armarTemaLeido({ ...base(), compasesVistos: [{ y: 0.65, n: 6 }] });
    if (typeof r === 'string') throw new Error(r);
    expect(r.zonas).toHaveLength(r.doc!.bars.length);
    for (const z of r.zonas) {
      expect(z.x1).toBeGreaterThan(z.x0);
      expect(z.y1).toBeGreaterThan(z.y0);
    }
    expect(r.zonas[1].x0).toBeGreaterThanOrEqual(r.zonas[0].x0);
  });

  it('no reparte nada si mi detector no ve más compases que el lector', () => {
    const r = armarTemaLeido({ ...base(), compasesVistos: [{ y: 0.65, n: 4 }] });
    if (typeof r === 'string') throw new Error(r);
    expect(r.avisos.join(' ')).not.toMatch(/repartí/);
  });
});
