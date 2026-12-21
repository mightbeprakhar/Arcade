import { describe, expect, it } from 'vitest';
import { Fraction } from './fraction';
import {
  DEGENERATE_NOTE,
  classify,
  isDegenerate,
  iesds,
  makeGame,
  mixedNash,
  nashProduct,
  paretoEfficient,
  pureNash,
  riskDominance,
  securityLevels,
  verifyNash,
  type Equilibrium,
  type Game,
} from './normalForm';
import { solveChicken, chickenGame } from '../chicken';
import * as bm from '../bimatrix';
import { mulberry32 } from '../random';

/* ---------- the games from GAME_LAB.md (and CLAUDE.md) ---------- */

const PD = makeGame(['Ad', 'Save'], ['Ad', 'Save'], [
  [[40, 40], [80, 30]],
  [[30, 80], [60, 60]],
]);
const CHICKEN = makeGame(['Swerve', 'Straight'], ['Swerve', 'Straight'], [
  [[0, 0], [-1, 1]],
  [[1, -1], [-10, -10]],
]);
const TRUCK = makeGame(['Swerve', 'Straight'], ['Swerve', 'Straight'], [
  [[0, 0], [-1, 1]],
  [[1, -1], [-4, -10]],
]);
const BOS = makeGame(['Opera', 'Football'], ['Opera', 'Football'], [
  [[2, 1], [0, 0]],
  [[0, 0], [1, 2]],
]);
const STAG = makeGame(['Stag', 'Hare'], ['Stag', 'Hare'], [
  [[4, 4], [0, 3]],
  [[3, 0], [3, 3]],
]);
const MP = makeGame(['Heads', 'Tails'], ['Heads', 'Tails'], [
  [[1, -1], [-1, 1]],
  [[-1, 1], [1, -1]],
]);
const RPS = makeGame(['Rock', 'Paper', 'Scissors'], ['Rock', 'Paper', 'Scissors'], [
  [[0, 0], [-1, 1], [1, -1]],
  [[1, -1], [0, 0], [-1, 1]],
  [[-1, 1], [1, -1], [0, 0]],
]);
// Shapley (1964): a 3 × 3 game with no pure equilibrium and a unique, fully mixed one (1/3 each, payoffs 1/3).
const SHAPLEY = makeGame(['A', 'B', 'C'], ['X', 'Y', 'Z'], [
  [[1, 0], [0, 1], [0, 0]],
  [[0, 0], [1, 0], [0, 1]],
  [[0, 1], [0, 0], [1, 0]],
]);

const strs = (xs: Fraction[]) => xs.map(String);
const mixes = (eqs: Equilibrium[]) => eqs.map((e) => [strs(e.p), strs(e.q)]);
const solve = (g: Game) => mixedNash(g).result;

/** Every returned profile passes the independent checker. */
function allVerified(g: Game, eqs: Equilibrium[]) {
  for (const e of eqs) expect(verifyNash(g, e.p, e.q).ok, `${e.p} | ${e.q}`).toBe(true);
}

describe('Prisoner’s Dilemma (Advertising payoffs)', () => {
  it('has exactly one equilibrium, (Ad, Ad), also found by IESDS', () => {
    const r = solve(PD);
    expect(mixes(r.equilibria)).toEqual([[['1', '0'], ['1', '0']]]);
    expect(r.equilibria[0].rowValue.toString()).toBe('40');
    expect(iesds(PD).result.solved).toBe(true);
    expect(r.degenerate).toBe(false);
  });
  it('is classified as a PD, and (Ad, Ad) is the only Pareto-inefficient cell', () => {
    expect(classify(PD).result).toEqual(['Prisoner’s Dilemma']);
    expect(paretoEfficient(PD).result).toEqual([
      { r: 0, c: 1 },
      { r: 1, c: 0 },
      { r: 1, c: 1 },
    ]);
  });
  it('security levels: each shop can guarantee 40 by advertising', () => {
    const s = securityLevels(PD).result;
    expect(s.row).toEqual({ strategies: [0], value: Fraction.of(40) });
    expect(s.col).toEqual({ strategies: [0], value: Fraction.of(40) });
    expect(s.zeroSum).toBeNull();
  });
});

describe('Chicken, matching the arcade engine (chicken.ts)', () => {
  it('symmetric: two pure equilibria plus the mix p(Straight) = 1/10, value −1/10, crash probability 1/100', () => {
    const r = solve(CHICKEN);
    expect(mixes(r.equilibria)).toEqual([
      [['1', '0'], ['0', '1']],
      [['0', '1'], ['1', '0']],
      [['9/10', '1/10'], ['9/10', '1/10']],
    ]);
    const mixed = r.equilibria[2];
    expect(mixed.rowValue.toString()).toBe('-1/10');
    expect(mixed.p[1].mul(mixed.q[1]).toString()).toBe('1/100');
    const arcade = solveChicken(false);
    expect(mixed.p[1].toNumber()).toBeCloseTo(arcade.mixed.rowP1, 12);
    expect(mixed.q[1].toNumber()).toBeCloseTo(arcade.mixed.colP1, 12);
    expect(mixed.rowValue.toNumber()).toBeCloseTo(arcade.mixed.rowValue, 12);
    expect(pureNash(CHICKEN).result).toEqual(arcade.pure);
  });

  it('symmetric: Nash products 9 and 9, so neither risk-dominates', () => {
    const rd = riskDominance(CHICKEN).result!;
    expect(strs(rd.products)).toEqual(['9', '9']);
    expect(rd.dominant).toBeNull();
    expect(solveChicken(false).productRowStraight).toBe(9);
  });

  it('Truck vs Car: Truck straight 1/10, Car straight 1/4, crash 1/40; products 9 and 3; Truck-straight risk dominant', () => {
    const r = solve(TRUCK);
    const mixed = r.equilibria.find((e) => !e.pure)!;
    expect(mixed.p[1].toString()).toBe('1/10');
    expect(mixed.q[1].toString()).toBe('1/4');
    expect(mixed.p[1].mul(mixed.q[1]).toString()).toBe('1/40');
    const arcade = solveChicken(true);
    expect(mixed.p[1].toNumber()).toBeCloseTo(arcade.mixed.rowP1, 12);
    expect(mixed.q[1].toNumber()).toBeCloseTo(arcade.mixed.colP1, 12);
    expect(mixed.p[1].mul(mixed.q[1]).toNumber()).toBeCloseTo(arcade.crashProb, 12);
    const rd = riskDominance(TRUCK).result!;
    expect(rd.cells).toEqual([
      { r: 0, c: 1 },
      { r: 1, c: 0 },
    ]);
    expect(strs(rd.products)).toEqual(['3', '9']);
    expect(rd.dominant).toEqual({ r: 1, c: 0 }); // Truck straight, Car swerves
  });

  it('Nash products agree with bimatrix.ts', () => {
    for (const [g, asym] of [[CHICKEN, false], [TRUCK, true]] as const)
      for (const cell of [{ r: 0, c: 1 }, { r: 1, c: 0 }] as const) expect(nashProduct(g, cell).toNumber()).toBe(bm.nashProduct(chickenGame(asym), cell as bm.Cell));
  });

  it('both versions are recognised as Chicken', () => {
    expect(classify(CHICKEN).result).toEqual(['Chicken / Hawk–Dove']);
    expect(classify(TRUCK).result).toEqual(['Chicken / Hawk–Dove']);
    const hawkDove = makeGame(['Hawk', 'Dove'], ['Hawk', 'Dove'], [
      [[-1, -1], [2, 0]],
      [[0, 2], [1, 1]],
    ]);
    expect(classify(hawkDove).result).toEqual(['Chicken / Hawk–Dove']);
  });
});

describe('Battle of the Sexes', () => {
  it('two pure equilibria plus Row (2/3, 1/3), Column (1/3, 2/3), each earning 2/3', () => {
    const r = solve(BOS);
    expect(mixes(r.equilibria)).toEqual([
      [['1', '0'], ['1', '0']],
      [['0', '1'], ['0', '1']],
      [['2/3', '1/3'], ['1/3', '2/3']],
    ]);
    expect(strs([r.equilibria[2].rowValue, r.equilibria[2].colValue])).toEqual(['2/3', '2/3']);
    expect(classify(BOS).result).toEqual(['Battle of the Sexes']);
  });
});

describe('Stag Hunt', () => {
  it('two pure equilibria plus P(Stag) = 3/4 each', () => {
    const r = solve(STAG);
    expect(mixes(r.equilibria)).toEqual([
      [['1', '0'], ['1', '0']],
      [['0', '1'], ['0', '1']],
      [['3/4', '1/4'], ['3/4', '1/4']],
    ]);
    expect(classify(STAG).result).toEqual(['Stag Hunt']);
  });
  it('Nash products 1 (Stag) and 9 (Hare): Hare is risk dominant', () => {
    const rd = riskDominance(STAG).result!;
    expect(strs(rd.products)).toEqual(['1', '9']);
    expect(rd.dominant).toEqual({ r: 1, c: 1 });
    expect(riskDominance(STAG).steps.at(-1)!.text).toBe('(Hare, Hare) is risk dominant.');
  });
});

describe('zero-sum games', () => {
  it('Matching Pennies: only (1/2, 1/2), value 0', () => {
    const r = solve(MP);
    expect(mixes(r.equilibria)).toEqual([[['1/2', '1/2'], ['1/2', '1/2']]]);
    const s = securityLevels(MP).result;
    expect(s.zeroSum!.value.toString()).toBe('0');
    expect(s.row.value.toString()).toBe('-1'); // a pure strategy only guarantees −1; mixing raises it to 0
    expect(classify(MP).result).toEqual(['Matching Pennies', 'Zero-sum']);
  });

  it('Rock–Paper–Scissors: only (1/3, 1/3, 1/3), value 0', () => {
    const r = solve(RPS);
    const third = ['1/3', '1/3', '1/3'];
    expect(mixes(r.equilibria)).toEqual([[third, third]]);
    expect(securityLevels(RPS).result.zeroSum!.value.toString()).toBe('0');
    expect(classify(RPS).result).toEqual(['Zero-sum']);
  });

  it('constant-sum games are treated like zero-sum', () => {
    const g = makeGame(['A', 'B'], ['X', 'Y'], [
      [[3, 2], [1, 4]],
      [[2, 3], [4, 1]],
    ]);
    const s = securityLevels(g).result;
    expect(s.zeroSum!.constant.toString()).toBe('5');
    expect(classify(g).result).toContain('Constant-sum');
    allVerified(g, solve(g).equilibria);
  });
});

describe('a 3 × 3 game with no pure equilibrium (Shapley)', () => {
  it('has a unique mixed equilibrium, 1/3 on everything, payoffs 1/3', () => {
    expect(pureNash(SHAPLEY).result).toEqual([]);
    const r = solve(SHAPLEY);
    const third = ['1/3', '1/3', '1/3'];
    expect(mixes(r.equilibria)).toEqual([[third, third]]);
    expect(strs([r.equilibria[0].rowValue, r.equilibria[0].colValue])).toEqual(['1/3', '1/3']);
  });

  it('the derivation lists the indifference equations in KaTeX', () => {
    const d = solve(SHAPLEY).equilibria[0].derivation;
    const latex = d.map((s) => s.latex).filter(Boolean);
    expect(latex).toContain('u_R(\\text{A}) = 1\\,q_{\\text{X}} + 0\\,q_{\\text{Y}} + 0\\,q_{\\text{Z}} = v_R');
    expect(latex).toContain('q_{\\text{X}} + q_{\\text{Y}} + q_{\\text{Z}} = 1');
    expect(latex).toContain('q_{\\text{X}} = \\tfrac{1}{3},\\quad q_{\\text{Y}} = \\tfrac{1}{3},\\quad q_{\\text{Z}} = \\tfrac{1}{3},\\quad v_R = \\tfrac{1}{3}');
  });
});

describe('equilibria with partial supports', () => {
  it('finds a 2-strategy mix inside a 3 × 3 game and checks the strategy left out', () => {
    // Row's B is never worth playing against a 50/50 column mix; the equilibrium mixes A and C only.
    const g = makeGame(['A', 'B', 'C'], ['X', 'Y', 'Z'], [
      [[3, -3], [-3, 3], [0, -5]],
      [[-1, 1], [-1, 1], [-5, 0]],
      [[-3, 3], [3, -3], [0, -5]],
    ]);
    const r = solve(g);
    allVerified(g, r.equilibria);
    const e = r.equilibria.find((x) => x.rowSupport.join() === '0,2')!;
    expect(strs(e.p)).toEqual(['1/2', '0', '1/2']);
    expect(strs(e.q)).toEqual(['1/2', '1/2', '0']);
    expect(e.derivation.some((s) => s.text === 'Check the strategies left out:')).toBe(true);
  });
});

describe('degenerate games', () => {
  // When Row plays T, Column is indifferent between L and R: a whole segment of equilibria (T, q·R) with q ≤ 1/2.
  const DEG = makeGame(['T', 'B'], ['L', 'R'], [
    [[1, 1], [1, 1]],
    [[0, 0], [2, 2]],
  ]);
  it('is detected, the solver returns without crashing, and everything it returns is a real equilibrium', () => {
    expect(isDegenerate(DEG)).toBe(true);
    const s = mixedNash(DEG);
    expect(s.result.degenerate).toBe(true);
    expect(s.result.equilibria.length).toBeGreaterThan(0);
    allVerified(DEG, s.result.equilibria);
    expect(s.steps.map((x) => x.text)).toContain(DEGENERATE_NOTE);
  });
  it('a game where every payoff is equal: every cell is an equilibrium, flagged degenerate', () => {
    const flat = makeGame(['A', 'B', 'C'], ['X', 'Y'], [
      [[0, 0], [0, 0]],
      [[0, 0], [0, 0]],
      [[0, 0], [0, 0]],
    ]);
    const r = solve(flat);
    expect(r.degenerate).toBe(true);
    expect(r.equilibria.filter((e) => e.pure)).toHaveLength(6);
    allVerified(flat, r.equilibria);
  });
  it('non-degenerate games are not flagged', () => {
    for (const g of [PD, CHICKEN, TRUCK, BOS, STAG, MP, RPS, SHAPLEY]) expect(isDegenerate(g)).toBe(false);
  });
});

describe('classification', () => {
  it('recognises a pure coordination game', () => {
    const g = makeGame(['Left', 'Right'], ['Left', 'Right'], [
      [[2, 2], [0, 0]],
      [[0, 0], [1, 1]],
    ]);
    expect(classify(g).result).toEqual(['Coordination game']);
  });
  it('recognises a PD written with the strategies in the other order', () => {
    const g = makeGame(['Defect', 'Cooperate'], ['Cooperate', 'Defect'], [
      [[5, 0], [1, 1]],
      [[3, 3], [0, 5]],
    ]);
    expect(classify(g).result).toEqual(['Prisoner’s Dilemma']);
  });
  it('says when nothing matches', () => {
    const g = makeGame(['A', 'B'], ['X', 'Y'], [
      [[1, 2], [3, 1]],
      [[0, 1], [2, 4]],
    ]);
    expect(classify(g).result).toEqual([]);
    expect(classify(g).steps[0].text).toMatch(/does not match/);
  });
});

describe('fuzz: 500 random integer games', () => {
  const rng = mulberry32(20261221);
  const int = () => Math.floor(rng() * 11) - 5; // −5 … 5: plenty of ties, so degenerate games show up too
  const randomGame = (m: number, n: number) =>
    makeGame(
      Array.from({ length: m }, (_, i) => `R${i}`),
      Array.from({ length: n }, (_, j) => `C${j}`),
      Array.from({ length: m }, () => Array.from({ length: n }, () => [int(), int()] as [number, number])),
    );

  it('every returned profile passes verifyNash, and 2 × 2 results match bimatrix.ts', () => {
    let compared = 0;
    for (let t = 0; t < 500; t++) {
      const size = t % 2 === 0 ? 2 : 3;
      const g = randomGame(size, size);
      const r = solve(g);
      allVerified(g, r.equilibria);
      if (!r.degenerate) expect(r.equilibria.length % 2, 'a non-degenerate game has an odd number of equilibria').toBe(1);
      if (size !== 2) continue;

      const b: bm.Bimatrix = {
        rowLabels: ['R0', 'R1'],
        colLabels: ['C0', 'C1'],
        rowPlayer: 'Row',
        colPlayer: 'Col',
        payoffs: g.payoffs.map((row) => row.map(([x, y]) => [x.toNumber(), y.toNumber()])) as bm.Bimatrix['payoffs'],
      };
      // Pure equilibria: identical sets.
      const ours = r.equilibria.filter((e) => e.pure).map((e) => ({ r: e.rowSupport[0], c: e.colSupport[0] }));
      expect(ours).toEqual(expect.arrayContaining(bm.pureNash(b)));
      expect(bm.pureNash(b)).toHaveLength(ours.length);
      // Fully mixed equilibrium: found by both or by neither, with the same numbers.
      const interior = r.equilibria.filter((e) => [...e.p, ...e.q].every((x) => x.gt(0)));
      const theirs = bm.mixedNash(b);
      expect(interior.length).toBe(theirs ? 1 : 0);
      if (theirs) {
        expect(interior[0].p[1].toNumber()).toBeCloseTo(theirs.rowP1, 12);
        expect(interior[0].q[1].toNumber()).toBeCloseTo(theirs.colP1, 12);
        expect(interior[0].rowValue.toNumber()).toBeCloseTo(theirs.rowValue, 12);
        expect(interior[0].colValue.toNumber()).toBeCloseTo(theirs.colValue, 12);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(10); // the comparison was actually exercised
  });
});

describe('performance', () => {
  it('solves a 6 × 6 game in under a second', () => {
    const rng = mulberry32(6);
    const g = makeGame(
      Array.from({ length: 6 }, (_, i) => `R${i}`),
      Array.from({ length: 6 }, (_, j) => `C${j}`),
      Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => [Math.floor(rng() * 201) - 100, Math.floor(rng() * 201) - 100] as [number, number])),
    );
    const t0 = performance.now();
    const r = solve(g);
    const ms = performance.now() - t0;
    expect(r.supportPairsChecked).toBe(923);
    allVerified(g, r.equilibria);
    expect(ms).toBeLessThan(1000);
  });
});
