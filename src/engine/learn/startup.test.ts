import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../random';
import { breakEvenFight, entryValue, fightEstimate, playMarkets, startLearner, textbookIncumbentVsLearner, type StartBelief } from './startup';
import { drawDemand, incumbentChoice, incumbentPayoff, leafPayoff } from '../startup';

const ctx = { p: 0.6 };
const fight = (b: StartBelief) => startLearner.update(b, { entered: true, action: 'Fight' }, ctx);

describe('Startup founder learner', () => {
  it('matches the closed form p(6 − 8f) + (1 − p)(1 − 4f)', () => {
    for (const p of [0, 0.2, 0.6, 1]) for (const f of [0, 0.3, 0.7, 1]) expect(entryValue(f, p)).toBeCloseTo(p * (6 - 8 * f) + (1 - p) * (1 - 4 * f), 12);
    expect(breakEvenFight(0.6)).toBeCloseTo(0.625, 12);
  });

  it('enters at its prior: f̂ = 0.25, value 2.4', () => {
    const b = startLearner.prior(ctx);
    expect(fightEstimate(b)).toBeCloseTo(0.25, 12);
    expect(entryValue(fightEstimate(b), 0.6)).toBeCloseTo(2.4, 12);
    expect(startLearner.act(b, ctx, Math.random).action).toBe('Enter');
  });

  it('still enters after one fight (f̂ = 0.5, value 0.8)', () => {
    const b = fight(startLearner.prior(ctx));
    expect(fightEstimate(b)).toBeCloseTo(0.5, 12);
    expect(entryValue(0.5, 0.6)).toBeCloseTo(0.8, 12);
    expect(startLearner.act(b, ctx, Math.random).action).toBe('Enter');
  });

  it('stays out after two fights (f̂ = 0.625, value 0: ties stay out) and never enters again', () => {
    const b = fight(fight(startLearner.prior(ctx)));
    expect(fightEstimate(b)).toBeCloseTo(0.625, 12);
    expect(entryValue(0.625, 0.6)).toBeCloseTo(0, 12);
    expect(startLearner.act(b, ctx, Math.random).action).toBe('Stay Out');
    expect(startLearner.update(b, { entered: false }, ctx)).toEqual(b);
    const run = playMarkets(() => 'Fight', 0.6, mulberry32(9));
    expect(run.log.map((m) => m.entered)).toEqual([true, true, false, false, false]);
    expect(fightEstimate(run.belief)).toBeCloseTo(0.625, 12);
  });

  it('against an always-accommodating incumbent it enters all 5 markets and f̂ falls', () => {
    const run = playMarkets(() => 'Accommodate', 0.6, mulberry32(4));
    expect(run.log.every((m) => m.entered)).toBe(true);
    // Before the fifth market (after 4 entries): 0.5 / 6 ≈ 0.083; after all five: 0.5 / 7.
    expect(run.log[3].f).toBeCloseTo(0.083, 3);
    expect(fightEstimate(run.belief)).toBeCloseTo(0.5 / 7, 12);
  });

  it('keeps its belief through a JSON round-trip', () => {
    const b = fight(startLearner.prior(ctx));
    expect(JSON.parse(JSON.stringify(b))).toEqual(b);
  });
});

describe('Learner-mode benchmark', () => {
  it('the textbook incumbent accommodates, so a fresh founder enters every market; demand comes from the same world seed', () => {
    const seed = 42;
    const rng = mulberry32(seed);
    const demands = Array.from({ length: 5 }, () => drawDemand(0.6, rng));
    const expected = demands.reduce((s, d) => s + leafPayoff(d, 'Accommodate', false)[1], 0);
    expect(textbookIncumbentVsLearner(seed, 0.6, false, 5)).toBe(expected);
  });

  it('with reputation it fights in Low, which can keep the founder out of later markets', () => {
    for (const seed of [1, 2, 3, 4]) {
      const run = playMarkets((d) => incumbentChoice(d, true), 0.6, mulberry32(seed));
      const expected = run.log.reduce((s, m) => s + incumbentPayoff(m.entered, m.demand, m.action, true), 0);
      expect(textbookIncumbentVsLearner(seed, 0.6, true, 5)).toBe(expected);
    }
  });
});
