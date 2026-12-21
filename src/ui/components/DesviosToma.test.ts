import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DesviosToma } from './DesviosToma';

describe('DesviosToma', () => {
  it('no muestra nada con pocos ataques', () => {
    expect(renderToStaticMarkup(createElement(DesviosToma, { ataques: [{ chorus: 0, compas: 0, ms: 5 }] }))).toBe('');
  });
  it('dice en qué coro y compás te corrés', () => {
    const a: { chorus: number; compas: number; ms: number }[] = [];
    for (let c = 0; c < 2; c++) for (let b = 0; b < 4; b++) for (let k = 0; k < 2; k++) a.push({ chorus: c, compas: b, ms: 40 + (b === 1 ? 70 : 0) - c * 10 });
    const h = renderToStaticMarkup(createElement(DesviosToma, { ataques: a }));
    expect(h).toContain('Dónde te adelantás o te atrasás');
    expect(h).toContain('Coro 1');
    expect(h).toContain('Compás 2');
    expect(h).toContain('atrás');
  });
});
