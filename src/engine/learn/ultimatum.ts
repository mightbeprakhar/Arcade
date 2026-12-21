import { OFFERS, PIE } from '../ultimatum';
import type { Rng } from '../random';
import { blendWeights, field, normalize, sampleFrom, stream, type Description, type Learner } from './common';

/*
 * Ultimatum, Responder mode: one regular proposer comes back for all 5 rounds and learns the
 * class's minimum acceptable offer m.
 *
 * It never sees the minimum itself, only accept or reject (censored data): an acceptance at x says
 * m ≤ x, a rejection says m > x. It allows a small tremble ε, so one odd answer cannot rule anything
 * out for ever. To choose an offer it uses Thompson sampling: draw one m from its belief and offer
 * exactly that, so it mostly offers what it thinks will just pass, and sometimes tests lower or higher.
 */

export const LEARN = {
  /** Chance a class answer goes against its own minimum. */
  epsilon: 0.05,
} as const;

/**
 * Prior over the class's minimum, for m = 0, 1,000, …, 10,000. A rough shape from ultimatum
 * experiments, where offers below about 20% of the pie are often rejected. These weights (from
 * the design spec) add up to 1.01, so prior() normalizes them.
 */
export const MIN_PRIOR = [0.1, 0.15, 0.2, 0.2, 0.15, 0.12, 0.05, 0.02, 0.01, 0.005, 0.005];

export type UltCtx = Record<string, never>;
/** Plain-JSON belief: probability of each possible minimum, in the order of OFFERS. */
export type UltBelief = { post: number[] };
export type UltObs = { offer: number; accepted: boolean };

const r = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Its single most likely minimum, and how sure it is of it. */
export function bestGuess(b: UltBelief): { min: number; p: number } {
  let i = 0;
  b.post.forEach((p, j) => (p > b.post[i] ? (i = j) : null));
  return { min: OFFERS[i], p: b.post[i] };
}

/** P(the class accepts an offer of x) under its belief (with the tremble). */
export function pAccept(b: UltBelief, x: number): number {
  const { epsilon } = LEARN;
  return OFFERS.reduce((s, m, i) => s + b.post[i] * (m <= x ? 1 - epsilon / 2 : epsilon / 2), 0);
}

export const ultLearner: Learner<UltBelief, UltCtx, number, UltObs> = {
  prior: () => ({ post: normalize(MIN_PRIOR) }),

  act(b, _ctx, rng: Rng) {
    const offer = OFFERS[sampleFrom(b.post, rng)];
    return { action: offer, why: `I guessed your minimum is ${r(offer)}, so I offered exactly that.` };
  },

  update(b, { offer, accepted }) {
    const { epsilon } = LEARN;
    const hi = 1 - epsilon / 2;
    const lo = epsilon / 2;
    return {
      post: normalize(
        b.post.map((p, i) => {
          const consistent = accepted ? OFFERS[i] <= offer : OFFERS[i] > offer;
          return p * (consistent ? hi : lo);
        }),
      ),
    };
  },

  describe(b): Description {
    const g = bestGuess(b);
    return {
      headline: `Its best guess at your minimum is ${r(g.min)} (${pct(g.p)} sure).`,
      bars: OFFERS.map((m, i) => ({ label: m === 0 ? 'Minimum ₹0' : `Minimum ${r(m)}`, value: b.post[i] })),
    };
  },
};

/** One 5-round series: the class holds a fixed minimum; returns its bank and the offers it got. */
export function playSeries(min: number, mind: Rng, rounds = 5, start: UltBelief = ultLearner.prior({})) {
  let b = start;
  let bank = 0;
  const offers: number[] = [];
  for (let t = 0; t < rounds; t++) {
    const offer = ultLearner.act(b, {}, mind).action;
    const accepted = offer >= min;
    if (accepted) bank += offer;
    offers.push(offer);
    b = ultLearner.update(b, { offer, accepted }, {});
  }
  return { bank, offers, belief: b, proposerBank: offers.reduce((s, x) => s + (x >= min ? PIE - x : 0), 0) };
}

/** Learner-mode benchmark: the textbook responder (accept anything above ₹0) against a fresh proposer with the same `mind` seed. */
export function textbookResponderVsLearner(mindSeed: number, rounds: number, start?: UltBelief): number {
  return playSeries(OFFERS[1], stream(mindSeed).next, rounds, start).bank;
}

/** Memory across classes: the past class's belief about the minimum joins the prior at half its weight. */
export function rememberUlt(prior: UltBelief, past: unknown): UltBelief {
  return { post: blendWeights(prior.post, field(past, 'post')) };
}
