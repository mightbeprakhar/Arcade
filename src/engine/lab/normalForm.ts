import { Fraction, type FractionLike } from './fraction';
import { solve as solveSquare } from './linalg';

/*
 * Two-player normal-form games of any size (the Lab allows 2–6 strategies each), solved exactly.
 * Every solver returns its result together with human-readable steps, so the page can show the working.
 */

/** [row player's payoff, column player's payoff] */
export type Payoff = [Fraction, Fraction];
export type Game = { rowNames: string[]; colNames: string[]; payoffs: Payoff[][] };
export type Player = 'row' | 'col';
/** One line of working. `latex` (KaTeX) is optional extra detail for the same line. */
export type Step = { text: string; latex?: string };
export type Solved<T> = { result: T; steps: Step[] };
export type Cell = { r: number; c: number };

/** Builds a Game from plain numbers / strings: payoffs[i][j] = [row, col]. */
export function makeGame(rowNames: string[], colNames: string[], payoffs: [FractionLike, FractionLike][][]): Game {
  const g: Game = {
    rowNames: [...rowNames],
    colNames: [...colNames],
    payoffs: payoffs.map((row) => row.map(([a, b]) => [Fraction.from(a), Fraction.from(b)] as Payoff)),
  };
  checkShape(g);
  return g;
}

export function checkShape(g: Game) {
  const m = g.rowNames.length;
  const n = g.colNames.length;
  if (m < 1 || n < 1) throw new RangeError('A game needs at least one strategy per player');
  if (g.payoffs.length !== m || g.payoffs.some((row) => row.length !== n)) throw new RangeError(`Payoff grid must be ${m} × ${n}`);
}

export const rowPay = (g: Game, r: number, c: number) => g.payoffs[r][c][0];
export const colPay = (g: Game, r: number, c: number) => g.payoffs[r][c][1];
const range = (k: number) => Array.from({ length: k }, (_, i) => i);
const names = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The player's own payoff when they play `own` and the opponent plays `opp`. */
function pay(g: Game, who: Player, own: number, opp: number): Fraction {
  return who === 'row' ? rowPay(g, own, opp) : colPay(g, opp, own);
}
function stratNames(g: Game, who: Player) {
  return who === 'row' ? g.rowNames : g.colNames;
}
export const playerName = (who: Player) => (who === 'row' ? 'Row' : 'Column');

/* ---------------- best responses and pure Nash equilibria ---------------- */

export type BestResponses = {
  /** row[c] = Row's best responses (row indices) when Column plays c */
  row: number[][];
  /** col[r] = Column's best responses (column indices) when Row plays r */
  col: number[][];
};

/** Best responses among `own` strategies to opponent strategy `opp`. */
function argmax(g: Game, who: Player, opp: number, own: number[]): number[] {
  let best = pay(g, who, own[0], opp);
  for (const s of own) if (pay(g, who, s, opp).gt(best)) best = pay(g, who, s, opp);
  return own.filter((s) => pay(g, who, s, opp).eq(best));
}

export function bestResponses(g: Game): Solved<BestResponses> {
  checkShape(g);
  const rows = range(g.rowNames.length);
  const cols = range(g.colNames.length);
  const row = cols.map((c) => argmax(g, 'row', c, rows));
  const col = rows.map((r) => argmax(g, 'col', r, cols));
  const steps: Step[] = [
    ...cols.map((c) => ({
      text: `If Column plays ${g.colNames[c]}, Row's best ${row[c].length > 1 ? 'responses are' : 'response is'} ${names(row[c].map((r) => g.rowNames[r]))} (payoff ${rowPay(g, row[c][0], c)}).`,
    })),
    ...rows.map((r) => ({
      text: `If Row plays ${g.rowNames[r]}, Column's best ${col[r].length > 1 ? 'responses are' : 'response is'} ${names(col[r].map((c) => g.colNames[c]))} (payoff ${colPay(g, r, col[r][0])}).`,
    })),
  ];
  return { result: { row, col }, steps };
}

export function pureNash(g: Game): Solved<Cell[]> {
  const br = bestResponses(g).result;
  const cells: Cell[] = [];
  g.rowNames.forEach((_, r) => g.colNames.forEach((_, c) => br.row[c].includes(r) && br.col[r].includes(c) && cells.push({ r, c })));
  const label = (x: Cell) => `(${g.rowNames[x.r]}, ${g.colNames[x.c]})`;
  const steps: Step[] = cells.length
    ? [
        { text: 'A cell is a pure Nash equilibrium when both payoffs in it are best responses: neither player gains by switching alone.' },
        ...cells.map((x) => ({ text: `${label(x)} is a pure Nash equilibrium with payoffs (${rowPay(g, x.r, x.c)}, ${colPay(g, x.r, x.c)}).` })),
      ]
    : [{ text: 'No cell is a mutual best response, so there is no pure-strategy Nash equilibrium. Look for a mixed one.' }];
  return { result: cells, steps };
}

/* ---------------- dominance ---------------- */

export type Dominator = { kind: 'pure'; by: number } | { kind: 'mix'; a: number; b: number; /** probability on `a` (the rest on `b`) */ weight: Fraction };
export type Domination = { player: Player; dominated: number; strict: boolean } & Dominator;

/**
 * Compares strategy `s` with `t` for `who`, against the opponent strategies `opps`.
 * Returns 'strict' if t beats s everywhere, 'weak' if t ≥ s everywhere and > somewhere, else null.
 */
function compare(g: Game, who: Player, s: number, t: number, opps: number[]): 'strict' | 'weak' | null {
  let strict = true;
  let some = false;
  for (const o of opps) {
    const d = pay(g, who, t, o).cmp(pay(g, who, s, o));
    if (d < 0) return null;
    if (d === 0) strict = false;
    else some = true;
  }
  return strict ? 'strict' : some ? 'weak' : null;
}

/**
 * When the opponent has exactly two strategies left, each of `who`'s strategies is a point in the plane,
 * and `s` can be strictly beaten by a mix λ·a + (1−λ)·b of two others even when no single strategy beats it.
 * Finds such a mix (λ strictly inside (0, 1)), choosing the simplest λ in the feasible interval.
 */
function mixDominator(g: Game, who: Player, s: number, own: number[], opps: number[]): { a: number; b: number; weight: Fraction } | null {
  if (opps.length !== 2) return null;
  for (const a of own)
    for (const b of own) {
      if (a >= b || a === s || b === s) continue;
      // need λ·(a_k − b_k) > s_k − b_k for both opponent strategies k, with 0 < λ < 1
      let lo = Fraction.ZERO;
      let hi = Fraction.ONE;
      let ok = true;
      for (const o of opps) {
        const coef = pay(g, who, a, o).sub(pay(g, who, b, o));
        const rhs = pay(g, who, s, o).sub(pay(g, who, b, o));
        if (coef.isZero()) {
          if (!rhs.lt(0)) ok = false;
        } else if (coef.gt(0)) {
          const x = rhs.div(coef); // λ > x
          if (x.gt(lo)) lo = x;
        } else {
          const x = rhs.div(coef); // λ < x
          if (x.lt(hi)) hi = x;
        }
      }
      if (!ok || !lo.lt(hi)) continue;
      return { a, b, weight: simplestBetween(lo, hi) };
    }
  return null;
}

/** A short fraction strictly between lo and hi (lo < hi): tries halves, thirds, quarters, … before the midpoint. */
function simplestBetween(lo: Fraction, hi: Fraction): Fraction {
  for (let d = 2; d <= 12; d++)
    for (let n = 1; n < d; n++) {
      const x = Fraction.of(n, d);
      if (x.gt(lo) && x.lt(hi)) return x;
    }
  return lo.add(hi).div(2);
}

function describeDominator(g: Game, who: Player, d: Dominator): string {
  const ns = stratNames(g, who);
  if (d.kind === 'pure') return ns[d.by];
  return `the mix ${d.weight}·${ns[d.a]} + ${Fraction.ONE.sub(d.weight)}·${ns[d.b]}`;
}

/** Dominance within a sub-game (the strategies still in play). Pure dominators first; mixes only when no pure one works. */
function findDominated(g: Game, who: Player, own: number[], opps: number[], strictOnly: boolean): Domination[] {
  const out: Domination[] = [];
  for (const s of own) {
    let found: Domination | null = null;
    let weakFound: Domination | null = null;
    for (const t of own) {
      if (t === s) continue;
      const k = compare(g, who, s, t, opps);
      if (k === 'strict') {
        found = { player: who, dominated: s, strict: true, kind: 'pure', by: t };
        break;
      }
      if (k === 'weak' && !weakFound) weakFound = { player: who, dominated: s, strict: false, kind: 'pure', by: t };
    }
    if (!found) {
      const m = mixDominator(g, who, s, own, opps);
      if (m) found = { player: who, dominated: s, strict: true, kind: 'mix', ...m };
    }
    if (found) out.push(found);
    else if (weakFound && !strictOnly) out.push(weakFound);
  }
  return out;
}

export function dominance(g: Game): Solved<Domination[]> {
  checkShape(g);
  const rows = range(g.rowNames.length);
  const cols = range(g.colNames.length);
  const found = [...findDominated(g, 'row', rows, cols, false), ...findDominated(g, 'col', cols, rows, false)];
  const steps: Step[] = found.length
    ? found.map((d) => ({ text: dominationText(g, d, d.player === 'row' ? cols : rows) }))
    : [{ text: 'No strategy is dominated: every strategy is a best response to something.' }];
  return { result: found, steps };
}

function dominationText(g: Game, d: Domination, opps: number[]): string {
  const who = d.player;
  const ns = stratNames(g, who);
  const oppNames = stratNames(g, who === 'row' ? 'col' : 'row');
  const val = (s: number, o: number) => pay(g, who, s, o);
  const vs = (o: number) =>
    d.kind === 'pure'
      ? `${val(d.by, o)} ${val(d.by, o).gt(val(d.dominated, o)) ? '>' : '='} ${val(d.dominated, o)} against ${oppNames[o]}`
      : `${d.weight.mul(val(d.a, o)).add(Fraction.ONE.sub(d.weight).mul(val(d.b, o)))} > ${val(d.dominated, o)} against ${oppNames[o]}`;
  return `${playerName(who)}: ${ns[d.dominated]} is ${d.strict ? 'strictly' : 'weakly'} dominated by ${describeDominator(g, who, d)} (${opps.map(vs).join('; ')}).`;
}

/* ---------------- iterated elimination of strictly dominated strategies ---------------- */

export type IesdsRound = { round: number; removed: Domination[]; rowsLeft: number[]; colsLeft: number[] };
export type Iesds = { rounds: IesdsRound[]; rows: number[]; cols: number[]; /** true when one cell is left */ solved: boolean };

/**
 * Each round removes every strictly dominated strategy of both players (in the game that is left),
 * then repeats until nothing more can go. The order does not change the final result for strict dominance.
 */
export function iesds(g: Game): Solved<Iesds> {
  checkShape(g);
  let rows = range(g.rowNames.length);
  let cols = range(g.colNames.length);
  const rounds: IesdsRound[] = [];
  const steps: Step[] = [];
  for (let round = 1; ; round++) {
    const removed = [...findDominated(g, 'row', rows, cols, true), ...findDominated(g, 'col', cols, rows, true)];
    if (!removed.length) break;
    for (const d of removed) steps.push({ text: `Round ${round}. ${dominationText(g, d, d.player === 'row' ? cols : rows)} Remove it.` });
    const goneR = new Set(removed.filter((d) => d.player === 'row').map((d) => d.dominated));
    const goneC = new Set(removed.filter((d) => d.player === 'col').map((d) => d.dominated));
    rows = rows.filter((r) => !goneR.has(r));
    cols = cols.filter((c) => !goneC.has(c));
    rounds.push({ round, removed, rowsLeft: rows, colsLeft: cols });
  }
  const solved = rows.length === 1 && cols.length === 1;
  if (!rounds.length) steps.push({ text: 'No strategy is strictly dominated, so IESDS removes nothing.' });
  else if (solved) steps.push({ text: `Only (${g.rowNames[rows[0]]}, ${g.colNames[cols[0]]}) survives: the game is dominance solvable, and that cell is the unique Nash equilibrium.` });
  else steps.push({ text: `What survives: Row keeps ${names(rows.map((r) => g.rowNames[r]))}; Column keeps ${names(cols.map((c) => g.colNames[c]))}. Every Nash equilibrium lies in this smaller game.` });
  return { result: { rounds, rows, cols, solved }, steps };
}

/* ---------------- mixed profiles: expected payoffs and an independent Nash check ---------------- */

/** Row's expected payoff from each pure row strategy against the column mix q. */
export function rowPayoffsAgainst(g: Game, q: Fraction[]): Fraction[] {
  return g.rowNames.map((_, r) => Fraction.sum(q.map((qc, c) => qc.mul(rowPay(g, r, c)))));
}
/** Column's expected payoff from each pure column strategy against the row mix p. */
export function colPayoffsAgainst(g: Game, p: Fraction[]): Fraction[] {
  return g.colNames.map((_, c) => Fraction.sum(p.map((pr, r) => pr.mul(colPay(g, r, c)))));
}

export function expectedPayoffs(g: Game, p: Fraction[], q: Fraction[]): [Fraction, Fraction] {
  const u = rowPayoffsAgainst(g, q);
  const v = colPayoffsAgainst(g, p);
  return [Fraction.sum(p.map((pr, r) => pr.mul(u[r]))), Fraction.sum(q.map((qc, c) => qc.mul(v[c])))];
}

export type Verification = {
  ok: boolean;
  /** why it fails, if it does */
  reason?: string;
  rowValue: Fraction;
  colValue: Fraction;
};

function isDistribution(x: Fraction[], k: number) {
  return x.length === k && x.every((v) => v.gte(0)) && Fraction.sum(x).eq(1);
}

/**
 * Independent checker, written without reference to how equilibria are found:
 * (p, q) is a Nash equilibrium iff neither player can gain by switching to any pure strategy.
 */
export function verifyNash(g: Game, p: Fraction[], q: Fraction[]): Verification {
  checkShape(g);
  const zero = { rowValue: Fraction.ZERO, colValue: Fraction.ZERO };
  if (!isDistribution(p, g.rowNames.length)) return { ok: false, reason: "Row's probabilities are not a valid mix", ...zero };
  if (!isDistribution(q, g.colNames.length)) return { ok: false, reason: "Column's probabilities are not a valid mix", ...zero };
  const [rowValue, colValue] = expectedPayoffs(g, p, q);
  const u = rowPayoffsAgainst(g, q);
  const v = colPayoffsAgainst(g, p);
  const r = u.findIndex((x) => x.gt(rowValue));
  if (r >= 0) return { ok: false, reason: `Row gains by switching to ${g.rowNames[r]} (${u[r]} > ${rowValue})`, rowValue, colValue };
  const c = v.findIndex((x) => x.gt(colValue));
  if (c >= 0) return { ok: false, reason: `Column gains by switching to ${g.colNames[c]} (${v[c]} > ${colValue})`, rowValue, colValue };
  return { ok: true, rowValue, colValue };
}

/** A pure strategy as a probability vector. */
export function pureMix(k: number, i: number): Fraction[] {
  return range(k).map((j) => (j === i ? Fraction.ONE : Fraction.ZERO));
}

/* ---------------- mixed Nash equilibria by support enumeration ---------------- */

export type Equilibrium = {
  /** Row's probabilities over all row strategies */
  p: Fraction[];
  /** Column's probabilities over all column strategies */
  q: Fraction[];
  rowValue: Fraction;
  colValue: Fraction;
  rowSupport: number[];
  colSupport: number[];
  pure: boolean;
  /** how it was derived: the indifference equations and their solution, line by line */
  derivation: Step[];
};

export type MixedNashResult = { equilibria: Equilibrium[]; degenerate: boolean; supportPairsChecked: number };

export const DEGENERATE_NOTE =
  'This game is degenerate: it may have infinitely many equilibria (a whole range). The equilibria listed are the isolated ones found.';

function subsets(n: number, k: number): number[][] {
  const out: number[][] = [];
  const pick = (start: number, acc: number[]) => {
    if (acc.length === k) return void out.push([...acc]);
    for (let i = start; i < n; i++) pick(i + 1, [...acc, i]);
  };
  pick(0, []);
  return out;
}

/** Escapes a strategy name for KaTeX \text{…}. */
export function latexText(s: string): string {
  return s.replace(/[\\{}$&#^_%~]/g, (ch) => (ch === '\\' ? '\\textbackslash{}' : ch === '~' ? '\\textasciitilde{}' : ch === '^' ? '\\textasciicircum{}' : `\\${ch}`));
}

/**
 * Solves for the opponent's mix `x` over `oppSupport` that makes `who` indifferent across `ownSupport`:
 * for each s in ownSupport, Σ_o pay(s, o)·x_o = v, and Σ x_o = 1. Unknowns: x (k of them) and v.
 */
function indifference(g: Game, who: Player, ownSupport: number[], oppSupport: number[]): { x: Fraction[]; v: Fraction } | null {
  const k = oppSupport.length;
  const A: Fraction[][] = [];
  const b: Fraction[] = [];
  for (const s of ownSupport) {
    A.push([...oppSupport.map((o) => pay(g, who, s, o)), Fraction.ONE.neg()]);
    b.push(Fraction.ZERO);
  }
  A.push([...oppSupport.map(() => Fraction.ONE), Fraction.ZERO]);
  b.push(Fraction.ONE);
  const sol = solveSquare(A, b);
  if (!sol) return null;
  return { x: sol.slice(0, k), v: sol[k] };
}


function eqKey(p: Fraction[], q: Fraction[]) {
  return `${p.join(',')}|${q.join(',')}`;
}

function derivationFor(g: Game, rowSupport: number[], colSupport: number[], p: Fraction[], q: Fraction[], rowValue: Fraction, colValue: Fraction): Step[] {
  const R = (r: number) => `\\text{${latexText(g.rowNames[r])}}`;
  const C = (c: number) => `\\text{${latexText(g.colNames[c])}}`;
  if (rowSupport.length === 1 && colSupport.length === 1) {
    const [r] = rowSupport;
    const [c] = colSupport;
    return [
      { text: `Pure strategies: Row plays ${g.rowNames[r]} and Column plays ${g.colNames[c]}. Each is a best response to the other.` },
      { text: 'Payoffs:', latex: `(u_R, u_C) = (${rowPay(g, r, c).toLatex()},\\ ${colPay(g, r, c).toLatex()})` },
    ];
  }
  const term = (coef: Fraction, v: string) => `${coef.toLatex()}\\,${v}`;
  const join = (ts: string[]) => ts.join(' + ').replace(/\+ -/g, '- ');
  const qv = (c: number) => `q_{${C(c)}}`;
  const pv = (r: number) => `p_{${R(r)}}`;
  const steps: Step[] = [
    { text: `Supports: Row mixes over ${names(rowSupport.map((r) => g.rowNames[r]))}; Column mixes over ${names(colSupport.map((c) => g.colNames[c]))}.` },
    { text: "Column's mix must make Row indifferent between every strategy Row uses:" },
    ...rowSupport.map((r) => ({ text: '', latex: `u_R(${R(r)}) = ${join(colSupport.map((c) => term(rowPay(g, r, c), qv(c))))} = v_R` })),
    { text: 'and the probabilities add up to 1:', latex: `${colSupport.map(qv).join(' + ')} = 1` },
    { text: 'Solving gives', latex: colSupport.map((c) => `${qv(c)} = ${q[c].toLatex()}`).join(',\\quad ') + `,\\quad v_R = ${rowValue.toLatex()}` },
    { text: "Row's mix must make Column indifferent between every strategy Column uses:" },
    ...colSupport.map((c) => ({ text: '', latex: `u_C(${C(c)}) = ${join(rowSupport.map((r) => term(colPay(g, r, c), pv(r))))} = v_C` })),
    { text: 'and the probabilities add up to 1:', latex: `${rowSupport.map(pv).join(' + ')} = 1` },
    { text: 'Solving gives', latex: rowSupport.map((r) => `${pv(r)} = ${p[r].toLatex()}`).join(',\\quad ') + `,\\quad v_C = ${colValue.toLatex()}` },
    { text: 'Each player\u2019s mix is set by the opponent\u2019s payoffs. No strategy outside the supports pays more, so this is an equilibrium.' },
  ];
  const outsideR = g.rowNames.map((_, r) => r).filter((r) => !rowSupport.includes(r));
  const outsideC = g.colNames.map((_, c) => c).filter((c) => !colSupport.includes(c));
  if (outsideR.length || outsideC.length) {
    const u = rowPayoffsAgainst(g, q);
    const v = colPayoffsAgainst(g, p);
    steps.splice(steps.length - 1, 0, {
      text: 'Check the strategies left out:',
      latex: [...outsideR.map((r) => `u_R(${R(r)}) = ${u[r].toLatex()} \\le ${rowValue.toLatex()}`), ...outsideC.map((c) => `u_C(${C(c)}) = ${v[c].toLatex()} \\le ${colValue.toLatex()}`)].join(',\\quad '),
    });
  }
  return steps;
}

/**
 * Support enumeration. For every pair of supports of equal size k, solve the indifference equations exactly,
 * and keep the solution when all probabilities are ≥ 0 and no strategy outside the supports pays more.
 * Pure equilibria come out as k = 1. Results are de-duplicated and each one is re-checked with verifyNash.
 */
export function mixedNash(g: Game): Solved<MixedNashResult> {
  checkShape(g);
  const m = g.rowNames.length;
  const n = g.colNames.length;
  const found = new Map<string, Equilibrium>();
  let pairs = 0;
  for (let k = 1; k <= Math.min(m, n); k++) {
    const rowSets = subsets(m, k);
    const colSets = subsets(n, k);
    for (const I of rowSets) {
      for (const J of colSets) {
        pairs++;
        const qs = indifference(g, 'row', I, J); // Column's mix makes Row indifferent
        if (!qs || qs.x.some((x) => x.lt(0))) continue;
        const ps = indifference(g, 'col', J, I); // Row's mix makes Column indifferent
        if (!ps || ps.x.some((x) => x.lt(0))) continue;
        const p = Array.from({ length: m }, () => Fraction.ZERO);
        const q = Array.from({ length: n }, () => Fraction.ZERO);
        I.forEach((r, i) => (p[r] = ps.x[i]));
        J.forEach((c, j) => (q[c] = qs.x[j]));
        const check = verifyNash(g, p, q);
        if (!check.ok) continue;
        const key = eqKey(p, q);
        if (found.has(key)) continue;
        const rowSupport = p.flatMap((x, r) => (x.isZero() ? [] : [r]));
        const colSupport = q.flatMap((x, c) => (x.isZero() ? [] : [c]));
        found.set(key, {
          p,
          q,
          rowValue: check.rowValue,
          colValue: check.colValue,
          rowSupport,
          colSupport,
          pure: rowSupport.length === 1 && colSupport.length === 1,
          derivation: derivationFor(g, rowSupport, colSupport, p, q, check.rowValue, check.colValue),
        });
      }
    }
  }
  const equilibria = [...found.values()].sort((a, b) => Number(b.pure) - Number(a.pure) || a.rowSupport.length - b.rowSupport.length);
  const degenerate = isDegenerate(g, equilibria);
  const nPure = equilibria.filter((e) => e.pure).length;
  const steps: Step[] = [
    { text: `Checked all ${pairs} pairs of equal-size supports (sizes 1 to ${Math.min(m, n)}), solving the indifference equations exactly for each.` },
    { text: `Found ${equilibria.length} equilibri${equilibria.length === 1 ? 'um' : 'a'}: ${nPure} pure and ${equilibria.length - nPure} mixed.` },
  ];
  if (degenerate) steps.push({ text: DEGENERATE_NOTE });
  return { result: { equilibria, degenerate, supportPairsChecked: pairs }, steps };
}

/**
 * A game is degenerate when some mixed strategy has more pure best responses than the size of its support.
 * We test the cases that show up in practice: a pure strategy with more than one best response,
 * and an equilibrium where a strategy outside a player's support ties with the equilibrium payoff.
 */
export function isDegenerate(g: Game, equilibria?: Equilibrium[]): boolean {
  const br = bestResponses(g).result;
  if (br.row.some((x) => x.length > 1) || br.col.some((x) => x.length > 1)) return true;
  const eqs = equilibria ?? mixedNash(g).result.equilibria;
  return eqs.some((e) => {
    const u = rowPayoffsAgainst(g, e.q);
    const v = colPayoffsAgainst(g, e.p);
    return u.filter((x) => x.eq(e.rowValue)).length > e.rowSupport.length || v.filter((x) => x.eq(e.colValue)).length > e.colSupport.length;
  });
}

/* ---------------- Pareto efficiency ---------------- */

export function paretoEfficient(g: Game): Solved<Cell[]> {
  checkShape(g);
  const cells: Cell[] = [];
  const steps: Step[] = [];
  g.rowNames.forEach((_, r) =>
    g.colNames.forEach((_, c) => {
      const [x, y] = g.payoffs[r][c];
      let by: Cell | null = null;
      g.payoffs.forEach((row, r2) =>
        row.forEach(([a, b], c2) => {
          if (!by && a.gte(x) && b.gte(y) && (a.gt(x) || b.gt(y))) by = { r: r2, c: c2 };
        }),
      );
      const label = `(${g.rowNames[r]}, ${g.colNames[c]})`;
      if (by) {
        const d = by as Cell;
        steps.push({ text: `${label} with (${x}, ${y}) is Pareto dominated by (${g.rowNames[d.r]}, ${g.colNames[d.c]}) with (${rowPay(g, d.r, d.c)}, ${colPay(g, d.r, d.c)}).` });
      } else cells.push({ r, c });
    }),
  );
  steps.push({ text: `Pareto efficient outcomes (no other cell is at least as good for both and better for one): ${cells.map((x) => `(${g.rowNames[x.r]}, ${g.colNames[x.c]})`).join(', ')}.` });
  return { result: cells, steps };
}

/* ---------------- security levels and zero-sum value ---------------- */

export type Security = {
  row: { strategies: number[]; value: Fraction };
  col: { strategies: number[]; value: Fraction };
  /** set when row + column payoffs are the same constant in every cell */
  zeroSum: null | { constant: Fraction; value: Fraction; optimal: { p: Fraction[]; q: Fraction[] }[] };
};

export function constantSum(g: Game): Fraction | null {
  const k = g.payoffs[0][0][0].add(g.payoffs[0][0][1]);
  return g.payoffs.every((row) => row.every(([a, b]) => a.add(b).eq(k))) ? k : null;
}

export function securityLevels(g: Game, equilibria?: Equilibrium[]): Solved<Security> {
  checkShape(g);
  const rows = g.rowNames.map((_, r) => r);
  const cols = g.colNames.map((_, c) => c);
  const rowWorst = rows.map((r) => Fraction.min(...cols.map((c) => rowPay(g, r, c))));
  const colWorst = cols.map((c) => Fraction.min(...rows.map((r) => colPay(g, r, c))));
  const rv = Fraction.max(...rowWorst);
  const cv = Fraction.max(...colWorst);
  const row = { strategies: rows.filter((r) => rowWorst[r].eq(rv)), value: rv };
  const col = { strategies: cols.filter((c) => colWorst[c].eq(cv)), value: cv };
  const steps: Step[] = [
    { text: `Row's worst case for each strategy: ${rows.map((r) => `${g.rowNames[r]} → ${rowWorst[r]}`).join(', ')}. Maximin: ${names(row.strategies.map((r) => g.rowNames[r]))}, guaranteeing ${rv}.` },
    { text: `Column's worst case for each strategy: ${cols.map((c) => `${g.colNames[c]} → ${colWorst[c]}`).join(', ')}. Maximin: ${names(col.strategies.map((c) => g.colNames[c]))}, guaranteeing ${cv}.` },
  ];
  const k = constantSum(g);
  let zeroSum: Security['zeroSum'] = null;
  if (k) {
    const eqs = equilibria ?? mixedNash(g).result.equilibria;
    if (eqs.length) {
      const value = eqs[0].rowValue;
      zeroSum = { constant: k, value, optimal: eqs.map((e) => ({ p: e.p, q: e.q })) };
      steps.push({
        text: `${k.isZero() ? 'Zero-sum' : `Constant-sum (every cell adds up to ${k})`}: by the minimax theorem the game has a value. Row can guarantee ${value.toDisplay()} and Column can hold Row to it, using the equilibrium mixes as optimal strategies.`,
      });
      if (value.gt(rv)) steps.push({ text: `Mixing raises Row's guarantee from ${rv} (best pure strategy) to ${value.toDisplay()}.` });
    }
  }
  return { result: { row, col, zeroSum }, steps };
}

/* ---------------- risk dominance (2 × 2) ---------------- */

export type RiskDominance = { cells: [Cell, Cell]; products: [Fraction, Fraction]; dominant: Cell | null };

/** Harsanyi–Selten Nash product of a strict pure equilibrium in a 2 × 2 game: the product of the two deviation losses (as in bimatrix.ts). */
export function nashProduct(g: Game, cell: Cell): Fraction {
  const or = 1 - cell.r;
  const oc = 1 - cell.c;
  const rowLoss = rowPay(g, cell.r, cell.c).sub(rowPay(g, or, cell.c));
  const colLoss = colPay(g, cell.r, cell.c).sub(colPay(g, cell.r, oc));
  return rowLoss.mul(colLoss);
}

/** For 2 × 2 games with exactly two strict pure equilibria; null otherwise. */
export function riskDominance(g: Game): Solved<RiskDominance | null> {
  if (g.rowNames.length !== 2 || g.colNames.length !== 2) return { result: null, steps: [{ text: 'Risk dominance is defined here for 2 × 2 games only.' }] };
  const br = bestResponses(g).result;
  const strict = pureNash(g).result.filter((x) => br.row[x.c].length === 1 && br.col[x.r].length === 1);
  if (strict.length !== 2) return { result: null, steps: [{ text: 'Risk dominance compares two strict pure equilibria; this game does not have exactly two.' }] };
  const cells = strict as [Cell, Cell];
  const products = cells.map((x) => nashProduct(g, x)) as [Fraction, Fraction];
  const cmp = products[0].cmp(products[1]);
  const dominant = cmp === 0 ? null : cmp > 0 ? cells[0] : cells[1];
  const label = (x: Cell) => `(${g.rowNames[x.r]}, ${g.colNames[x.c]})`;
  const steps: Step[] = [
    { text: 'Nash product of an equilibrium = (what Row loses by deviating) × (what Column loses by deviating). The bigger product is the safer equilibrium.' },
    ...cells.map((x, i) => ({ text: `${label(x)}: Nash product ${products[i]}.` })),
    { text: dominant ? `${label(dominant)} is risk dominant.` : 'The products are equal, so neither equilibrium risk-dominates.' },
  ];
  return { result: { cells, products, dominant }, steps };
}

/* ---------------- classification of well-known shapes ---------------- */

/**
 * Labels the game when it matches a classic shape. 2 × 2 shapes are checked ordinally for each player separately,
 * under every relabelling of who's "cooperate" strategy is which, so asymmetric versions (like Truck vs Car) are recognised.
 */
export function classify(g: Game): Solved<string[]> {
  checkShape(g);
  const labels: string[] = [];
  const steps: Step[] = [];
  const k = constantSum(g);
  const is22 = g.rowNames.length === 2 && g.colNames.length === 2;
  if (is22) {
    const pure = pureNash(g).result;
    // For each choice of which strategy is "C" (cooperate / swerve / stag) for each player:
    // Row's ordinal payoffs T = A[D][C], R = A[C][C], P = A[D][D], S = A[C][D]; likewise for Column.
    const shapes = (cr: number, cc: number) => {
      const dr = 1 - cr;
      const dc = 1 - cc;
      const rowP = { T: rowPay(g, dr, cc), R: rowPay(g, cr, cc), P: rowPay(g, dr, dc), S: rowPay(g, cr, dc) };
      const colP = { T: colPay(g, cr, dc), R: colPay(g, cr, cc), P: colPay(g, dr, dc), S: colPay(g, dr, cc) };
      const both = (f: (x: typeof rowP) => boolean) => f(rowP) && f(colP);
      return {
        pd: both((x) => x.T.gt(x.R) && x.R.gt(x.P) && x.P.gt(x.S)),
        chicken: both((x) => x.T.gt(x.R) && x.R.gt(x.S) && x.S.gt(x.P)),
        stag: both((x) => x.R.gt(x.T) && x.T.gte(x.P) && x.P.gt(x.S)),
      };
    };
    const found = { pd: false, chicken: false, stag: false };
    for (const cr of [0, 1]) for (const cc of [0, 1]) for (const [key, v] of Object.entries(shapes(cr, cc))) if (v) found[key as keyof typeof found] = true;
    if (found.pd) {
      labels.push('Prisoner’s Dilemma');
      steps.push({ text: "Prisoner's Dilemma: each player ranks Temptation > Reward > Punishment > Sucker, so defecting is dominant, yet mutual cooperation is better for both." });
    }
    if (found.chicken) {
      labels.push('Chicken / Hawk–Dove');
      steps.push({ text: 'Chicken / Hawk–Dove: each player ranks Temptation > Reward > Sucker > Punishment. The worst outcome is both being aggressive, so the pure equilibria are the two where one backs down.' });
    }
    if (found.stag) {
      labels.push('Stag Hunt');
      steps.push({ text: 'Stag Hunt: cooperating together pays most (Reward > Temptation ≥ Punishment > Sucker), but cooperating alone pays least. Two pure equilibria: the efficient one and the safe one.' });
    }
    if (k && pure.length === 0) {
      labels.push('Matching Pennies');
      steps.push({ text: 'Matching Pennies: strictly competitive with no pure equilibrium, so both players must randomise.' });
    }
    if (!found.chicken && !found.stag && pure.length === 2) {
      const [a, b] = pure;
      const sameDiagonal = a.r !== b.r && a.c !== b.c;
      if (sameDiagonal) {
        const rowPref = rowPay(g, a.r, a.c).cmp(rowPay(g, b.r, b.c));
        const colPref = colPay(g, a.r, a.c).cmp(colPay(g, b.r, b.c));
        if (rowPref * colPref < 0) {
          labels.push('Battle of the Sexes');
          steps.push({ text: 'Battle of the Sexes: both want to coordinate, but they disagree on which equilibrium is better.' });
        } else {
          labels.push('Coordination game');
          steps.push({ text: 'Coordination game: two pure equilibria where both players do best by matching, and they agree on which is better (or are indifferent).' });
        }
      }
    }
  }
  if (k) {
    labels.push(k.isZero() ? 'Zero-sum' : 'Constant-sum');
    steps.push({ text: k.isZero() ? 'Zero-sum: one player\u2019s gain is exactly the other\u2019s loss in every cell.' : `Constant-sum: the payoffs add up to ${k} in every cell, so it is strategically a zero-sum game.` });
  }
  if (!labels.length) steps.push({ text: 'This game does not match any of the classic shapes the Lab knows.' });
  return { result: labels, steps };
}
