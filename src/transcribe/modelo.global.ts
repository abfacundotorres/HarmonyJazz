// TensorFlow.js / Basic Pitch miran `window` sin comprobar que exista; en un Web Worker no hay. Este módulo se importa PRIMERO.
const g = globalThis as unknown as { window?: unknown };
if (typeof g.window === 'undefined') g.window = globalThis;
export {};
