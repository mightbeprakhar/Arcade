import { mulberry32, type Rng } from '../random';

/*
 * Shared rules for the Learner opponents.
 *
 * Every learner is a set of pure functions over a plain-JSON belief, so a belief can sit in
 * sessionStorage, be replayed, and be tested without React. Randomness never comes from
 * Math.random: a series carries two seeded streams, `world` (chance: demand, coin flips) and
 * `mind` (the Learner's own random choices). That makes every series replayable, and lets the
 * Nash benchmark face exactly the same markets as the class did.
 */

export type BeliefBar = { label: string; value: number; note?: string };
export type Description = { headline: string; bars: BeliefBar[] };

export type Learner<Belief, Ctx, Action, Obs> = {
  /** The belief before it has seen anything. */
  prior(ctx: Ctx): Belief;
  /** Its next move, with one plain sentence saying why. */
  act(b: Belief, ctx: Ctx, rng: Rng): { action: Action; why: string };
  /** The belief after one more observation. */
  update(b: Belief, obs: Obs, ctx: Ctx): Belief;
  /** What the Inside its head panel shows. */
  describe(b: Belief, ctx: Ctx): Description;
};

/** 1 / (1 + e^(−x)), written to stay accurate for large |x|. */
export function logistic(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

/** Mean of a Beta(a, b) distribution. */
export const betaMean = (a: number, b: number) => a / (a + b);

/** Scale non-negative weights to sum to 1. All-zero (or empty) weights become uniform. */
export function normalize(ws: number[]): number[] {
  const total = ws.reduce((s, w) => s + w, 0);
  if (!(total > 0)) return ws.map(() => (ws.length ? 1 / ws.length : 0));
  return ws.map((w) => w / total);
}

/** Draw an index with probability proportional to its weight. */
export function sampleFrom(ws: number[], rng: Rng): number {
  const total = ws.reduce((s, w) => s + w, 0);
  let u = rng() * total;
  for (let i = 0; i < ws.length; i++) {
    u -= ws[i];
    if (u < 0) return i;
  }
  // Rounding can leave u a hair above 0: return the last index with positive weight.
  for (let i = ws.length - 1; i >= 0; i--) if (ws[i] > 0) return i;
  return ws.length - 1;
}

/* ---------- the two random streams of a series ---------- */

/** Seeds for one series. Stored with the series so it can be replayed exactly. */
export type Seeds = { world: number; mind: number };

/** Fresh seeds for a new series (the only place a non-seeded source is used). */
export function newSeeds(source: () => number = Math.random): Seeds {
  const s = () => Math.floor(source() * 2 ** 32) >>> 0;
  return { world: s(), mind: s() };
}

/**
 * A random stream that can be saved and resumed: `next()` advances it, `draws` counts how far it
 * has gone, so a stored series can rebuild the stream at exactly the same point.
 */
export type Stream = { next: Rng; readonly draws: () => number };

export function stream(seed: number, skip = 0): Stream {
  const rng = mulberry32(seed);
  for (let i = 0; i < skip; i++) rng();
  let draws = skip;
  return {
    next: () => {
      draws++;
      return rng();
    },
    draws: () => draws,
  };
}

/** Both streams of a series, resumed after `used` draws from each. */
export function streams(seeds: Seeds, used: { world: number; mind: number } = { world: 0, mind: 0 }) {
  return { world: stream(seeds.world, used.world), mind: stream(seeds.mind, used.mind) };
}
