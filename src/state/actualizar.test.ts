import { describe, expect, it } from 'vitest';
import { buscarActualizacion, type Registro } from './actualizar';

function trabajador(inicial: string, luego?: string) {
  const fs = new Set<() => void>();
  const w = {
    state: inicial,
    addEventListener: (_: 'statechange', f: () => void) => void fs.add(f),
    removeEventListener: (_: 'statechange', f: () => void) => void fs.delete(f),
  };
  if (luego) setTimeout(() => { w.state = luego; fs.forEach((f) => f()); }, 5);
  return w;
}
const reg = (installing: ReturnType<typeof trabajador> | null, falla = false): Registro => ({
  update: () => (falla ? Promise.reject(new Error('x')) : Promise.resolve()),
  installing,
  waiting: null,
});

describe('buscar actualización', () => {
  it('sin service worker: avisa que no hay modo sin conexión', async () => {
    expect(await buscarActualizacion(null, true)).toBe('sin-instalar');
  });
  it('sin conexión no intenta', async () => {
    expect(await buscarActualizacion(reg(null), false)).toBe('sin-conexion');
  });
  it('si update no trae nada nuevo, está al día', async () => {
    expect(await buscarActualizacion(reg(null), true)).toBe('al-dia');
  });
  it('versión nueva: espera a que se instale', async () => {
    expect(await buscarActualizacion(reg(trabajador('installing', 'activated')), true)).toBe('nueva');
  });
  it('si la instalación falla (redundant) o tarda de más, es un fallo', async () => {
    expect(await buscarActualizacion(reg(trabajador('installing', 'redundant')), true)).toBe('fallo');
    expect(await buscarActualizacion(reg(trabajador('installing')), true, 20)).toBe('fallo');
  });
  it('si el pedido de sw.js falla, es un fallo', async () => {
    expect(await buscarActualizacion(reg(null, true), true)).toBe('fallo');
  });
});
