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
