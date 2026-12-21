import { useMemo, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Panel } from '../../components/comic';
import { SERIES, axis, grid, legend, tooltip } from '../../components/chartTheme';
import { RED, Slider, Stat } from '../../components/ui';
import { solveChicken } from '../../engine/chicken';
import { twoLearners } from '../../engine/learn/chicken';

const ROUNDS = 500;
const PRIOR_SWERVES = 9;
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

/**
 * Two learners: both drivers use plain fictitious play against each other, on two ordinary cars.
 * Driver A starts believing B goes straight 1 time in 10; a slider sets B's starting belief about A.
 */
export function TwoLearnersCard() {
  const [k, setK] = useState(1);
  const msne = solveChicken(false);
  const r = useMemo(() => twoLearners(ROUNDS, { straight: 1, swerve: PRIOR_SWERVES }, { straight: k, swerve: PRIOR_SWERVES }), [k]);
  const same = k === 1;
  return (
    <Panel className="mt-8 space-y-6 p-4 sm:p-6">
      <div>
        <div className="font-pixel text-xs text-gold">TWO LEARNERS</div>
        <h3 className="mt-2 text-2xl">What if both drivers learn?</h3>
        <p className="mt-2 max-w-3xl text-xl text-ink-2">
          Two ordinary cars meet {ROUNDS} times. Each counts how often the other went straight so far and plays the best reply to that (fictitious play; a tie means swerve).
          No randomness at all.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-3">
          <Slider
            label="Driver B's starting belief about A"
            value={k}
            min={1}
            max={3}
            step={1}
            onChange={setK}
            format={(v) => `${v} straight in ${v + PRIOR_SWERVES}`}
          />
          <p className="text-lg text-ink-3">Driver A always starts at 1 straight in {1 + PRIOR_SWERVES}. {same ? 'Same start: identical twins.' : 'Different starts.'}</p>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="A goes straight" value={pct(r.freqA)} sub={`MSNE ${pct(msne.mixed.rowP1, 0)}`} />
            <Stat label="B goes straight" value={pct(r.freqB)} sub={`MSNE ${pct(msne.mixed.colP1, 0)}`} />
            <Stat label="Crash rate" value={pct(r.crashRate)} sub={`mixing at the MSNE: ${pct(r.msneCrash)}`} color={RED} />
            <Stat label="Both swerve" value={pct(r.bothSwerveRate)} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div>
            <div className="label">HOW OFTEN EACH GOES STRAIGHT (RUNNING)</div>
            <div className="mt-2 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={r.series} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="round" {...axis} />
                  <YAxis {...axis} domain={[0, 1]} tickFormatter={(v) => pct(v, 0)} width={60} />
                  <Tooltip {...tooltip} formatter={(v: number) => pct(v)} labelFormatter={(l) => `Round ${l}`} />
                  <Legend {...legend} />
                  <ReferenceLine y={msne.mixed.rowP1} stroke={SERIES.gold} strokeDasharray="6 4" />
                  <Line type="linear" dataKey="freqA" name="Driver A" stroke={SERIES.blue} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="freqB" name="Driver B" stroke={SERIES.red} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <div className="label">CRASH RATE (RUNNING)</div>
            <div className="mt-2 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={r.series} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="round" {...axis} />
                  <YAxis {...axis} domain={[0, 0.2]} tickFormatter={(v) => pct(v, 0)} width={60} />
                  <Tooltip {...tooltip} formatter={(v: number) => pct(v)} labelFormatter={(l) => `Round ${l}`} />
                  <Legend {...legend} />
                  <ReferenceLine y={r.msneCrash} stroke={SERIES.gold} strokeDasharray="6 4" />
                  <Line type="linear" dataKey="crashRate" name="Crashes" stroke={SERIES.red} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
      <p className="text-xl font-bold">Frequencies can match Nash while the actual play looks nothing like it.</p>
      <p className="text-lg text-ink-2">
        {same
          ? `With the same start, both frequencies settle at ${pct(msne.mixed.rowP1, 0)}, just as Robinson (1951) and Miyasawa (1961) proved for 2 × 2 games. But the twins move in lockstep: they crash together or swerve together, so ${pct(r.crashRate, 0)} of meetings are crashes, ten times the ${pct(r.msneCrash, 0)} of true mixing. (Their two lines lie on top of each other.)`
          : 'With a slightly different start, one driver learns the other is soft and goes straight every time: play locks into a pure equilibrium.'}{' '}
        The dashed gold lines are the mixed equilibrium.
      </p>
    </Panel>
  );
}
