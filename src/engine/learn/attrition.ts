import { ATTRITION, concedeProbInMinute } from '../attrition';
import type { Rng } from '../random';
import { betaMean, blendBeta, field, type Description, type Learner } from './common';

/*
 * Waiting Game: a roommate who learns how soft the class is.
 *
 * It keeps a Beta(a, b) belief on h, the class's chance of giving in during any one minute. Each
 * minute it watches is one Bernoulli trial: the class waited (failure, b + 1) or gave in (success,
 * a + 1). Minutes after the roommate itself gives in are never seen, so its data are censored: a
 * class that would have held out for ever looks the same as one that was about to crack.
 *
 * Its prior mean is the textbook rate for minute 0, h*(0), with weight 10. Each minute it compares
 * its estimate ĥ with the textbook rate h*(t):
 *   ĥ > 1.15·h*(t)  the class looks soft, so it waits;
 *   ĥ < 0.85·h*(t)  the class looks tough, so it gives in now;
 *   otherwise       it gives in with probability h*(t), exactly like the textbook roommate.
 * So at its prior it is the textbook roommate, and only leaving the equilibrium moves it.
 * The belief carries over from one standoff to the next.
 */

export const LEARN = {
  /** Prior weight a + b: how many minutes of evidence the prior is worth. */
  strength: 10,
  /** ĥ above this multiple of h*(t): the class looks soft, so wait. */
  soft: 1.15,
  /** ĥ below this multiple of h*(t): the class looks tough, so give in now. */
  tough: 0.85,
} as const;

export type AttCtx = { c: number; g: number; V: number; minute: number };
export type AttAction = 'wait' | 'concede';
/** Plain-JSON belief: Beta(a, b) on the class's per-minute chance of giving in. */
export type AttBelief = { a: number; b: number };
/** One minute watched: did the class give in during it? */
export type AttObs = { classConceded: boolean };

export const attCtx = (minute: number, g = 0, c: number = ATTRITION.c, V: number = ATTRITION.V): AttCtx => ({ c, g, V, minute });

/** The textbook chance of giving in during minute t (constant when costs do not escalate). */
export const textbookRate = (ctx: AttCtx) => concedeProbInMinute(ctx.minute, ctx.c, ctx.g, ctx.V);

/** Its estimate ĥ of the class's per-minute chance of giving in. */
export const estimate = (b: AttBelief) => betaMean(b.a, b.b);

/** Minutes of the class it has actually watched (its evidence beyond the prior). */
export const minutesSeen = (b: AttBelief) => Math.round(b.a + b.b - LEARN.strength);

/** Which rule applies: the class looks soft, tough, or about textbook. */
export function verdict(b: AttBelief, ctx: AttCtx): 'soft' | 'tough' | 'textbook' {
  const h = estimate(b);
  const star = textbookRate(ctx);
  if (h > LEARN.soft * star) return 'soft';
  if (h < LEARN.tough * star) return 'tough';
  return 'textbook';
}

const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;

export const attLearner: Learner<AttBelief, AttCtx, AttAction, AttObs> = {
  prior(ctx) {
    const h0 = concedeProbInMinute(0, ctx.c, ctx.g, ctx.V);
    return { a: h0 * LEARN.strength, b: (1 - h0) * LEARN.strength };
  },

  act(b, ctx, rng: Rng) {
    const h = estimate(b);
    const star = textbookRate(ctx);
    const v = verdict(b, ctx);
    if (v === 'soft')
      return {
        action: 'wait',
        why: `I think you give in ${pct1(h)} of minutes, more than the ${pct1(star)} that makes waiting break even, so I waited you out.`,
      };
    if (v === 'tough')
      return {
        action: 'concede',
        why: `I think you give in only ${pct1(h)} of minutes, less than the ${pct1(star)} that makes waiting worth it, so I gave in.`,
      };
    const action: AttAction = rng() < star ? 'concede' : 'wait';
    return {
      action,
      why: `You look like the textbook roommate (${pct1(h)} a minute), so I played the textbook too: give in with probability ${pct1(star)}, and this time I ${action === 'concede' ? 'gave in' : 'waited'}.`,
    };
  },

  update(b, { classConceded }) {
    return classConceded ? { a: b.a + 1, b: b.b } : { a: b.a, b: b.b + 1 };
  },

  describe(b, ctx): Description {
    const h = estimate(b);
    const star = textbookRate(ctx);
    const v = verdict(b, ctx);
    const n = minutesSeen(b);
    const headline =
      v === 'soft'
        ? 'It thinks you crack easily, so it will wait you out.'
        : v === 'tough'
          ? 'It thinks you will outlast it, so it gives in straight away.'
          : 'It thinks you play like the textbook, so it does too.';
    return {
      headline,
      bars: [
        { label: 'You give in, per minute', value: h, note: n ? `its estimate after watching ${n} minute${n === 1 ? '' : 's'} of you` : 'its starting guess: the textbook rate' },
        { label: 'Break-even rate now', value: star, note: 'above this it waits; well below it gives in' },
      ],
    };
  },
};

/**
 * One standoff against a class that gives in at minute `classQuitsAt` (Infinity = never).
 * Each minute the roommate decides on the belief it had before that minute (the moves are
 * simultaneous), then watches the class's choice. If both give in in the same minute, the class
 * moved first (as in the game, where the class's Concede vote ends the minute at once).
 */
export function playStandoff(belief: AttBelief, classQuitsAt: number, mind: Rng, g = 0, maxMinutes = 200) {
  let b = belief;
  for (let t = 0; t < maxMinutes; t++) {
    const ctx = attCtx(t, g);
    const move = attLearner.act(b, ctx, mind).action;
    const classConceded = t >= classQuitsAt;
    b = attLearner.update(b, { classConceded }, ctx);
    if (classConceded) return { belief: b, minute: t, classConceded: true };
    if (move === 'concede') return { belief: b, minute: t + 1, classConceded: false };
  }
  return { belief: b, minute: maxMinutes, classConceded: false };
}

/** Memory across classes: the past class's ĥ joins the prior with half the prior's weight (5 minutes). */
export function rememberAtt(prior: AttBelief, past: unknown): AttBelief {
  const a = field(past, 'a');
  const b = field(past, 'b');
  return typeof a === 'number' && typeof b === 'number' && a > 0 && b > 0 ? blendBeta(prior, betaMean(a, b)) : prior;
}
