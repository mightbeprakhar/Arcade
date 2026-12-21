import { motion, useReducedMotion } from 'framer-motion';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import type { Description } from '../engine/learn/common';
import { setShowNext, useShowNext } from '../state/learners';
import { usePresenter } from '../state/presenter';
import { forgetAllClasses, setRemember, useMemory } from '../state/memory';
import type { GameId } from '../state/results';
import { axis, grid, SERIES, tooltip } from './chartTheme';
import { T } from './motion';
import { Sprite } from './pixel/Sprite';

/** A small pixel brain: the Learner's icon. */
const BRAIN = {
  map: [
    '...KKKKKKKK...',
    '..KPPPKPPPPK..',
    '.KPPLPPKPLPPK.',
    'KPPLPPPKPPLPPK',
    'KPLPPDPKPDPPPK',
    'KPPPDPPKPPDLPK',
    'KPLPPPLKPLPPPK',
    'KPPDPPPKPPPDPK',
    '.KPPPLPKPLPPK.',
    '..KKPPPKPPKK..',
    '....KKKKKK....',
    '.....KDDK.....',
    '.....KKKK.....',
  ],
  pal: { K: '#0f0d22', P: '#ff9fd6', L: '#ffd3ec', D: '#c45a9a' },
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** Bar values: a small but real chance reads "<1%", not "0%". */
const barPct = (v: number) => (v > 0 && v < 0.005 ? '<1%' : v < 1 && v > 0.995 ? '>99%' : pct(v));

/**
 * INSIDE ITS HEAD: what the Learner currently believes about the class, why it made its last
 * move, and (after a series) how its belief moved. Shared by all five games.
 *
 * The `why` for a move is passed only once that round has resolved, so the class can never read
 * the move in advance; `nextWhy` is the exception, shown only when the presenter turns on
 * Show its next move.
 */
export function MindPanel({
  character,
  description,
  why,
  nextWhy,
  onWipe,
  trail,
  trailLabel,
  trailFormat = pct,
  trailDomain = [0, 1],
  trailUnit = 'round',
  showChart = false,
  game,
}: {
  /** e.g. "The other driver" */
  character: string;
  description: Description;
  /** Its reason for the last move, once the round is over (null before the first round). */
  why: string | null;
  /** Its reason for the move it is about to make (only shown with Show its next move). */
  nextWhy?: string | null;
  onWipe: () => void;
  /** The key belief number after each round, for How it learned. */
  trail?: number[];
  trailLabel?: string;
  trailFormat?: (v: number) => string;
  trailDomain?: [number, number];
  /** What one step of the trail is ("round" unless a game counts minutes). */
  trailUnit?: string;
  /** Show How it learned (after a series ends). */
  showChart?: boolean;
  /** The game, for the optional memory across classes. */
  game?: GameId;
}) {
  const reduce = useReducedMotion();
  const { presenter } = usePresenter();
  const showNext = useShowNext();
  const mem = useMemory(game ?? 'chicken');
  const t = reduce ? { duration: 0 } : T;
  const data = (trail ?? []).map((v, i) => ({ round: i, v }));

  return (
    <section className="space-y-4 border-4 border-black bg-deep p-4 shadow-hard-sm" aria-label="Inside its head">
      <header className="flex items-center gap-4">
        <Sprite {...BRAIN} px={4} />
        <div className="min-w-0">
          <h3 className="font-pixel text-sm text-gold">INSIDE ITS HEAD</h3>
          <p className="text-lg text-ink-2">{character}</p>
        </div>
      </header>

      {game && mem.on && (
        <p className="border-2 border-teal p-2 text-lg text-teal">
          Has played {mem.classes} past class{mem.classes === 1 ? '' : 'es'}
          {mem.classes ? `: it starts from what ${mem.classes === 1 ? 'that class' : 'they'} taught it.` : ' so far. From the next class on, it starts from what this one teaches it.'}
        </p>
      )}

      <p className="text-xl leading-snug text-ink" aria-live="polite">
        {description.headline}
      </p>

      <ul className="space-y-2">
        {description.bars.map((b) => (
          <li key={b.label}>
            <div className="flex items-baseline justify-between gap-2 text-lg">
              <span className="min-w-0 truncate text-ink-2">{b.label}</span>
              <span className="font-mono text-2xl leading-none text-ink">{barPct(b.value)}</span>
            </div>
            <div className="h-4 border-2 border-black bg-panel2" role="presentation">
              <motion.div className="h-full bg-gold" initial={false} animate={{ width: `${Math.max(0, Math.min(1, b.value)) * 100}%` }} transition={t} />
            </div>
            {b.note && <p className="text-base text-ink-3">{b.note}</p>}
          </li>
        ))}
      </ul>

      <div className="min-h-[3.5rem] border-t-2 border-panel2 pt-3">
        <span className="label">ITS LAST MOVE</span>
        <p className="text-lg leading-snug text-ink-2">{why ?? 'No moves yet. It explains each move once the round is over.'}</p>
      </div>

      {presenter && (
        <div className="space-y-2">
          <label className="flex cursor-pointer items-center gap-3 text-lg text-ink-2">
            <input type="checkbox" className="h-5 w-5 accent-gold" checked={showNext} onChange={(e) => setShowNext(e.target.checked)} />
            Show its next move (presenter only)
          </label>
          {showNext && nextWhy && <p className="border-2 border-gold p-2 text-lg leading-snug text-gold">Next: {nextWhy}</p>}
          {game && (
            <>
              <label className="flex cursor-pointer items-center gap-3 text-lg text-ink-2">
                <input type="checkbox" className="h-5 w-5 accent-gold" checked={mem.on} onChange={(e) => setRemember(e.target.checked)} />
                Remember past classes (presenter only)
              </label>
              {mem.on && (
                <button
                  className="btn-text text-red"
                  onClick={() => {
                    if (window.confirm('Forget all classes? Every Learner forgets what past classes taught it.')) forgetAllClasses();
                  }}
                >
                  FORGET ALL CLASSES
                </button>
              )}
            </>
          )}
        </div>
      )}

      {showChart && data.length > 1 && (
        <div>
          <span className="label">HOW IT LEARNED</span>
          {trailLabel && <p className="text-base text-ink-3">{trailLabel}, after each {trailUnit}</p>}
          <div className="mt-2 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="round" {...axis} />
                <YAxis {...axis} domain={trailDomain} tickFormatter={trailFormat} width={56} />
                <Tooltip {...tooltip} formatter={(v: number) => [trailFormat(v), trailLabel ?? 'belief']} labelFormatter={(r) => `After ${trailUnit} ${r}`} />
                <Line type="linear" dataKey="v" stroke={SERIES.gold} strokeWidth={3} dot={{ r: 3, fill: SERIES.gold }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <button
        className="btn-text text-red"
        onClick={() => {
          if (window.confirm(`Wipe its memory? ${character} forgets everything it has learned about this class.`)) onWipe();
        }}
      >
        WIPE ITS MEMORY
      </button>
    </section>
  );
}
