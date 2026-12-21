import type { Bimatrix } from '../bimatrix';
import { chickenGame, solveChicken, STRAIGHT, SWERVE, type Move } from '../chicken';
import type { Rng } from '../random';
import { field, logistic, MEMORY_WEIGHT, type Description, type Learner } from './common';

/*
 * Chicken: the other driver learns by weighted fictitious play and chooses with a logit rule.
 *
 * Belief: how often the class goes straight,
 *   b = (w0·b0 + Σ γ^(n−i)·x_i) / (w0 + Σ γ^(n−i)),   x_i = 1 if the class went straight in round i,
 * starting from the class's own MSNE probability b0, worth w0 pseudo-rounds, with older rounds
 * discounted by γ. Choice: P(AI straight) = logistic(β·(U_D − U_S)), where U_D and U_S are the AI's
 * (column) expected payoffs against b, read from the bimatrix, so Truck mode needs no special case.
 */

export const LEARN = {
  /** Strength of the prior, in pseudo-rounds. */
  w0: 10,
  /** Weight kept by each older round. */
  gamma: 0.85,
  /** How sharply it chooses the better action (0 = coin flip, ∞ = always the best reply). */
  beta: 3,
} as const;

export type ChickenCtx = { asymmetric: boolean };

/**
 * Plain-JSON belief: the discounted count of the class's Straight moves, the discounted number of
 * rounds, and how many rounds it has seen. The prior b0 comes from the game, not the belief, so the
 * memory carries over if the presenter flips the Truck toggle between series.
 */
export type ChickenBelief = { num: number; den: number; seen: number };

/** The class's MSNE probability of going straight in this game (the row player's mix). */
export const priorStraight = (ctx: ChickenCtx) => solveChicken(ctx.asymmetric).mixed.rowP1;

/** Its estimate that the class goes straight. */
export function beliefStraight(b: ChickenBelief, ctx: ChickenCtx): number {
  const { w0 } = LEARN;
  return (w0 * priorStraight(ctx) + b.num) / (w0 + b.den);
}

/** The AI's (column) expected payoff from each of its moves if the class goes straight with probability q. */
export function aiPayoffs(game: Bimatrix, q: number): { straight: number; swerve: number } {
  const col = (r: Move, c: Move) => game.payoffs[r][c][1];
  return {
    straight: q * col(STRAIGHT, STRAIGHT) + (1 - q) * col(SWERVE, STRAIGHT),
    swerve: q * col(STRAIGHT, SWERVE) + (1 - q) * col(SWERVE, SWERVE),
  };
}

/** P(AI goes straight) under its current belief. */
export function pAiStraight(b: ChickenBelief, ctx: ChickenCtx): number {
  const u = aiPayoffs(chickenGame(ctx.asymmetric), beliefStraight(b, ctx));
  return logistic(LEARN.beta * (u.straight - u.swerve));
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** A probability for a sentence: never "0%" or "100%" for something that can still happen. */
export const chance = (v: number) => (v > 0 && v < 0.005 ? 'under 1%' : v < 1 && v > 0.995 ? 'over 99%' : pct(v));
const num = (v: number) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2).replace(/\.?0+$/, ''));

export const chickenLearner: Learner<ChickenBelief, ChickenCtx, Move, Move> = {
  prior: () => ({ num: 0, den: 0, seen: 0 }),

  act(b, ctx, rng: Rng) {
    const q = beliefStraight(b, ctx);
    const u = aiPayoffs(chickenGame(ctx.asymmetric), q);
    const p = pAiStraight(b, ctx);
    const action: Move = rng() < p ? STRAIGHT : SWERVE;
    const lean =
      Math.abs(u.straight - u.swerve) < 1e-9
        ? 'Both moves were worth the same to me, so it was a coin flip'
        : u.straight > u.swerve
          ? `Going straight looked better (${num(u.straight)} vs ${num(u.swerve)} for swerving), so I chose to go straight with probability ${chance(p)}`
          : `Swerving looked better (${num(u.swerve)} vs ${num(u.straight)} for going straight), so I chose to go straight with probability only ${chance(p)}`;
    return { action, why: `I expected you to go straight ${pct(q)} of the time. ${lean}, and I ${action === STRAIGHT ? 'went straight' : 'swerved'}.` };
  },

  update(b, obs) {
    const { gamma } = LEARN;
    return { num: gamma * b.num + (obs === STRAIGHT ? 1 : 0), den: gamma * b.den + 1, seen: b.seen + 1 };
  },

  describe(b, ctx): Description {
    const q = beliefStraight(b, ctx);
    const p = pAiStraight(b, ctx);
    const headline =
      b.seen === 0
        ? `It starts out expecting the textbook: you go straight ${pct(q)} of the time.`
        : `It thinks you go straight ${pct(q)} of the time, so it ${p > 0.6 ? 'mostly goes straight' : p < 0.4 ? 'mostly swerves' : 'is torn'}.`;
    return {
      headline,
      bars: [
        { label: 'You go straight', value: q, note: b.seen ? `its belief after ${b.seen} round${b.seen === 1 ? '' : 's'}; recent ones count most` : 'its belief before any rounds' },
        { label: 'It goes straight next', value: p },
      ],
    };
  },
};

/* ---------- Two learners: plain fictitious play against each other ---------- */

/** Prior counts a driver holds about the other: so many Straights and Swerves seen. */
export type Counts = { straight: number; swerve: number };

export type TwoLearnersPoint = { round: number; freqA: number; freqB: number; crashRate: number; bothSwerveRate: number };

/**
 * Both drivers use plain fictitious play: count the other's past moves (no discount), best-respond
 * to the empirical frequency, ties → Swerve. `priorA` is what A believes about B before round 1, and
 * `priorB` what B believes about A. Deterministic: no randomness at all.
 */
export function twoLearners(rounds: number, priorA: Counts, priorB: Counts, asymmetric = false) {
  const g = chickenGame(asymmetric);
  const row = (r: Move, c: Move) => g.payoffs[r][c][0];
  const col = (r: Move, c: Move) => g.payoffs[r][c][1];
  // A is the row player, B the column player.
  const aBelief = { ...priorA }; // A's counts of B's moves
  const bBelief = { ...priorB }; // B's counts of A's moves
  let aStraight = 0;
  let bStraight = 0;
  let crashes = 0;
  let bothSwerve = 0;
  const series: TwoLearnersPoint[] = [];
  const step = Math.max(1, Math.floor(rounds / 100));
  for (let t = 1; t <= rounds; t++) {
    const qB = aBelief.straight / (aBelief.straight + aBelief.swerve);
    const qA = bBelief.straight / (bBelief.straight + bBelief.swerve);
    const aD = qB * row(STRAIGHT, STRAIGHT) + (1 - qB) * row(STRAIGHT, SWERVE);
    const aS = qB * row(SWERVE, STRAIGHT) + (1 - qB) * row(SWERVE, SWERVE);
    const bD = qA * col(STRAIGHT, STRAIGHT) + (1 - qA) * col(SWERVE, STRAIGHT);
    const bS = qA * col(STRAIGHT, SWERVE) + (1 - qA) * col(SWERVE, SWERVE);
    const a: Move = aD > aS ? STRAIGHT : SWERVE;
    const b: Move = bD > bS ? STRAIGHT : SWERVE;
    if (a === STRAIGHT) aStraight++;
    if (b === STRAIGHT) bStraight++;
    if (a === STRAIGHT && b === STRAIGHT) crashes++;
    if (a === SWERVE && b === SWERVE) bothSwerve++;
    if (b === STRAIGHT) aBelief.straight++;
    else aBelief.swerve++;
    if (a === STRAIGHT) bBelief.straight++;
    else bBelief.swerve++;
    if (t % step === 0 || t === rounds) series.push({ round: t, freqA: aStraight / t, freqB: bStraight / t, crashRate: crashes / t, bothSwerveRate: bothSwerve / t });
  }
  const last = series[series.length - 1];
  return { series, freqA: last.freqA, freqB: last.freqB, crashRate: last.crashRate, bothSwerveRate: last.bothSwerveRate, msneCrash: solveChicken(asymmetric).crashProb };
}

/**
 * Memory across classes: a past class's belief counts as MEMORY_WEIGHT × w0 rounds of play
 * before this class starts. Those rounds fade like any old round (γ per round).
 */
export function rememberChicken(prior: ChickenBelief, past: unknown, ctx: ChickenCtx): ChickenBelief {
  const num = field(past, 'num');
  const den = field(past, 'den');
  if (typeof num !== 'number' || typeof den !== 'number' || !Number.isFinite(num) || !Number.isFinite(den) || den < 0 || num < 0) return prior;
  const bPast = beliefStraight({ num, den, seen: 0 }, ctx);
  const w = MEMORY_WEIGHT * LEARN.w0;
  return { num: prior.num + w * bPast, den: prior.den + w, seen: prior.seen };
}
