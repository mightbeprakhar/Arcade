import type { Fraction } from '../../engine/lab/fraction';
import type { Equilibrium, Game } from '../../engine/lab/normalForm';
import type { BRDiagram, Envelope } from '../../engine/lab/pictures';
import { COL, NASH, ROW } from './bits';

const S = 300;
const P = 56;

/** Best-response diagram for any 2 × 2 game (same style as the Chicken one): p across, q up. */
export function BRPicture({ game, diagram, equilibria }: { game: Game; diagram: BRDiagram; equilibria: Equilibrium[] }) {
  const x = (p: Fraction) => P + p.toNumber() * S;
  const y = (q: Fraction) => P + (1 - q.toNumber()) * S;
  const path = (segs: BRDiagram['row']['segments']) => segs.map(([a, b]) => `M ${x(a[0])} ${y(a[1])} L ${x(b[0])} ${y(b[1])}`).join(' ');
  return (
    <figure>
      <svg viewBox={`0 0 ${S + P * 2} ${S + P * 2}`} className="mx-auto h-auto w-full max-w-md" role="img" aria-label="Best-response diagram">
        <rect x={P} y={P} width={S} height={S} fill="#151233" stroke="#0f0d22" strokeWidth={4} />
        {diagram.row.all && <rect x={P} y={P} width={S} height={S} fill={ROW} opacity={0.18} />}
        {diagram.col.all && <rect x={P} y={P} width={S} height={S} fill={COL} opacity={0.18} />}
        <path d={path(diagram.row.segments)} stroke={ROW} strokeWidth={6} fill="none" strokeLinecap="square" />
        <path d={path(diagram.col.segments)} stroke={COL} strokeWidth={5} fill="none" strokeDasharray="10 6" />
        {equilibria.map((e, i) => (
          <rect key={i} x={x(e.p[1]) - 9} y={y(e.q[1]) - 9} width={18} height={18} fill={NASH} stroke="#0f0d22" strokeWidth={3} />
        ))}
        {['0', '1'].map((t, i) => (
          <g key={t} fontSize={16} fill="#a39bc9">
            <text x={P + i * S} y={S + P + 20} textAnchor="middle">
              {t}
            </text>
            <text x={P - 10} y={P + (1 - i) * S + 5} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        <text x={P + S / 2} y={S + P + 44} textAnchor="middle" fontSize={16} fill="#d4cdee">
          p = P(Row plays {game.rowNames[1]})
        </text>
        <text x={18} y={P + S / 2} textAnchor="middle" fontSize={16} fill="#d4cdee" transform={`rotate(-90 18 ${P + S / 2})`}>
          q = P(Column plays {game.colNames[1]})
        </text>
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-x-6 text-lg font-bold">
        <span style={{ color: ROW }}>━ Row’s best reply</span>
        <span style={{ color: COL }}>┅ Column’s best reply</span>
        <span className="text-gold">■ equilibria (where they cross)</span>
      </figcaption>
    </figure>
  );
}

/** Payoff lines over a mix, with their envelope drawn thick and its extreme point marked. */
export function EnvelopePicture({ env, xLabel, envLabel, extremeLabel }: { env: Envelope; xLabel: string; envLabel: string; extremeLabel: string }) {
  const W = 480;
  const H = 300;
  const L = 64;
  const T = 24;
  const ys = env.lines.flatMap((l) => [l.at0.toNumber(), l.at1.toNumber()]);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (hi === lo) [lo, hi] = [lo - 1, hi + 1];
  const pad = (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const x = (t: number) => L + t * W;
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * H;
  const [ex, ey] = env.extreme;
  const muted = ['#a39bc9', '#8d84c9', '#b8b1e8', '#7e76b8', '#c9c2fa', '#6f68a6'];
  return (
    <figure>
      <svg viewBox={`0 0 ${W + L + 140} ${H + T + 64}`} className="mx-auto h-auto w-full max-w-2xl" role="img" aria-label={envLabel}>
        <rect x={L} y={T} width={W} height={H} fill="#151233" stroke="#0f0d22" strokeWidth={4} />
        {lo < 0 && hi > 0 && <line x1={L} x2={L + W} y1={y(0)} y2={y(0)} stroke="#4b4278" strokeWidth={2} strokeDasharray="4 6" />}
        {env.lines.map((l, i) => (
          <g key={i}>
            <line x1={x(0)} y1={y(l.at0.toNumber())} x2={x(1)} y2={y(l.at1.toNumber())} stroke={muted[i % muted.length]} strokeWidth={2} />
            <text x={x(1) + 8} y={y(l.at1.toNumber()) + 5} fontSize={15} fill={muted[i % muted.length]}>
              {l.label}
            </text>
          </g>
        ))}
        <polyline points={env.points.map(([t, v]) => `${x(t.toNumber())},${y(v.toNumber())}`).join(' ')} fill="none" stroke={ROW} strokeWidth={6} strokeLinejoin="round" />
        <rect x={x(ex.toNumber()) - 9} y={y(ey.toNumber()) - 9} width={18} height={18} fill={NASH} stroke="#0f0d22" strokeWidth={3} />
        <text x={L - 10} y={y(hi - pad) + 5} textAnchor="end" fontSize={15} fill="#a39bc9">
          {(hi - pad).toFixed(1).replace(/\.0$/, '')}
        </text>
        <text x={L - 10} y={y(lo + pad) + 5} textAnchor="end" fontSize={15} fill="#a39bc9">
          {(lo + pad).toFixed(1).replace(/\.0$/, '')}
        </text>
        <text x={L} y={H + T + 22} textAnchor="middle" fontSize={15} fill="#a39bc9">
          0
        </text>
        <text x={L + W} y={H + T + 22} textAnchor="middle" fontSize={15} fill="#a39bc9">
          1
        </text>
        <text x={L + W / 2} y={H + T + 48} textAnchor="middle" fontSize={16} fill="#d4cdee">
          {xLabel}
        </text>
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-x-6 text-lg font-bold">
        <span style={{ color: ROW }}>━ {envLabel}</span>
        <span className="text-gold">
          ■ {extremeLabel}: x = {ex.toString()}, payoff {ey.toString()}
        </span>
      </figcaption>
    </figure>
  );
}
