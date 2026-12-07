import type { Estado } from '../../pitch/afinador';

const CX = 120;
const CY = 118;
const R = 100;
const ANCHO = 15;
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
/** marcas cada 5 cents; las de cada 10 son más largas */
const MARCAS = Array.from({ length: 21 }, (_, i) => -50 + i * 5);
const ROTULOS = [-50, -25, 0, 25, 50];

/** Velocímetro del afinador: la aguja va de izquierda (baja) a derecha (alta) y la nota justa está en el centro. */
export function Velocimetro({ grados, estado }: { grados: number; estado: Estado }) {
  return (
    <svg className={`velo ${estado}`} viewBox="0 0 240 142" role="img" aria-label="Velocímetro de afinación: bajo a la izquierda, alto a la derecha, nota justa en el centro">
      <defs>
        <radialGradient id="velo-halo">
          <stop offset="0%" className="h0" />
          <stop offset="100%" className="h1" />
        </radialGradient>
      </defs>
      {/* cuadrante con borde */}
      <path className="borde" d={arco(deg(-50) - 9, deg(50) + 9, R + ANCHO / 2 + 10)} />
      <circle className="halo" cx={CX} cy={CY - R} r="46" fill="url(#velo-halo)" />
      {ZONAS.map((z) => (
        <path key={`${z.de}:${z.a}`} className={`zona ${z.clase}`} d={arco(deg(z.de), deg(z.a), R)} />
      ))}
      {MARCAS.map((c) => {
        const mayor = c % 10 === 0;
        const [x1, y1] = punto(deg(c), R - ANCHO / 2 - (mayor ? 9 : 5));
        const [x2, y2] = punto(deg(c), R - ANCHO / 2 - 1);
        return <line key={c} className={`marca ${mayor ? 'mayor' : ''} ${c === 0 ? 'cero' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {ROTULOS.map((c) => {
        const [x, y] = punto(deg(c), R - ANCHO / 2 - 20);
        return (
          <text key={c} className="rotulo" x={x} y={y + 3} textAnchor="middle">
            {c > 0 ? `+${c}` : c < 0 ? `−${-c}` : c}
          </text>
        );
      })}
      <text className="extremo" x={CX - 62} y={CY + 17} textAnchor="end">♭ baja</text>
      <text className="extremo" x={CX + 62} y={CY + 17} textAnchor="start">alta ♯</text>
      <g className="aguja" style={{ transform: `rotate(${grados}deg)` }}>
        <polygon className="cuerpo" points={`${CX - 4.4},${CY} ${CX + 4.4},${CY} ${CX + 1.5},${CY - R + ANCHO / 2 + 2} ${CX - 1.5},${CY - R + ANCHO / 2 + 2}`} />
        <polygon className="cola" points={`${CX - 4.4},${CY} ${CX + 4.4},${CY} ${CX + 2.6},${CY + 13} ${CX - 2.6},${CY + 13}`} />
      </g>
      <circle className="eje" cx={CX} cy={CY} r="9" />
      <circle className="eje-centro" cx={CX} cy={CY} r="3.4" />
    </svg>
  );
}
