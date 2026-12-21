import { describe, expect, it } from 'vitest';
import { analyzeNormal, draftFromPreset, parseDraft } from './analyze';
import { countNodes, parseTreeDraft, toDraft } from './extDraft';
import { backwardInduction, toNormalForm } from './extensiveForm';
import { Fraction } from './fraction';
import { attritionDraft, labLinks, ultimatumTree } from './fromArcade';
import { escapeText, latexMatrix, latexReport, latexTreeReport } from './latex';
import { presetById } from './presets';
import { decodeShare, encodeShare, shareHref } from './share';
import { entryTree } from './treePresets';

const strip = (n: any): any => ({ ...n, id: undefined, children: n.children.map((c: any) => ({ ...c, node: strip(c.node) })) });

describe('share links', () => {
  it('round-trips a normal-form game, names with unicode and symbols included', () => {
    const draft = draftFromPreset(presetById('rps')!);
    draft.rows[0] = 'Rock ₹ & “quotes”';
    const back = decodeShare(encodeShare({ kind: 'normal', draft }));
    expect(back).toEqual({ kind: 'normal', draft });
  });

  it('uses only URL-safe characters', () => {
    const code = encodeShare({ kind: 'tree', draft: toDraft(entryTree()) });
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(shareHref({ kind: 'tree', draft: toDraft(entryTree()) })).toBe(`/lab?g=${code}`);
  });

  it('round-trips a tree (fresh node ids, same structure and text)', () => {
    const draft = toDraft(entryTree(0.6, true));
    const back = decodeShare(encodeShare({ kind: 'tree', draft }));
    expect(back?.kind).toBe('tree');
    if (back?.kind !== 'tree') return;
    expect(back.draft.players).toEqual(draft.players);
    expect(strip(back.draft.root)).toEqual(strip(draft.root));
    const parsed = parseTreeDraft(back.draft);
    expect(parsed.ok && backwardInduction(parsed.tree).values[parsed.tree.root.id][0].toString()).toBe('12/5');
  });

  it('rejects anything malformed without throwing', () => {
    for (const bad of [null, '', '!!!', 'e30', encodeShare({ kind: 'normal', draft: { ...draftFromPreset(presetById('pd')!), rows: ['only one'] } })]) {
      expect(decodeShare(bad)).toBeNull();
    }
    const json = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
    expect(decodeShare(json({ k: 'n', p: ['a', 'b'], r: ['x', 'y'], c: ['u', 'v'], x: [[['1', '2'], ['1', '2']]] }))).toBeNull(); // missing a row
    expect(decodeShare(json({ k: 't', p: ['a', 'b'], t: { p: 3, l: '', a: [['x', ['1', '2']]] } }))).toBeNull(); // player 3
    expect(decodeShare(json({ k: 't', p: ['a', 'b'], t: { p: 1, l: '', a: [] } }))).toBeNull(); // no actions
    expect(decodeShare(json({ k: 'z' }))).toBeNull();
  });
});

describe('Copy as LaTeX', () => {
  it('escapes text-mode specials', () => {
    expect(escapeText('R&D 50% #1 a_b {x} $')).toBe('R\\&D 50\\% \\#1 a\\_b \\{x\\} \\$');
  });

  it('writes the matrix as a tabular with exact fractions and starred equilibria', () => {
    const p = parseDraft(draftFromPreset(presetById('pd')!));
    if (!p.ok) throw new Error('pd');
    const tex = latexMatrix(p.game, ['Shop A', 'Shop B'], [{ r: 1, c: 1 }]);
    expect(tex).toContain('\\begin{tabular}{r|cc}');
    expect(tex).toContain('Ad & $(80,\\ 30)$ & $(40,\\ 40)$$^{*}$ \\\\');
    expect(tex.trim().endsWith('\\end{tabular}')).toBe(true);
  });

  it('lists mixed equilibria with \\tfrac weights', () => {
    const p = parseDraft(draftFromPreset(presetById('chicken')!));
    if (!p.ok) throw new Error('chicken');
    const a = analyzeNormal(p.game);
    const tex = latexReport(p.game, ['Row', 'Col'], a.mixed.result.equilibria);
    expect(tex.match(/\\item/g)).toHaveLength(3);
    expect(tex).toContain('\\tfrac{9}{10}');
    expect(tex).toContain('\\tfrac{1}{10}');
    expect(tex).toContain('-\\tfrac{1}{10}');
  });

  it('exports a tree as its strategic form with the SPNE starred', () => {
    const nf = toNormalForm(entryTree());
    const tex = latexTreeReport(nf.game, ['Startup', 'Incumbent'], [{ r: 0, c: 0 }]);
    expect(tex).toContain('$(4,\\ \\tfrac{26}{5})$$^{*}$');
    expect(tex.match(/\\item/g)).toHaveLength(1);
  });
});

describe('Open in Game Lab (from the arcade games)', () => {
  it('Chicken and Advertising links open those exact matrices', () => {
    const d = decodeShare(new URLSearchParams(labLinks.chicken(true).split('?')[1]).get('g'));
    expect(d?.kind === 'normal' && d.draft.cells[1][1]).toEqual(['-4', '-10']);
    const pd = decodeShare(new URLSearchParams(labLinks.advertising().split('?')[1]).get('g'));
    expect(pd?.kind === 'normal' && pd.draft.cells[1][0]).toEqual(['80', '30']);
  });

  it('the full Ultimatum tree has both SPNEs (offer 0 and offer 1,000)', () => {
    const t = ultimatumTree();
    expect(countNodes(toDraft(t))).toBe(34);
    const bi = backwardInduction(t);
    expect(bi.spnes.map((s) => s.value.map(String))).toEqual(expect.arrayContaining([['10000', '0'], ['9000', '1000']]));
    expect(bi.spnes).toHaveLength(2);
  });

  it('the Startup link carries the slider p and the credible-threat toggle', () => {
    const d = decodeShare(new URLSearchParams(labLinks.startup(0.2, true).split('?')[1]).get('g'));
    if (d?.kind !== 'tree') throw new Error('tree');
    const parsed = parseTreeDraft(d.draft);
    if (!parsed.ok) throw new Error(parsed.message);
    const bi = backwardInduction(parsed.tree);
    expect(bi.values[parsed.tree.root.id][0].eq(Fraction.ZERO)).toBe(true); // Stay Out
  });

  it('one minute of the attrition standoff: concede with probability c/(V + c) = 1/11, payoff 0 (rent dissipated)', () => {
    const p = parseDraft(attritionDraft());
    if (!p.ok) throw new Error('attrition');
    const mixed = analyzeNormal(p.game).mixed.result.equilibria.filter((e) => !e.pure);
    expect(mixed).toHaveLength(1);
    expect(mixed[0].p[0].toString()).toBe('1/11');
    expect(mixed[0].q[0].toString()).toBe('1/11');
    expect(mixed[0].rowValue.isZero() && mixed[0].colValue.isZero()).toBe(true);
  });
});
