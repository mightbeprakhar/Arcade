import { describe, expect, it } from 'vitest';
import { blendBeta, blendWeights, MEMORY_WEIGHT } from './common';
import { beliefStraight, chickenLearner, rememberChicken } from './chicken';
import { adLearner, rememberAd } from './advertising';
import { rememberUlt, ultLearner } from './ultimatum';
import { attCtx, attLearner, estimate, rememberAtt } from './attrition';
import { entryValue, fightEstimate, rememberStart, startLearner } from './startup';

describe('Memory across classes: blending a past belief into the prior', () => {
  it('a Beta prior gains half its own strength at the remembered mean', () => {
    expect(MEMORY_WEIGHT).toBe(0.5);
    expect(blendBeta({ a: 0.5, b: 1.5 }, 0.625)).toEqual({ a: 1.125, b: 1.875 });
    expect(blendBeta({ a: 1, b: 9 }, 'junk')).toEqual({ a: 1, b: 9 });
    expect(blendBeta({ a: 1, b: 9 }, 1.5)).toEqual({ a: 1, b: 9 });
  });

  it('probabilities mix 2 : 1 with the past, and a past of the wrong shape is ignored', () => {
    expect(blendWeights([0.5, 0.5], [1, 0])).toEqual([2 / 3, 1 / 3]);
    expect(blendWeights([0.5, 0.5], [1, 0, 0])).toEqual([0.5, 0.5]);
    expect(blendWeights([0.5, 0.5], null)).toEqual([0.5, 0.5]);
    expect(blendWeights([0.5, 0.5], [-1, 2])).toEqual([0.5, 0.5]);
  });

  it('Startup: a founder whose last class fought twice starts the next class at f̂ = 0.375 and still enters', () => {
    const past = { a: 2.5, b: 1.5 };
    const b = rememberStart(startLearner.prior({ p: 0.6 }), past);
    expect(fightEstimate(b)).toBeCloseTo(0.375, 12);
    expect(entryValue(fightEstimate(b), 0.6)).toBeCloseTo(1.6, 12);
    expect(startLearner.act(b, { p: 0.6 }, Math.random).action).toBe('Enter');
  });

  it('Waiting Game: a remembered soft class counts as 5 minutes of evidence', () => {
    const ctx = attCtx(0);
    const prior = attLearner.prior(ctx);
    const b = rememberAtt(prior, { a: 1.952, b: 9.048 });
    expect(b.a + b.b).toBeCloseTo(15, 12);
    expect(estimate(b)).toBeCloseTo((prior.a + 5 * (1.952 / 11)) / 15, 12);
    expect(rememberAtt(prior, { a: 'x', b: 1 })).toEqual(prior);
  });

  it('Chicken: the past counts as 5 rounds of play before this class', () => {
    const ctx = { asymmetric: false };
    const b = rememberChicken(chickenLearner.prior(ctx), { num: 6, den: 10, seen: 10 }, ctx);
    expect(b.den).toBe(5);
    const bPast = beliefStraight({ num: 6, den: 10, seen: 0 }, ctx);
    expect(beliefStraight(b, ctx)).toBeCloseTo((10 * 0.1 + 5 * bPast) / 15, 12);
    expect(rememberChicken(chickenLearner.prior(ctx), { num: 'x' }, ctx)).toEqual(chickenLearner.prior(ctx));
  });

  it('Advertising and Ultimatum: the past posterior joins at half weight and still sums to 1', () => {
    const ad = adLearner.prior({ classMoves: [], aiMoves: [] });
    const past = { post: ad.post.map((_, i) => (i === 2 ? 1 : 0)) };
    const b = rememberAd(ad, past);
    expect(b.post.reduce((s, p) => s + p, 0)).toBeCloseTo(1, 12);
    expect(b.post[2]).toBeCloseTo((1 / 7 + 0.5) / 1.5, 12);
    const u = ultLearner.prior({});
    const ub = rememberUlt(u, { post: u.post.map((_, i) => (i === 6 ? 1 : 0)) });
    expect(ub.post.reduce((s, p) => s + p, 0)).toBeCloseTo(1, 12);
    expect(ub.post[6]).toBeGreaterThan(u.post[6]);
  });
});
