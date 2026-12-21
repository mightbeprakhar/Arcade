import { describe, expect, it } from 'vitest';
import type { Fraction } from './fraction';
import { allSpne, backwardInduction, chance, decide, edgeId, spneCells, term, toNormalForm, validate, type Tree } from './extensiveForm';
import { addChild, countNodes, findNode, parseTreeDraft, removeChild, setKind, toDraft, updateChild, updateNode } from './extDraft';
import { centipedeTree, entryTree, smallUltimatumTree, TREE_PRESETS } from './treePresets';
import { mixedNash, pureNash } from './normalForm';
import { solveTree, STARTUP } from '../startup';

const pair = (p: [Fraction, Fraction]) => p.map(String);

describe('Startup Entry (CLAUDE.md numbers)', () => {
  const bi = backwardInduction(entryTree());
  it('the incumbent accommodates in both demand states: Fight is pruned', () => {
    expect(bi.choices.high).toEqual([0]);
    expect(bi.choices.low).toEqual([0]);
    expect(bi.pruned).toEqual(expect.arrayContaining([edgeId('high', 1), edgeId('low', 1)]));
  });
  it('EU(Enter) = 0.6·6 + 0.4·1 = 4 > 0, so the startup enters', () => {
    expect(pair(bi.values.nature)).toEqual(['4', '26/5']);
    expect(bi.choices.root).toEqual([0]);
    expect(pair(bi.values.root)).toEqual(['4', '26/5']);
    expect(bi.values.nature[0].toNumber()).toBeCloseTo(solveTree({ p: STARTUP.pHigh, credible: false }).euEnter, 12);
  });
  it('the equilibrium path runs Enter → both demand branches → Accommodate', () => {
    expect(bi.path).toEqual([edgeId('root', 0), edgeId('nature', 0), edgeId('high', 0), edgeId('nature', 1), edgeId('low', 0)]);
    expect(bi.spnes).toHaveLength(1);
  });
  it('solves deepest first and writes readable steps', () => {
    expect(bi.steps.map((s) => s.nodeId)).toEqual(['high', 'low', 'nature', 'root']);
    expect(bi.steps[0].text).toBe('Incumbent (High demand): Accommodate gives 6, Fight gives 3. Choose Accommodate; cross out the rest. Value (6, 6).');
    expect(bi.steps[2].text).toBe('Nature (Demand): weight each branch by its probability. Expected payoffs 0.6 × (6, 6) + 0.4 × (1, 4) = (4, 5.2).');
  });
});

describe('Entry with a credible threat: EU(Enter) = 6p − 3(1 − p)', () => {
  it.each([
    ['0.6', '12/5', 'Enter'],
    ['1/3', '0', 'tie'],
    ['0.2', '-6/5', 'Stay Out'],
  ])('p = %s: EU(Enter) = %s → %s', (p, eu, decision) => {
    const bi = backwardInduction(entryTree(p, true));
    expect(bi.choices.low).toEqual([1]); // now the incumbent fights when demand is low
    expect(bi.values.nature[0].toString()).toBe(eu);
    if (decision === 'Enter') expect(bi.choices.root).toEqual([0]);
    if (decision === 'Stay Out') expect(bi.choices.root).toEqual([1]);
    if (decision === 'tie') {
      expect(bi.choices.root).toEqual([0, 1]); // break-even: both recorded
      expect(bi.spnes).toHaveLength(2);
    }
  });
  it('matches startup.ts at p = 0.6 and its break-even p = 1/3', () => {
    const arcade = solveTree({ p: STARTUP.pHigh, credible: true });
    expect(backwardInduction(entryTree(STARTUP.pHigh, true)).values.nature[0].toNumber()).toBeCloseTo(arcade.euEnter, 12);
    expect(arcade.breakEvenP).toBeCloseTo(1 / 3, 12);
  });
});

describe('Small Ultimatum: offers 0 / 1,000 / 2,000 of 3,000', () => {
  const bi = backwardInduction(smallUltimatumTree());
  it('the Responder accepts any positive offer and is indifferent at 0 (both recorded)', () => {
    expect(bi.choices.r0).toEqual([0, 1]);
    expect(bi.choices.r1000).toEqual([0]);
    expect(bi.choices.r2000).toEqual([0]);
    expect(bi.steps.find((s) => s.nodeId === 'r0')!.text).toMatch(/indifferent between Accept and Reject/);
  });
  it('both SPNEs are found via the tie: offer 0 accepted, or offer 1,000 when 0 would be rejected', () => {
    const outcomes = bi.spnes.map((s) => ({ offer: s.plan.root, accept0: s.plan.r0, value: pair(s.value) }));
    expect(outcomes).toEqual([
      { offer: 0, accept0: 0, value: ['3000', '0'] },
      { offer: 1, accept0: 1, value: ['2000', '1000'] },
    ]);
  });
});

describe('Centipede (4 stages)', () => {
  it('backward induction says Take at the first move', () => {
    const bi = backwardInduction(centipedeTree());
    expect(bi.choices.s1).toEqual([0]);
    expect(pair(bi.values.s1)).toEqual(['1', '0']);
    expect(bi.path).toEqual([edgeId('s1', 0)]);
    // every stage would take
    for (const s of ['s1', 's2', 's3', 's4']) expect(bi.choices[s]).toEqual([0]);
  });
});

describe('toNormalForm', () => {
  it('the entry game: plans for the incumbent at both demand nodes, chance averaged out', () => {
    const nf = toNormalForm(entryTree());
    expect(nf.game.rowNames).toEqual(['Enter', 'Stay Out']);
    expect(nf.game.colNames).toEqual(['Accommodate · Accommodate', 'Accommodate · Fight', 'Fight · Accommodate', 'Fight · Fight']);
    expect(pair(nf.game.payoffs[0][0])).toEqual(['4', '26/5']);
    expect(pair(nf.game.payoffs[0][3])).toEqual(['-12/5', '13/5']); // 0.6·(−2, 3) + 0.4·(−3, 2)
    expect(pair(nf.game.payoffs[1][2])).toEqual(['0', '10']);
    expect(nf.legend[1]).toBe("Incumbent's plans list an action for each of their nodes, in order: High demand, Low demand.");
  });

  it('has a Nash equilibrium (Stay Out, Fight) that backward induction rejects: a non-credible threat', () => {
    const nf = toNormalForm(entryTree());
    const ne = pureNash(nf.game).result.map((c) => [nf.game.rowNames[c.r], nf.game.colNames[c.c]]);
    expect(ne).toContainEqual(['Stay Out', 'Fight · Fight']);
    expect(ne).toContainEqual(['Enter', 'Accommodate · Accommodate']);
    const bi = backwardInduction(entryTree());
    expect(bi.spnes).toHaveLength(1);
    const spne = bi.spnes[0].plan;
    expect([spne.root, spne.high, spne.low]).toEqual([0, 0, 0]); // Enter; Accommodate, Accommodate
    // Every Nash equilibrium of the normal form is a real NE there, but only one is subgame perfect.
    expect(mixedNash(nf.game).result.equilibria.length).toBeGreaterThan(1);
  });

  it('spneCells marks the subgame-perfect cells: one in the entry game, two in the small Ultimatum', () => {
    const t = entryTree();
    const nf = toNormalForm(t);
    expect(spneCells(t, nf, backwardInduction(t).spnes)).toEqual([{ r: 0, c: 0 }]);
    const u = smallUltimatumTree();
    const unf = toNormalForm(u);
    const cells = spneCells(u, unf, backwardInduction(u).spnes);
    expect(cells.map((c) => [unf.game.rowNames[c.r], unf.game.colNames[c.c]])).toEqual([
      ['Offer 0', 'Accept · Accept · Accept'],
      ['Offer 1000', 'Reject · Accept · Accept'],
    ]);
    // every SPNE cell is a Nash equilibrium of the strategic form
    const ne = pureNash(unf.game).result;
    for (const c of cells) expect(ne).toContainEqual(c);
    expect(ne.length).toBeGreaterThan(cells.length); // and there are Nash equilibria that are not subgame perfect
  });

  it('refuses trees with too many plans', () => {
    // 7 binary nodes for player 2 → 128 plans
    let n: Tree['root'] = term('t', 0, 0);
    for (let i = 0; i < 7; i++) n = decide(`p${i}`, 2, '', [['L', n], ['R', term(`r${i}`, 1, 1)]]);
    expect(() => toNormalForm({ players: ['A', 'B'], root: decide('root', 1, '', [['Go', n], ['Stop', term('s', 0, 0)]]) })).toThrow(/128 plans/);
  });
});

describe('validate', () => {
  it('catches probabilities that do not add up to 1, in plain words', () => {
    const t: Tree = { players: ['A', 'B'], root: chance('c', 'Weather', [['Sun', '0.5', term('a', 1, 1)], ['Rain', '0.4', term('b', 0, 0)]]) };
    expect(validate(t).issues).toEqual([{ nodeId: 'c', message: 'Chance probabilities add up to 0.9, not 1' }]);
    expect(() => backwardInduction(t)).toThrow(/0.9, not 1/);
  });
  it('catches negative probabilities, empty nodes and duplicate action names', () => {
    const t: Tree = {
      players: ['A', 'B'],
      root: decide('root', 1, 'Start', [
        ['Go', chance('c', '', [['x', '3/2', term('a', 1, 1)], ['y', '-1/2', term('b', 0, 0)]])],
        ['Go', decide('d', 2, '', [])],
      ]),
    };
    const msgs = validate(t).issues.map((i) => i.message);
    expect(msgs).toContain('A\'s node "Start" has two actions called "Go"');
    expect(msgs).toContain('Chance node: probability -0.5 is negative');
    expect(msgs).toContain("B's node has no actions: add one, or make it a terminal");
  });
  it('accepts every preset', () => {
    for (const p of TREE_PRESETS) expect(validate(p.build()).ok, p.id).toBe(true);
  });
});

describe('allSpne', () => {
  it('a tie low in the tree changes what the player above does', () => {
    // B is indifferent at the bottom; A's best first move depends on which way B breaks the tie.
    const t: Tree = {
      players: ['A', 'B'],
      root: decide('root', 1, '', [
        ['In', decide('b', 2, '', [['l', term('l', 3, 1)], ['r', term('r', 0, 1)]])],
        ['Out', term('o', 1, 5)],
      ]),
    };
    expect(allSpne(t).map((s) => [s.plan.root, s.plan.b, pair(s.value)])).toEqual([
      [0, 0, ['3', '1']],
      [1, 1, ['1', '5']],
    ]);
  });
});

describe('tree editor draft', () => {
  it('round-trips a preset through the draft', () => {
    const d = toDraft(entryTree());
    const r = parseTreeDraft(d);
    expect(r.ok).toBe(true);
    if (r.ok) expect(backwardInduction(r.tree).values.root.map(String)).toEqual(['4', '26/5']);
    expect(countNodes(d)).toBe(9);
  });

  it('accepts decimals and fractions for probabilities and payoffs', () => {
    let d = toDraft(entryTree());
    d = updateChild(d, 'nature', 0, { prob: '2/3' });
    d = updateChild(d, 'nature', 1, { prob: '0.333' });
    const r = parseTreeDraft(d);
    expect(r.ok).toBe(false);
    // 2/3 + 0.333 has no short decimal, so the sum is shown as a fraction
    if (!r.ok) expect(r.errors.nature).toBe('Chance probabilities add up to 2999/3000, not 1');
    d = updateChild(d, 'nature', 1, { prob: '1/3' });
    expect(parseTreeDraft(d).ok).toBe(true);
  });

  it('flags empty payoffs and bad numbers on the node', () => {
    let d = toDraft(entryTree());
    d = updateNode(d, 'out', { payoffs: ['', 'ten'] });
    const r = parseTreeDraft(d);
    expect(!r.ok && r.errors.out).toBe('Type both payoffs; Both payoffs "ten" is not a number');
  });

  it('adds and deletes actions, and changes node kinds', () => {
    let d = toDraft(smallUltimatumTree());
    d = addChild(d, 'root');
    expect(findNode(d, 'root')!.children).toHaveLength(4);
    expect(parseTreeDraft(d).ok).toBe(false); // the new action ends in an empty terminal
    d = removeChild(d, 'root', 3);
    expect(parseTreeDraft(d).ok).toBe(true);
    // Turn the 2,000-offer leaf "accept" into a chance node: it gets two empty outcomes, 1/2 each.
    d = setKind(d, 'a2000', 'chance');
    const c = findNode(d, 'a2000')!;
    expect(c.kind).toBe('chance');
    expect(c.children.map((x) => x.prob)).toEqual(['1/2', '1/2']);
    d = setKind(d, 'a2000', 'terminal');
    expect(findNode(d, 'a2000')!.children).toEqual([]);
    // decision ↔ chance keeps the subtree
    d = setKind(d, 'r1000', 'chance');
    expect(findNode(d, 'r1000')!.children.map((x) => x.node.id)).toEqual(['a1000', 'x1000']);
  });
});
