/** Tomas para comparar de cada tema (id): el día de la primera y el de la última. El audio va aparte, en este navegador (`almacenToma`). */
export type Tomas = Record<string, { primera?: number; ahora?: number }>;
export const CUALES = ['primera', 'ahora'] as const;
export type Cual = (typeof CUALES)[number];
