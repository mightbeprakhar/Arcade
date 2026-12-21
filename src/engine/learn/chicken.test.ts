import { describe, expect, it } from 'vitest';
import { solveChicken, STRAIGHT, SWERVE, type Move } from '../chicken';
import { mulberry32 } from '../random';
import { beliefStraight, chickenLearner as L, pAiStraight, twoLearners, type ChickenBelief } from './chicken';

const sym = { asymmetric: false };
const after = (moves: Move[], ctx = sym): ChickenBelief => moves.reduce((b, m) => L.update(b, m, ctx), L.prior(ctx));
const check = (moves: Move[], b: number, p: number) => {
  const bel = after(moves);
  expect(beliefStraight(bel, sym)).toBeCloseTo(b, 4);
  expect(pAiStraight(bel, sym)).toBeCloseTo(p, 4);
};

describe('Chicken learner (weighted fictitious play, logit choice)', () => {
  it('prior: b = 0.1 and it is exactly indifferent, P(AI straight) = 0.5', () => check([], 0.1, 0.5));

  it('after the class goes straight 1, 2, 3 times', () => {
    check([STRAIGHT], 0.1818, 0.0791);
    check([STRAIGHT, STRAIGHT], 0.2405, 0.0146);
    check([STRAIGHT, STRAIGHT, STRAIGHT], 0.2842, 0.004);
  });

  it('after the class swerves 3 and 5 times', () => {
    check([SWERVE, SWERVE, SWERVE], 0.0795, 0.6488);
    check([SWERVE, SWERVE, SWERVE, SWERVE, SWERVE], 0.0729, 0.6924);
  });

  it('Truck mode starts from that game’s row MSNE and reads the asymmetric matrix', () => {
    const truck = { asymmetric: true };
    expect(beliefStraight(L.prior(truck), truck)).toBeCloseTo(solveChicken(true).mixed.rowP1, 12);
    expect(pAiStraight(L.prior(truck), truck)).toBeCloseTo(0.5, 12);
  });

  it('acting draws from the mind stream with the logit probability', () => {
    const b = after([SWERVE, SWERVE, SWERVE]);
    const rng = mulberry32(3);
    let straight = 0;
    for (let i = 0; i < 20000; i++) if (L.act(b, sym, rng).action === STRAIGHT) straight++;
    expect(straight / 20000).toBeCloseTo(0.6488, 2);
    expect(L.act(b, sym, () => 0.99).why).toMatch(/expected you to go straight 8%.*swerved\./);
  });

  it('the belief is plain JSON', () => {
    const b = after([STRAIGHT, SWERVE, STRAIGHT]);
    expect(JSON.parse(JSON.stringify(b))).toEqual(b);
  });

  it('describe gives a headline and two bars', () => {
    const d = L.describe(after([STRAIGHT, STRAIGHT]), sym);
    expect(d.headline).toMatch(/24%.*mostly swerves/);
    expect(d.bars.map((x) => x.label)).toEqual(['You go straight', 'It goes straight next']);
  });
});

describe('Two learners (plain fictitious play against each other)', () => {
  it('identical priors: frequencies converge to the MSNE 1/10, but in lockstep (10% crashes, 90% both swerve)', () => {
    const r = twoLearners(500, { straight: 1, swerve: 9 }, { straight: 1, swerve: 9 });
    expect(Math.abs(r.freqA - 0.1)).toBeLessThan(0.005);
    expect(Math.abs(r.freqB - 0.1)).toBeLessThan(0.005);
    expect(Math.abs(r.crashRate - 0.1)).toBeLessThan(0.01);
    expect(Math.abs(r.bothSwerveRate - 0.9)).toBeLessThan(0.01);
    expect(r.msneCrash).toBeCloseTo(0.01, 12);
  });

  it('different priors (Driver B starts at 2 in 11): play locks into a pure equilibrium', () => {
    const r = twoLearners(500, { straight: 1, swerve: 9 }, { straight: 2, swerve: 9 });
    const [hi, lo] = r.freqA > r.freqB ? [r.freqA, r.freqB] : [r.freqB, r.freqA];
    expect(hi).toBeGreaterThan(0.95);
    expect(lo).toBeLessThan(0.05);
  });
});
