import { describe, expect, it } from 'vitest';
import { buscarFuncion, FUNCIONES } from './buscador';
import { GROUPS } from './nav';

describe('buscador', () => {
  it('todo lleva a una pantalla que existe, y cada pantalla se encuentra', () => {
    const paginas = GROUPS.flatMap((g) => g.pages.map(([p]) => p));
    const usadas = new Set(FUNCIONES.map((f) => /^#\/([a-z]+)/.exec(f.href)![1]));
    for (const u of usadas) expect(paginas).toContain(u);
    for (const p of paginas.filter((x) => x !== 'creditos')) expect([...usadas, 'entrenar']).toContain(p);
  });
  it.each([
    ['me pierdo en la forma', 'forma'], ['quiero grabarme', 'Grabar'], ['desafinado', 'fina'], ['pasar al celular', 'otro equipo'], ['llamada y respuesta', 'Eco'],
    ['sacar un solo', 'Transcribir'], ['agudos', 'Registro'], ['pedales', 'Pedales'], ['METRONOMO', 'Metrónomo'], ['en que tono pido el tema', 'jam'], ['copia', 'Copia'],
  ])('«%s»', (q, espera) => {
    expect(buscarFuncion(q).slice(0, 3).map((x) => x.titulo).join(' | ')).toContain(espera);
  });
  it('también encuentra los temas propios, y sin coincidencias no inventa', () => {
    expect(buscarFuncion('misty', [{ id: 'u:abcd', name: 'Misty' }])[0]).toMatchObject({ titulo: 'Tocar Misty', href: '#/playalong?p=u%3Aabcd' });
    expect(buscarFuncion('xyzxyz')).toEqual([]);
    expect(buscarFuncion('  ')).toEqual([]);
  });
});
