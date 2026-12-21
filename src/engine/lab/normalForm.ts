import { Fraction, type FractionLike } from './fraction';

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
