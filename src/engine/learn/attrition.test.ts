import { describe, expect, it } from 'vitest';
import { concedeProbInMinute } from '../attrition';
import { mulberry32 } from '../random';
import { attCtx, attLearner, estimate, playStandoff, verdict, type AttBelief } from './attrition';

const ctx0 = attCtx(0);
const h0 = concedeProbInMinute(0, 20, 0);

describe('Waiting Game learner', () => {
  it('starts at the textbook rate with weight 10', () => {
    const b = attLearner.prior(ctx0);
    expect(estimate(b)).toBeCloseTo(h0, 12);
    expect(h0).toBeCloseTo(0.0952, 4);
    expect(b.a + b.b).toBeCloseTo(10, 12);
    expect(verdict(b, ctx0)).toBe('textbook');
  });

  it('at its prior it gives in with exactly the textbook probability', () => {
    const b = attLearner.prior(ctx0);
    expect(attLearner.act(b, ctx0, () => h0 - 1e-9).action).toBe('concede');
    expect(attLearner.act(b, ctx0, () => h0).action).toBe('wait');
    const rng = mulberry32(7);
    let n = 0;
    const N = 40000;
    for (let i = 0; i < N; i++) if (attLearner.act(b, ctx0, rng).action === 'concede') n++;
    expect(n / N).toBeCloseTo(h0, 2);
  });

  it('waits after the class gives in at its first minute', () => {
    const b = playStandoff(attLearner.prior(ctx0), 0, mulberry32(1)).belief;
    expect(estimate(b)).toBeCloseTo((h0 * 10 + 1) / 11, 12);
    expect(estimate(b)).toBeCloseTo(0.1775, 3);
    expect(verdict(b, ctx0)).toBe('soft');
    expect(attLearner.act(b, ctx0, () => 0).action).toBe('wait');
  });

  it('gives in at once after two standoffs the class sat out minute 0', () => {
    let b: AttBelief = attLearner.prior(ctx0);
    for (let i = 0; i < 2; i++) b = attLearner.update(b, { classConceded: false }, ctx0);
    expect(estimate(b)).toBeCloseTo(0.0793, 4);
    expect(verdict(b, ctx0)).toBe('tough');
    expect(attLearner.act(b, ctx0, () => 0.999).action).toBe('concede');
    // And the full standoff: the class waits, so it gives in during minute 0.
    const s = playStandoff(b, Infinity, mulberry32(3));
    expect(s).toMatchObject({ minute: 1, classConceded: false });
  });

  it('sees nothing after it gives in (censoring): one minute watched per minute played', () => {
    const prior = attLearner.prior(ctx0);
    const s = playStandoff(prior, Infinity, mulberry32(11));
    expect(s.belief.a).toBeCloseTo(prior.a, 12);
    expect(s.belief.b - prior.b).toBeCloseTo(s.minute, 12);
  });

  it('keeps its belief through a JSON round-trip', () => {
    let b = attLearner.prior(ctx0);
    b = playStandoff(b, 0, mulberry32(5)).belief;
    const back = JSON.parse(JSON.stringify(b)) as AttBelief;
    expect(back).toEqual(b);
    expect(attLearner.describe(back, ctx0)).toEqual(attLearner.describe(b, ctx0));
  });
});
