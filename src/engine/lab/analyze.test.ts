import { describe, expect, it } from 'vitest';
import { Fraction } from './fraction';
import { analyzeNormal, blankDraft, draftFromPreset, parseDraft, resizeDraft } from './analyze';
import { NORMAL_PRESETS, presetById } from './presets';
import { brDiagram, rowBestReplyLines, rowGuarantee } from './pictures';
import { makeGame, mixedNash, verifyNash } from './normalForm';
import { chickenGame } from '../chicken';
import { advertisingGame } from '../advertising';

const pts = (xs: [Fraction, Fraction][]) => xs.map(([x, y]) => `${x},${y}`);

describe('presets', () => {
  it('every preset parses, solves, and every equilibrium verifies', () => {
    for (const p of NORMAL_PRESETS) {
      const parsed = parseDraft(draftFromPreset(p));
      expect(parsed.ok, p.id).toBe(true);
      if (!parsed.ok) continue;
      const a = analyzeNormal(parsed.game);
      expect(a.mixed.result.equilibria.length, p.id).toBeGreaterThan(0);
      for (const e of a.mixed.result.equilibria) expect(verifyNash(parsed.game, e.p, e.q).ok).toBe(true);
    }
  });

  it('the arcade games are read from their engines, not retyped', () => {
    const c = presetById('chicken')!;
    expect(c.cells).toEqual(chickenGame(false).payoffs.map((row) => row.map(([x, y]) => [String(x), String(y)])));
    expect(presetById('truck')!.cells[1][1]).toEqual([String(chickenGame(true).payoffs[1][1][0]), String(chickenGame(true).payoffs[1][1][1])]);
    expect(presetById('pd')!.cells).toEqual(advertisingGame().payoffs.map((row) => row.map(([x, y]) => [String(x), String(y)])));
  });

  it('the 3 × 3 example is dominance solvable', () => {
    const parsed = parseDraft(draftFromPreset(presetById('3x3')!));
    if (!parsed.ok) throw new Error('preset did not parse');
    const a = analyzeNormal(parsed.game);
    expect(a.elim.result.solved).toBe(true);
    expect(a.elim.result.rounds.length).toBeGreaterThanOrEqual(2);
  });

  it('classic labels come out for the named presets', () => {
    const labels = (id: string) => {
      const parsed = parseDraft(draftFromPreset(presetById(id)!));
      return parsed.ok ? analyzeNormal(parsed.game).labels.result : [];
    };
    expect(labels('pd')).toEqual(['Prisoner’s Dilemma']);
    expect(labels('chicken')).toEqual(['Chicken / Hawk–Dove']);
    expect(labels('truck')).toEqual(['Chicken / Hawk–Dove']);
    expect(labels('hawkdove')).toEqual(['Chicken / Hawk–Dove']);
    expect(labels('stag')).toEqual(['Stag Hunt']);
    expect(labels('bos')).toEqual(['Battle of the Sexes']);
    expect(labels('mp')).toEqual(['Matching Pennies', 'Zero-sum']);
    expect(labels('rps')).toEqual(['Zero-sum']);
  });
});

describe('the editor draft', () => {
  it('reports empty and invalid boxes, per box and in one line', () => {
    const d = blankDraft(2, 2);
    d.cells[0][0] = ['3', 'abc'];
    d.cells[0][1] = ['1/0', '2'];
    d.cells[1][0] = ['0.5', '-1'];
    d.cells[1][1] = ['', '4'];
    const r = parseDraft(d);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.cellErrors).toEqual({ '0,0,1': 'Use 3, -1.5 or 1/4', '0,1,0': 'Use 3, -1.5 or 1/4', '1,1,0': 'Empty' });
    expect(r.message).toBe('Type a payoff in the empty box. 2 boxes are not a number: use whole numbers, decimals or fractions like 1/4.');
  });

  it('a blank game asks for every cell', () => {
    const r = parseDraft(blankDraft(3, 2));
    expect(!r.ok && r.message).toBe('Type payoffs for every cell (12 empty).');
  });

  it('blank strategy names fall back to defaults', () => {
    const d = draftFromPreset(presetById('pd')!);
    d.rows[1] = '  ';
    const r = parseDraft(d);
    expect(r.ok && r.game.rowNames).toEqual(['Save', 'R2']);
  });

  it('resizing keeps what was typed and clamps to 2…6', () => {
    const d = draftFromPreset(presetById('bos')!);
    const big = resizeDraft(d, 3, 9);
    expect(big.rows).toEqual(['Opera', 'Football', 'R3']);
    expect(big.cols).toHaveLength(6);
    expect(big.cells[1][1]).toEqual(['1', '2']);
    expect(big.cells[2][5]).toEqual(['', '']);
    const small = resizeDraft(big, 1, 2);
    expect(small.rows).toHaveLength(2);
    expect(small.cells).toEqual(d.cells);
  });
});

describe('verdicts', () => {
  const verdictOf = (id: string) => {
    const r = parseDraft(draftFromPreset(presetById(id)!));
    return r.ok ? analyzeNormal(r.game).verdict : '';
  };
  it('PD: one equilibrium, Pareto dominated', () => {
    expect(verdictOf('pd')).toBe('One equilibrium: (Ad, Ad) with payoffs (40, 40). (Ad, Ad) is Pareto dominated by (Save, Save): rational play leaves both worse off.');
  });
  it('Matching Pennies: one mixed equilibrium with fractions and decimals', () => {
    expect(verdictOf('mp')).toBe('One equilibrium: Row plays 1/2 Heads + 1/2 Tails, Column plays 1/2 Heads + 1/2 Tails; expected payoffs (0, 0).');
  });
  it('Chicken: three equilibria, a coordination problem', () => {
    expect(verdictOf('chicken')).toMatch(/^3 equilibria \(2 pure, 1 mixed\)/);
  });
});

describe('pictures', () => {
  it('Chicken best-response diagram: Row drives straight only when q < 1/10, Column only when p < 1/10', () => {
    const d = brDiagram(makeGame(['S', 'D'], ['S', 'D'], chickenGame(false).payoffs));
    // segments are [(x, y), (x, y)] with x = p, y = q
    expect(d.row.segments.map(pts)).toEqual([
      ['1,0', '1,1/10'],
      ['0,1/10', '0,1'],
      ['0,1/10', '1,1/10'],
    ]);
    expect(d.col.segments.map(pts)).toEqual([
      ['0,1', '1/10,1'],
      ['1/10,0', '1,0'],
      ['1/10,0', '1/10,1'],
    ]);
  });

  it('a strictly dominant strategy gives a single straight best reply', () => {
    // advertisingGame() lists Save first and Ad second, so Row always plays its 2nd strategy: p = 1 for every q.
    const d = brDiagram(makeGame(['Save', 'Ad'], ['Save', 'Ad'], advertisingGame().payoffs));
    expect(d.row.segments.map(pts)).toEqual([['1,0', '1,1']]);
    expect(d.col.segments.map(pts)).toEqual([['0,1', '1,1']]);
  });

  it('indifference everywhere is flagged', () => {
    const d = brDiagram(makeGame(['A', 'B'], ['X', 'Y'], [
      [[1, 0], [2, 0]],
      [[1, 5], [2, 1]],
    ]));
    expect(d.row.all).toBe(true);
    expect(d.col.all).toBe(false);
  });

  it('2 × n: the peak of the lower envelope is the value of a zero-sum game', () => {
    const g = makeGame(['Top', 'Bottom'], ['A', 'B', 'C'], [
      [[3, -3], [-1, 1], [2, -2]],
      [[-2, 2], [4, -4], [1, -1]],
    ]);
    const env = rowGuarantee(g);
    const value = mixedNash(g).result.equilibria[0].rowValue;
    expect(env.extreme[1].eq(value)).toBe(true);
    expect(env.points[0][0].toString()).toBe('0');
    expect(env.points.at(-1)![0].toString()).toBe('1');
  });

  it('m × 2: the lowest point of Row’s best-reply payoff is the value of a zero-sum game', () => {
    const g = makeGame(['A', 'B', 'C'], ['Left', 'Right'], [
      [[3, -3], [-2, 2]],
      [[-1, 1], [4, -4]],
      [[2, -2], [1, -1]],
    ]);
    const env = rowBestReplyLines(g);
    const value = mixedNash(g).result.equilibria[0].rowValue;
    expect(env.extreme[1].eq(value)).toBe(true);
  });

  it('analyzeNormal picks the right picture for the shape', () => {
    const shape = (m: number, n: number) => {
      const r = parseDraft({ ...blankDraft(m, n), cells: Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => [String(i), String(j)] as [string, string])) });
      return r.ok ? analyzeNormal(r.game).picture?.kind ?? null : 'error';
    };
    expect(shape(2, 2)).toBe('br');
    expect(shape(2, 4)).toBe('rowGuarantee');
    expect(shape(5, 2)).toBe('rowBestReply');
    expect(shape(3, 3)).toBeNull();
  });
});
