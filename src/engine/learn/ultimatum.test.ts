import { describe, expect, it } from 'vitest';
import { OFFERS } from '../ultimatum';
import { mulberry32 } from '../random';
import { bestGuess, MIN_PRIOR, playSeries, textbookResponderVsLearner, ultLearner as L } from './ultimatum';

const mass = (post: number[], keep: (m: number) => boolean) => OFFERS.reduce((s, m, i) => s + (keep(m) ? post[i] : 0), 0);

describe('Ultimatum learner (censored Bayes, Thompson sampling)', () => {
  it('the prior is the experimental shape, normalized to sum to 1 (the raw weights add to 1.01)', () => {
    expect(MIN_PRIOR).toHaveLength(OFFERS.length);
    const post = L.prior({}).post;
    expect(post.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    post.forEach((p, i) => expect(p).toBeCloseTo(MIN_PRIOR[i] / 1.01, 12));
  });

  it('accepted at 3,000: at least 98% of its belief is on m ≤ 3,000', () => {
    const b = L.update(L.prior({}), { offer: 3000, accepted: true }, {});
    expect(mass(b.post, (m) => m <= 3000)).toBeGreaterThanOrEqual(0.98);
  });

  it('rejected at 4,000: at least 90% of its belief is on m > 4,000', () => {
    const b = L.update(L.prior({}), { offer: 4000, accepted: false }, {});
    expect(mass(b.post, (m) => m > 4000)).toBeGreaterThanOrEqual(0.9);
  });

  it('Thompson sampling offers exactly the sampled minimum, with a plain reason', () => {
    const b = L.prior({});
    const rng = mulberry32(9);
    const counts = new Map<number, number>();
    for (let i = 0; i < 20000; i++) {
      const a = L.act(b, {}, rng).action;
      counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    OFFERS.forEach((m, i) => expect(Math.abs((counts.get(m) ?? 0) / 20000 - b.post[i])).toBeLessThan(0.01));
    expect(L.act(b, {}, () => 0.5).why).toBe('I guessed your minimum is ₹3,000, so I offered exactly that.');
  });

  it('over 2,000 seeds a tough class (minimum 6,000) banks more than a soft one (1,000), and is offered at least ₹5,500 by round 5', () => {
    let tough = 0;
    let soft = 0;
    let lastOffer = 0;
    const N = 2000;
    for (let s = 1; s <= N; s++) {
      const t = playSeries(6000, mulberry32(s));
      tough += t.bank;
      lastOffer += t.offers[4];
      soft += playSeries(1000, mulberry32(s)).bank;
    }
    expect(tough / N).toBeGreaterThan(soft / N);
    expect(lastOffer / N).toBeGreaterThanOrEqual(5500);
  });

  it('the belief is plain JSON; describe has 11 bars and a best guess', () => {
    const b = L.update(L.prior({}), { offer: 2000, accepted: false }, {});
    expect(JSON.parse(JSON.stringify(b))).toEqual(b);
    const d = L.describe(b, {});
    expect(d.bars).toHaveLength(11);
    expect(d.headline).toMatch(new RegExp(`₹${bestGuess(b).min.toLocaleString('en-IN')}`));
  });
});

describe('Learner-mode benchmark', () => {
  it('replays the textbook Responder (accept anything above ₹0) against a fresh proposer with the same seed', () => {
    for (const seed of [1, 2, 3]) {
      const expected = playSeries(OFFERS[1], mulberry32(seed), 5).bank;
      expect(textbookResponderVsLearner(seed, 5)).toBe(expected);
    }
    expect(textbookResponderVsLearner(7, 3)).toBe(playSeries(OFFERS[1], mulberry32(7), 3).bank);
  });
});
