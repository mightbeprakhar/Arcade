import { Link } from 'react-router-dom';
import { FitWidth } from '../../components/FitWidth';

/** Paint for the 3D side panels: workshop teal. */
export const LAB_PAINT = { side: '#1d6b5d', trim: '#8ef0d6', body: '#2fb79a' };

/**
 * The seventh machine: a tech bench rather than a game. Its screen shows a payoff grid with a
 * framed equilibrium and a small tree, because that is what the Lab solves.
 */
export function LabBench() {
  return (
    <Link
      to="/lab"
      aria-label="Game Lab: type in any two-player game and solve it"
      className="group relative block select-none focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold"
    >
      <FitWidth grow>
        <div className="relative leading-tight" style={{ width: 200, height: 452 }}>
          <svg className="absolute left-0 top-0" width="200" height="400" viewBox="0 0 200 400" aria-hidden>
            <ellipse cx="100" cy="396" rx="94" ry="6" fill="#0f0d22" opacity="0.45" />
            {/* cabinet shell */}
            <rect x="6" y="6" width="188" height="388" rx="16" fill="#0f0d22" />
            <rect x="10" y="10" width="180" height="380" rx="13" fill="#1d6b5d" />
            {/* lit header */}
            <rect x="16" y="16" width="168" height="44" rx="9" fill="#0f0d22" />
            <rect x="19" y="19" width="162" height="38" rx="7" fill="#8ef0d6" />
            {/* monitor */}
            <rect x="16" y="66" width="168" height="150" rx="8" fill="#0f0d22" />
            <rect x="22" y="72" width="156" height="138" rx="5" fill="#0c2a2a" />
            {/* a 3 × 3 payoff grid with one framed cell */}
            <g fill="#14403c">
              {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={32 + c * 26} y={84 + r * 20} width="22" height="16" />))}
            </g>
            <g fill="#8ef0d6" opacity="0.8">
              {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={36 + c * 26} y={91 + r * 20} width={c === 1 ? 10 : 14} height="2" />))}
            </g>
            <rect x="57" y="103" width="24" height="18" fill="none" stroke="#ffcc4d" strokeWidth="2" />
            {/* a small tree */}
            <g stroke="#8ef0d6" strokeWidth="2" fill="none">
              <path d="M124 104 L148 88 M124 104 L148 120 M148 88 L166 80 M148 88 L166 96" />
            </g>
            <path d="M148 120 L166 128" stroke="#8ef0d6" strokeWidth="2" strokeDasharray="3 3" opacity="0.5" />
            <rect x="119" y="99" width="10" height="10" fill="#4aa3ff" stroke="#0f0d22" strokeWidth="2" />
            <rect x="143" y="83" width="10" height="10" fill="#ef5a4b" stroke="#0f0d22" strokeWidth="2" />
            <rect x="143" y="115" width="10" height="10" fill="#ef5a4b" stroke="#0f0d22" strokeWidth="2" />
            {/* a cursor line, like a prompt */}
            <rect x="32" y="152" width="70" height="3" fill="#8ef0d6" opacity="0.5" />
            <rect x="32" y="162" width="100" height="3" fill="#8ef0d6" opacity="0.3" />
            <rect x="32" y="172" width="54" height="3" fill="#8ef0d6" opacity="0.3" />
            <path d="M28 78 L52 78 L32 204 L24 204 Z" fill="#ffffff" opacity="0.06" />
            {/* keyboard ledge */}
            <path d="M10 222 L190 222 L190 254 L10 254 Z" fill="#0f0d22" />
            <path d="M14 225 L186 225 L186 251 L14 251 Z" fill="#8ef0d6" />
            <g fill="#1d6b5d">
              {Array.from({ length: 10 }, (_, i) => (
                <rect key={`a${i}`} x={22 + i * 16} y="229" width="12" height="8" rx="1" />
              ))}
              {Array.from({ length: 9 }, (_, i) => (
                <rect key={`b${i}`} x={30 + i * 16} y="240" width="12" height="8" rx="1" />
              ))}
            </g>
            {/* drawer panel and toolbox drawers */}
            <rect x="22" y="264" width="156" height="50" rx="5" fill="#0f0d22" />
            <rect x="26" y="268" width="148" height="42" rx="3" fill="#0c2a2a" />
            {[0, 1].map((i) => (
              <g key={i}>
                <rect x="22" y={322 + i * 26} width="156" height="20" rx="3" fill="#0f0d22" opacity="0.4" />
                <rect x="88" y={330 + i * 26} width="24" height="4" rx="2" fill="#8ef0d6" />
              </g>
            ))}
            <path d="M10 374 L190 374 L190 382 Q190 390 182 390 L18 390 Q10 390 10 382 Z" fill="#0f0d22" opacity="0.55" />
          </svg>
          <div className="absolute flex flex-col items-center justify-center text-center" style={{ left: 19, top: 19, width: 162, height: 38 }}>
            <span className="font-pixel text-[#0c2a2a]" style={{ fontSize: 11 }}>
              GAME LAB
            </span>
            <span className="mt-1 font-pixel text-[#0c2a2a]" style={{ fontSize: 6 }}>
              TECH BENCH
            </span>
          </div>
          <div className="absolute flex flex-col items-center justify-center text-center" style={{ left: 26, top: 268, width: 148, height: 42 }}>
            <span className="font-pixel text-[#8ef0d6] group-hover:text-cream" style={{ fontSize: 7 }}>
              SOLVE ANY GAME
            </span>
            <span className="mt-1 font-pixel text-gold group-hover:text-cream" style={{ fontSize: 7 }}>
              OPEN ▶
            </span>
          </div>
        </div>
      </FitWidth>
    </Link>
  );
}
