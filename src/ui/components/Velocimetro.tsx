import type { Estado } from '../../pitch/afinador';

const CX = 100;
const CY = 100;
const R = 84;
/** grados desde la vertical (−70 … +70) → punto sobre un círculo de radio r */
const punto = (g: number, r: number) => {
  const a = (g * Math.PI) / 180;
  return [CX + r * Math.sin(a), CY - r * Math.cos(a)] as const;
};
/** arco entre dos ángulos (en grados desde la vertical) */
const arco = (g1: number, g2: number, r: number) => {
  const [x1, y1] = punto(g1, r);
  const [x2, y2] = punto(g2, r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};
const deg = (cents: number) => (cents * 70) / 50;

/** Zonas de la escala: perfecta ±5, buena ±10, pasable ±15, el resto fuera. */
const ZONAS: { de: number; a: number; clase: string }[] = [
  { de: -50, a: -15, clase: 'bad' },
  { de: -15, a: -10, clase: 'ok' },
  { de: -10, a: -5, clase: 'good' },
  { de: -5, a: 5, clase: 'perfect' },
  { de: 5, a: 10, clase: 'good' },
  { de: 10, a: 15, clase: 'ok' },
  { de: 15, a: 50, clase: 'bad' },
];
const MARCAS = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

/** Velocímetro del afinador: la aguja va de izquierda (bajo) a derecha (alto) y la nota justa está en el centro. */
export function Velocimetro({ grados, estado }: { grados: number; estado: Estado }) {
  return (
    <svg className={`velo ${estado}`} viewBox="0 0 200 118" role="img" aria-label="Velocímetro de afinación: bajo a la izquierda, alto a la derecha, nota justa en el centro">
      <defs>
        <radialGradient id="velo-halo">
          <stop offset="0%" className="h0" />
          <stop offset="100%" className="h1" />
        </radialGradient>
      </defs>
      <circle className="halo" cx={CX} cy={CY - R + 4} r="34" fill="url(#velo-halo)" />
      {ZONAS.map((z) => (
        <path key={`${z.de}:${z.a}`} className={`zona ${z.clase}`} d={arco(deg(z.de), deg(z.a), R)} />
      ))}
      {MARCAS.map((c) => {
        const [x1, y1] = punto(deg(c), R - 8);
        const [x2, y2] = punto(deg(c), R + 5);
        return <line key={c} className={`marca ${c === 0 ? 'cero' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {[-50, 0, 50].map((c) => {
        const [x, y] = punto(deg(c), R - 18);
        return (
          <text key={c} className="rotulo" x={x} y={y + 3} textAnchor="middle">
            {c > 0 ? `+${c}` : c}
          </text>
        );
      })}
      <g className="aguja" style={{ transform: `rotate(${grados}deg)` }}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - R + 4} />
        <circle cx={CX} cy={CY} r="6" />
      </g>
    </svg>
  );
}
