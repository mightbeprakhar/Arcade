import { describe, expect, it } from 'vitest';
import { Fraction, frac } from './fraction';
import { bestResponses, dominance, iesds, makeGame, pureMix, pureNash, verifyNash } from './normalForm';

// CLAUDE.md Advertising game (₹k): (S,S)=(60,60), (A,S)=(80,30), (S,A)=(30,80), (A,A)=(40,40)
const PD = makeGame(['Ad', 'Save'], ['Ad', 'Save'], [
  [[40, 40], [80, 30]],
  [[30, 80], [60, 60]],
]);

// CLAUDE.md Chicken: (S,S)=(0,0), (S,D)=(−1,1), (D,S)=(1,−1), (D,D)=(−10,−10)
const CHICKEN = makeGame(['Swerve', 'Straight'], ['Swerve', 'Straight'], [
  [[0, 0], [-1, 1]],
  [[1, -1], [-10, -10]],
]);

// Gibbons (1992), figure 1.1.1: needs three rounds of IESDS.
const GIBBONS = makeGame(['Up', 'Down'], ['Left', 'Middle', 'Right'], [
  [[1, 0], [1, 2], [0, 1]],
  [[0, 3], [0, 1], [2, 0]],
]);

const P = (...xs: (number | string)[]) => xs.map((x) => Fraction.from(x));

describe('best responses and pure Nash', () => {
  it('Prisoner’s Dilemma: Ad is the best response to everything; (Ad, Ad) is the only pure NE', () => {
    const br = bestResponses(PD).result;
    expect(br.row).toEqual([[0], [0]]);
    expect(br.col).toEqual([[0], [0]]);
    expect(pureNash(PD).result).toEqual([{ r: 0, c: 0 }]);
  });

  it('Chicken: best responses are opposite moves; two pure NE', () => {
    const br = bestResponses(CHICKEN).result;
    expect(br.row).toEqual([[1], [0]]);
    expect(br.col).toEqual([[1], [0]]);
    expect(pureNash(CHICKEN).result).toEqual([
      { r: 0, c: 1 },
      { r: 1, c: 0 },
    ]);
  });

  it('records every tied best response', () => {
    const g = makeGame(['A', 'B'], ['X', 'Y'], [
      [[1, 0], [0, 0]],
      [[1, 0], [2, 0]],
    ]);
    const br = bestResponses(g).result;
    expect(br.row[0]).toEqual([0, 1]);
    expect(br.col[0]).toEqual([0, 1]);
    expect(pureNash(g).result).toEqual([
      { r: 0, c: 0 },
      { r: 1, c: 0 },
      { r: 1, c: 1 },
    ]);
  });

  it('Matching Pennies has no pure NE and says so', () => {
    const mp = makeGame(['H', 'T'], ['H', 'T'], [
      [[1, -1], [-1, 1]],
      [[-1, 1], [1, -1]],
    ]);
    const s = pureNash(mp);
    expect(s.result).toEqual([]);
    expect(s.steps[0].text).toMatch(/no pure-strategy Nash equilibrium/);
  });

  it('writes readable steps with strategy names and payoffs', () => {
    const s = bestResponses(PD).steps.map((x) => x.text);
    expect(s).toContain("If Column plays Save, Row's best response is Ad (payoff 80).");
    expect(pureNash(PD).steps[1].text).toBe('(Ad, Ad) is a pure Nash equilibrium with payoffs (40, 40).');
  });
});

describe('dominance', () => {
  it('PD: Save is strictly dominated by Ad for both shops', () => {
    const d = dominance(PD).result;
    expect(d).toEqual([
      { player: 'row', dominated: 1, strict: true, kind: 'pure', by: 0 },
      { player: 'col', dominated: 1, strict: true, kind: 'pure', by: 0 },
    ]);
    expect(dominance(PD).steps[0].text).toBe('Row: Save is strictly dominated by Ad (40 > 30 against Ad; 80 > 60 against Save).');
  });

  it('Chicken: nothing is dominated', () => {
    expect(dominance(CHICKEN).result).toEqual([]);
  });

  it('finds weak dominance and labels it weak', () => {
    const g = makeGame(['A', 'B'], ['X', 'Y'], [
      [[1, 1], [2, 0]],
      [[1, 0], [1, 0]],
    ]);
    const d = dominance(g).result;
    expect(d).toContainEqual({ player: 'row', dominated: 1, strict: false, kind: 'pure', by: 0 });
    expect(d).toContainEqual({ player: 'col', dominated: 1, strict: false, kind: 'pure', by: 0 });
  });

  it('finds a strategy dominated only by a mix of two others (m × 2 game)', () => {
    // B = (1, 1) is beaten by ½·T + ½·M = (3/2, 3/2), but by neither T nor M alone.
    const g = makeGame(['T', 'M', 'B'], ['L', 'R'], [
      [[3, 0], [0, 0]],
      [[0, 0], [3, 0]],
      [[1, 0], [1, 0]],
    ]);
    const d = dominance(g).result.filter((x) => x.player === 'row');
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ player: 'row', dominated: 2, strict: true, kind: 'mix', a: 0, b: 1 });
    if (d[0].kind === 'mix') expect(d[0].weight.toString()).toBe('1/2');
    expect(dominance(g).steps.find((s) => s.text.startsWith('Row'))!.text).toBe(
      'Row: B is strictly dominated by the mix 1/2·T + 1/2·M (3/2 > 1 against L; 3/2 > 1 against R).',
    );
  });

  it('finds a column dominated by a mix in a 2 × n game, with an unequal weight', () => {
    // Column payoffs: X = (4, 0), Y = (0, 4), Z = (2, 1). λ·X + (1−λ)·Y beats Z iff 4λ > 2 and 4(1−λ) > 1,
    // so λ must lie in (1/2, 3/4); the simplest such weight is 2/3.
    const g = makeGame(['U', 'D'], ['X', 'Y', 'Z'], [
      [[0, 4], [0, 0], [0, 2]],
      [[0, 0], [0, 4], [0, 1]],
    ]);
    const d = dominance(g).result.find((x) => x.player === 'col')!;
    expect(d).toMatchObject({ dominated: 2, kind: 'mix', a: 0, b: 1 });
    if (d.kind === 'mix') {
      expect(d.weight.gt(frac(1, 2)) && d.weight.lt(frac(3, 4))).toBe(true);
      expect(d.weight.toString()).toBe('2/3');
    }
  });
});

describe('IESDS', () => {
  it('PD is solved in one round, leaving (Ad, Ad)', () => {
    const r = iesds(PD).result;
    expect(r.rounds).toHaveLength(1);
    expect(r.rows).toEqual([0]);
    expect(r.cols).toEqual([0]);
    expect(r.solved).toBe(true);
  });

  it('Gibbons’ game needs three rounds: Right, then Down, then Left', () => {
    const s = iesds(GIBBONS);
    const r = s.result;
    expect(r.rounds.map((x) => x.removed.map((d) => `${d.player}:${d.dominated}`))).toEqual([['col:2'], ['row:1'], ['col:0']]);
    expect(r.rounds.map((x) => [x.rowsLeft, x.colsLeft])).toEqual([
      [[0, 1], [0, 1]],
      [[0], [0, 1]],
      [[0], [1]],
    ]);
    expect(r.solved).toBe(true);
    expect(s.steps.at(-1)!.text).toMatch(/Only \(Up, Middle\) survives/);
    expect(s.steps[0].text).toBe('Round 1. Column: Right is strictly dominated by Middle (2 > 1 against Up; 1 > 0 against Down). Remove it.');
  });

  it('never removes weakly dominated strategies', () => {
    const g = makeGame(['A', 'B'], ['X', 'Y'], [
      [[1, 1], [0, 0]],
      [[1, 0], [0, 0]],
    ]);
    expect(iesds(g).result.rounds).toEqual([]);
  });

  it('uses mixed dominance during elimination', () => {
    const g = makeGame(['T', 'M', 'B'], ['L', 'R'], [
      [[3, 1], [0, 0]],
      [[0, 0], [3, 1]],
      [[1, 0], [1, 2]],
    ]);
    // B goes (beaten by ½T + ½M). Then Column's L = (1, 0) and R = (0, 1) against T, M: neither dominates, so 2 × 2 is left.
    const r = iesds(g).result;
    expect(r.rounds[0].removed).toEqual([expect.objectContaining({ player: 'row', dominated: 2, kind: 'mix' })]);
    expect(r.rows).toEqual([0, 1]);
    expect(r.cols).toEqual([0, 1]);
    expect(r.solved).toBe(false);
  });

  it('Chicken: nothing to remove', () => {
    const s = iesds(CHICKEN);
    expect(s.result.rounds).toEqual([]);
    expect(s.steps[0].text).toMatch(/removes nothing/);
  });
});

describe('verifyNash', () => {
  it('accepts the Chicken equilibria, pure and mixed (p(Straight) = 1/10), with value −1/10', () => {
    expect(verifyNash(CHICKEN, pureMix(2, 0), pureMix(2, 1)).ok).toBe(true);
    const v = verifyNash(CHICKEN, P('9/10', '1/10'), P('9/10', '1/10'));
    expect(v.ok).toBe(true);
    expect(v.rowValue.toString()).toBe('-1/10');
    expect(v.colValue.toString()).toBe('-1/10');
  });

  it('rejects a profile where someone can gain, and says who and how', () => {
    const v = verifyNash(PD, pureMix(2, 1), pureMix(2, 1)); // (Save, Save)
    expect(v.ok).toBe(false);
    expect(v.reason).toBe('Row gains by switching to Ad (80 > 60)');
    const w = verifyNash(CHICKEN, P('1/2', '1/2'), P('9/10', '1/10'));
    expect(w.ok).toBe(false);
    expect(w.reason).toBe("Column gains by switching to Swerve (-1/2 > -9/10)");
  });

  it('rejects invalid mixes', () => {
    expect(verifyNash(PD, P('1/2', '1/3'), pureMix(2, 0)).reason).toMatch(/Row's probabilities/);
    expect(verifyNash(PD, pureMix(2, 0), P('3/2', '-1/2')).reason).toMatch(/Column's probabilities/);
    expect(verifyNash(PD, pureMix(2, 0), P(1, 0, 0)).ok).toBe(false);
  });
});

describe('makeGame', () => {
  it('takes numbers, decimals and fraction strings', () => {
    const g = makeGame(['A'], ['X', 'Y'], [[[0.5, '1/3'], ['-2', 1e2]]]);
    expect(g.payoffs[0].map((p) => p.map(String))).toEqual([['1/2', '1/3'], ['-2', '100']]);
  });

  it('rejects a grid of the wrong shape', () => {
    expect(() => makeGame(['A', 'B'], ['X'], [[[1, 1]]])).toThrow(RangeError);
  });
});
