import { MARKETS, STARTUP, drawDemand, incumbentChoice, incumbentPayoff, leafPayoff, type Demand, type IncAction } from '../startup';
import type { Rng } from '../random';
import { betaMean, blendBeta, field, stream, type Description, type Learner } from './common';

/*
 * Startup entry, class = the incumbent: a founder who learns whether the class will fight.
 *
 * It keeps a Beta(a, b) belief on f, the chance the incumbent starts a price war after entry
 * (one number for both kinds of market: it is learning your temper, not the demand). Before each
 * market it enters only if entering beats staying out on average:
 *   p·[(1 − f̂)·Accommodate_H + f̂·Fight_H] + (1 − p)·[(1 − f̂)·Accommodate_L + f̂·Fight_L] > Stay out,
 * which with the standard payoffs is p·(6 − 8f̂) + (1 − p)·(1 − 4f̂) > 0. Ties stay out.
 *
 * It learns only when it enters (a fight is a success, a + 1; accommodation a failure, b + 1).
 * Once it stays out it sees nothing, so its belief never moves again: a self-confirming
 * equilibrium, the founder's side of Selten's chain-store story.
 */

export const LEARN = {
  /** Beta prior on the chance you fight: mean 0.25, worth two markets of evidence. */
  a0: 0.5,
  b0: 1.5,
} as const;

export type StartCtx = { p: number };
export type StartBelief = { a: number; b: number };
export type StartAction = 'Enter' | 'Stay Out';
/** What it saw in one market: nothing if it stayed out, otherwise your response. */
export type StartObs = { entered: false } | { entered: true; action: IncAction };

/** Its estimate f̂ of the chance you fight. */
export const fightEstimate = (b: StartBelief) => betaMean(b.a, b.b);

/** Markets it has entered (its evidence beyond the prior). */
export const entriesSeen = (b: StartBelief) => Math.round(b.a + b.b - LEARN.a0 - LEARN.b0);

/** The founder's payoff in a market of demand d if it enters and you fight with chance f. */
const founderIfEnter = (d: Demand, f: number) => (1 - f) * leafPayoff(d, 'Accommodate', false)[0] + f * leafPayoff(d, 'Fight', false)[0];

/** Expected value of entering minus staying out, at a fight chance f. */
export function entryValue(f: number, p: number): number {
  return p * founderIfEnter('High', f) + (1 - p) * founderIfEnter('Low', f) - STARTUP.stayOut[0];
}

/** The fight chance at which entering and staying out are worth the same (clamped to [0, 1]). */
export function breakEvenFight(p: number): number {
  const v0 = entryValue(0, p);
  const v1 = entryValue(1, p);
  if (v0 <= 0) return 0;
  if (v1 >= 0) return 1;
  // Rounded so 0.625 shows as 0.625, not 0.6249999…, next to an estimate of exactly 0.625.
  return Math.round((v0 / (v0 - v1)) * 1e9) / 1e9;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const num = (v: number) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(1));

export const startLearner: Learner<StartBelief, StartCtx, StartAction, StartObs> = {
  prior: () => ({ a: LEARN.a0, b: LEARN.b0 }),

  act(b, { p }) {
    const f = fightEstimate(b);
    const v = entryValue(f, p);
    const enter = v > 1e-9;
    return {
      action: enter ? 'Enter' : 'Stay Out',
      why: enter
        ? `I thought you fight ${pct(f)} of the time, so entering was worth ${num(v + STARTUP.stayOut[0])} on average against ${STARTUP.stayOut[0]} for staying out, and I entered.`
        : `I thought you fight ${pct(f)} of the time, so entering was worth only ${num(v + STARTUP.stayOut[0])} on average, no better than ${STARTUP.stayOut[0]} for staying out, and I stayed out.`,
    };
  },

  update(b, obs) {
    if (!obs.entered) return b;
    return obs.action === 'Fight' ? { a: b.a + 1, b: b.b } : { a: b.a, b: b.b + 1 };
  },

  describe(b, { p }): Description {
    const f = fightEstimate(b);
    const star = breakEvenFight(p);
    const n = entriesSeen(b);
    const enters = entryValue(f, p) > 1e-9;
    return {
      headline: enters
        ? `It thinks you fight ${pct(f)} of the time: low enough to keep entering.`
        : `It thinks you fight ${pct(f)} of the time, so it stays out, and staying out teaches it nothing.`,
      bars: [
        { label: 'You fight a price war', value: f, note: n ? `its estimate after ${n} entr${n === 1 ? 'y' : 'ies'}; it learns only when it enters` : 'its starting guess' },
        { label: 'Its stay-out point', value: star, note: 'if it thinks you fight this often or more, it stays out' },
      ],
    };
  },
};

/** A 5-market series against an incumbent policy; demand comes from `world`. */
export function playMarkets(policy: (d: Demand, t: number) => IncAction, p: number, world: Rng, markets = MARKETS, start: StartBelief = startLearner.prior({ p })) {
  let b = start;
  const log: { entered: boolean; demand: Demand; action: IncAction; f: number }[] = [];
  for (let t = 0; t < markets; t++) {
    const entered = startLearner.act(b, { p }, world).action === 'Enter';
    const demand = drawDemand(p, world);
    const action: IncAction = entered ? policy(demand, t) : 'Accommodate';
    b = startLearner.update(b, entered ? { entered: true, action } : { entered: false }, { p });
    log.push({ entered, demand, action, f: fightEstimate(b) });
  }
  return { belief: b, log };
}

/**
 * Learner-mode benchmark: the textbook incumbent (accommodate; fight in Low only when the threat is
 * credible) against a fresh founder, on the same markets (the same `world` seed draws the demand).
 */
export function textbookIncumbentVsLearner(worldSeed: number, p: number, credible: boolean, markets: number, start?: StartBelief): number {
  const run = playMarkets((d) => incumbentChoice(d, credible), p, stream(worldSeed).next, markets, start);
  return run.log.reduce((s, m) => s + incumbentPayoff(m.entered, m.demand, m.action, credible), 0);
}

/** Memory across classes: the past class's f̂ joins the prior with half the prior's weight (one market). */
export function rememberStart(prior: StartBelief, past: unknown): StartBelief {
  const a = field(past, 'a');
  const b = field(past, 'b');
  return typeof a === 'number' && typeof b === 'number' && a > 0 && b > 0 ? blendBeta(prior, betaMean(a, b)) : prior;
}
