/**
 * Pulso propio: el metrónomo toca dos compases y se calla; se sigue solo. Se miran las distancias entre los ataques, nunca el instante
 * exacto, así que la demora del micrófono no cambia el resultado.
 */
export interface MedidaPulso {
  /** Ataques que se usaron. */
  n: number;
  bpm: number;
  /** Cuánto se fue el tempo, en % (positivo: se apuró). */
  deriva: number;
  /** Cuánto se mueve cada ataque alrededor del propio pulso, en ms. */
  irregular: number;
  /** Corcheas: cuántas veces más larga es la primera que la segunda (1: parejas; 2: tresillo). */
  swing: number | null;
  puntos: number;
}
export const MINIMO_ATAQUES = 6;

export function medirPulso(tiempos: readonly number[], bpm: number, sub: 1 | 2 = 1): MedidaPulso | null {
  const P = 60000 / bpm / sub;
  // el mismo ataque visto dos veces
  const ts = tiempos.filter((t, i) => i === 0 || t - tiempos[i - 1] > P * 0.35);
  if (ts.length < MINIMO_ATAQUES) return null;
  const k = [0];
  for (let i = 1; i < ts.length; i++) {
    const x = (ts[i] - ts[i - 1]) / P;
    // con swing las corcheas son desparejas: sólo es un hueco si pasa de casi dos
    k.push(k[i - 1] + (x < 1.75 ? 1 : Math.round(x)));
  }
  // recta común con un corrimiento propio para los contratiempos
  const grupo = (i: number) => (sub === 2 ? k[i] % 2 : 0);
  const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  let num = 0;
  let den = 0;
  const centros = [0, 1].map((g) => {
    const is = k.map((_, i) => i).filter((i) => grupo(i) === g);
    return is.length ? { x: media(is.map((i) => k[i])), y: media(is.map((i) => ts[i])) } : null;
  });
  k.forEach((x, i) => {
    const c = centros[grupo(i)]!;
    num += (x - c.x) * (ts[i] - c.y);
    den += (x - c.x) ** 2;
  });
  const pend = num / den;
  const irregular = Math.sqrt(media(k.map((x, i) => (ts[i] - centros[grupo(i)]!.y - pend * (x - centros[grupo(i)]!.x)) ** 2)));
  const real = 60000 / (pend * sub);
  const deriva = (real / bpm - 1) * 100;
  let swing: number | null = null;
  if (sub === 2 && centros[0] && centros[1]) {
    const larga = centros[1].y - centros[0].y - pend * (centros[1].x - centros[0].x - 1);
    const razon = larga / Math.max(1, 2 * pend - larga);
    swing = razon >= 1 ? razon : 1 / razon;
  }
  const relativo = (100 * irregular) / (pend * sub);
  const puntos = Math.max(0, Math.min(100, Math.round(100 - 12 * Math.max(0, Math.abs(deriva) - 1) - 8 * Math.max(0, relativo - 2.5))));
  return { n: ts.length, bpm: real, deriva, irregular, swing, puntos };
}

export function comentarioPulso(m: MedidaPulso): string {
  const d = Math.abs(m.deriva);
  const tempo = d <= 1 ? 'Mantuviste el tempo.' : m.deriva > 0 ? `Te apuraste: terminaste a ${Math.round(m.bpm)} bpm.` : `Te frenaste: terminaste a ${Math.round(m.bpm)} bpm.`;
  const s = m.swing === null ? '' : m.swing < 1.2 ? ' Las corcheas te salen casi rectas.' : m.swing < 1.8 ? ' Las corcheas tienen un swing suave.' : m.swing < 2.4 ? ' Las corcheas van en tresillo.' : ' Las corcheas van muy marcadas, casi con puntillo.';
  return `${tempo} Cada ataque se corre unos ${Math.round(m.irregular)} ms.${s}`;
}
