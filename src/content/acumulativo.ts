/**
 * Camino acumulativo para aprender un tema por tramos: primero se toca cada pedacito de dos compases, después se juntan de a dos, y así
 * hasta tocar la parte entera y después el tema entero. Cada paso se repite unas vueltas en loop antes de pasar al siguiente. Si el
 * tema tiene partes marcadas (A, B…), los cortes grandes caen entre una parte y la siguiente.
 */
export type Tramo = [desde: number, hasta: number];

/** Los pasos del camino para una forma de `compases` compases (0-based, hasta inclusive). `partes` son los compases donde empieza cada parte. */
export function caminoAcumulativo(compases: number, partes: readonly number[] = []): Tramo[] {
  const n = Math.max(0, Math.floor(compases));
  if (n === 0) return [];
  const cortes = [...new Set(partes)].filter((c) => c > 0 && c < n).sort((a, b) => a - b);
  const pasos: Tramo[] = [];
  const armar = (desde: number, hasta: number) => {
    const largo = hasta - desde + 1;
    if (largo <= 2) {
      pasos.push([desde, hasta]);
      return;
    }
    // la parte se corta donde empieza otra parte; si no hay, por la mitad (en un compás par, para que las parejas queden alineadas)
    const dentro = cortes.filter((c) => c > desde && c <= hasta);
    const medio = desde + largo / 2;
    const m = dentro.length ? dentro.reduce((a, b) => (Math.abs(b - medio) < Math.abs(a - medio) ? b : a)) : desde + 2 * Math.ceil(largo / 4);
    armar(desde, m - 1);
    armar(m, hasta);
    pasos.push([desde, hasta]);
  };
  armar(0, n - 1);
  return pasos;
}

export const textoTramo = ([a, b]: Tramo) => (a === b ? `compás ${a + 1}` : `compases ${a + 1}–${b + 1}`);
