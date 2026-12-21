import { describe, expect, it } from 'vitest';
import { strategyById, type Move } from '../advertising';
import { mulberry32 } from '../random';
import { alwaysAdVsLearner, adLearner, choosePlan, learnerVsLibrary, playSeason, TYPES } from './advertising';

const vs = (id: string, seed = 1) => {
  const s = strategyById(id);
  return playSeason((h, world) => s.move(h, world), mulberry32(seed));
};
const ads = (moves: Move[], from: number, to: number) => moves.slice(from - 1, to).filter((m) => m === 'A').length;
const idx = (id: string) => TYPES.findIndex((t) => t.id === id);

describe('Advertising learner (Bayesian types, receding-horizon plans)', () => {
  it('vs Always Ad: Save in week 1, Ad in weeks 2–20; sure it is Always Ad after week 3', () => {
    const r = vs('alwaysAd');
    expect(r.aiMoves[0]).toBe('S');
    expect(r.aiMoves.slice(1).every((m) => m === 'A')).toBe(true);
    expect(r.weeks[2].post[idx('alwaysAd')]).toBeGreaterThan(0.85);
  });

  for (const id of ['alwaysSave', 'tft', 'grim', 'pavlov', 'gtft']) {
    it(`vs ${id}: Save in weeks 1–19, Ad in week 20 (endgame defection)`, () => {
      const r = vs(id);
      expect(r.aiMoves.slice(0, 19).every((m) => m === 'S')).toBe(true);
      expect(r.aiMoves[19]).toBe('A');
    });
  }

  it('vs Random, over 50 seeds: advertises in at least 16 of weeks 2–20 on average', () => {
    let total = 0;
    for (let seed = 1; seed <= 50; seed++) total += ads(vs('random', seed).aiMoves, 2, 20);
    expect(total / 50).toBeGreaterThanOrEqual(16);
  });

  it('while it always saves, the five nice types look identical (each 0.2 ± 0.01 after week 6)', () => {
    const r = vs('alwaysSave');
    for (const id of ['alwaysSave', 'tft', 'grim', 'pavlov', 'gtft']) expect(Math.abs(r.weeks[5].post[idx(id)] - 0.2)).toBeLessThan(0.01);
  });

  it('one stray Ad in week 5 and no retaliation: it concludes Always Save and starts advertising', () => {
    const script = 'SSSSASSSSSSSSSSSSSSS'.split('') as Move[];
    const r = playSeason((h) => script[h.mine.length], mulberry32(1));
    expect(r.belief.post[idx('alwaysSave')]).toBeGreaterThan(0.9);
    expect(ads(r.aiMoves, 8, 20)).toBeGreaterThanOrEqual(12);
  });

  it('one decision with the full 10-week horizon (1,024 plans) takes under 50 ms', () => {
    const b = adLearner.prior({ classMoves: [], aiMoves: [] });
    choosePlan(b, { classMoves: [], aiMoves: [] }); // warm up
    const t0 = performance.now();
    const c = choosePlan(b, { classMoves: ['S', 'S'], aiMoves: ['S', 'S'] });
    expect(performance.now() - t0).toBeLessThan(50);
    expect(c.horizon).toBe(10);
  });

  it('the belief is plain JSON, and describe has one bar per strategy', () => {
    const r = vs('tft');
    expect(JSON.parse(JSON.stringify(r.belief))).toEqual(r.belief);
    const d = adLearner.describe(r.belief, { classMoves: [], aiMoves: [] });
    expect(d.bars).toHaveLength(7);
    expect(adLearner.describe(adLearner.prior({ classMoves: [], aiMoves: [] }), { classMoves: [], aiMoves: [] }).headline).toMatch(/no idea/);
  });

  it('Learner vs the library: one row per strategy, with its first Ad week', () => {
    const rows = learnerVsLibrary();
    expect(rows).toHaveLength(7);
    expect(rows.find((r) => r.id === 'alwaysAd')!.firstAd).toBe(2);
    expect(rows.find((r) => r.id === 'grim')!.firstAd).toBe(20);
  });
});

describe('Learner-mode benchmark', () => {
  it('Always Ad against a fresh Learner earns 840 over 20 weeks (the Learner gets 790)', () => {
    expect(alwaysAdVsLearner(20)).toBe(840);
    expect(alwaysAdVsLearner(1)).toBe(80);
  });
});
