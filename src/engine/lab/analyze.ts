import { Fraction } from './fraction';
import {
  bestResponses,
  classify,
  colPay,
  dominance,
  iesds,
  mixedNash,
  paretoEfficient,
  pureNash,
  riskDominance,
  rowPay,
  securityLevels,
  DEGENERATE_NOTE,
  type Cell,
  type Equilibrium,
  type Game,
} from './normalForm';
import { brDiagram, rowBestReplyLines, rowGuarantee } from './pictures';
import type { NormalPreset } from './presets';

/** What the editor holds: everything as typed text. */
export type NormalDraft = {
  players: [string, string];
  rows: string[];
  cols: string[];
  cells: [string, string][][];
};

export const MIN_STRATS = 2;
export const MAX_STRATS = 6;

export const draftFromPreset = (p: NormalPreset): NormalDraft => ({
  players: [...p.players],
  rows: [...p.rows],
  cols: [...p.cols],
  cells: p.cells.map((row) => row.map(([a, b]) => [a, b] as [string, string])),
});

export const blankDraft = (m = 2, n = 2): NormalDraft => ({
  players: ['Row', 'Column'],
  rows: Array.from({ length: m }, (_, i) => `R${i + 1}`),
  cols: Array.from({ length: n }, (_, j) => `C${j + 1}`),
  cells: Array.from({ length: m }, () => Array.from({ length: n }, () => ['', ''] as [string, string])),
});

/** Changes the number of strategies, keeping everything already typed. */
export function resizeDraft(d: NormalDraft, m: number, n: number): NormalDraft {
  const clamp = (k: number) => Math.min(MAX_STRATS, Math.max(MIN_STRATS, k));
  m = clamp(m);
  n = clamp(n);
  return {
    players: d.players,
    rows: Array.from({ length: m }, (_, i) => d.rows[i] ?? `R${i + 1}`),
    cols: Array.from({ length: n }, (_, j) => d.cols[j] ?? `C${j + 1}`),
    cells: Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => d.cells[i]?.[j] ?? (['', ''] as [string, string]))),
  };
}

export type ParseResult =
  | { ok: true; game: Game }
  | {
      ok: false;
      /** key `${r},${c},${0|1}` → short message for that input */
      cellErrors: Record<string, string>;
      /** one line for the top of the grid */
      message: string;
    };

/** Turns the draft into a Game, or explains what is wrong. Blank names fall back to defaults. */
export function parseDraft(d: NormalDraft): ParseResult {
  const cellErrors: Record<string, string> = {};
  let empty = 0;
  let bad = 0;
  const payoffs = d.cells.map((row, r) =>
    row.map((pair, c) =>
      pair.map((text, k) => {
        if (text.trim() === '') {
          empty++;
          cellErrors[`${r},${c},${k}`] = 'Empty';
          return Fraction.ZERO;
        }
        const f = Fraction.tryParse(text);
        if (!f) {
          bad++;
          cellErrors[`${r},${c},${k}`] = 'Use 3, -1.5 or 1/4';
          return Fraction.ZERO;
        }
        return f;
      }) as [Fraction, Fraction],
    ),
  );
  if (empty || bad) {
    const parts = [];
    if (empty) parts.push(empty === 1 ? 'Type a payoff in the empty box' : `Type payoffs for every cell (${empty} empty)`);
    if (bad) parts.push(`${bad} ${bad === 1 ? 'box is' : 'boxes are'} not a number: use whole numbers, decimals or fractions like 1/4`);
    return { ok: false, cellErrors, message: parts.join('. ') + '.' };
  }
  const name = (s: string, fallback: string) => s.trim() || fallback;
  return {
    ok: true,
    game: {
      rowNames: d.rows.map((s, i) => name(s, `R${i + 1}`)),
      colNames: d.cols.map((s, j) => name(s, `C${j + 1}`)),
      payoffs,
    },
  };
}

export type Analysis = ReturnType<typeof analyzeNormal>;

/** Runs every normal-form solver once, for the solution panels. */
export function analyzeNormal(game: Game) {
  const br = bestResponses(game);
  const pure = pureNash(game);
  const dom = dominance(game);
  const elim = iesds(game);
  const mixed = mixedNash(game);
  const eqs = mixed.result.equilibria;
  const pareto = paretoEfficient(game);
  const security = securityLevels(game, eqs);
  const risk = riskDominance(game);
  const labels = classify(game);
  const m = game.rowNames.length;
  const n = game.colNames.length;
  const picture =
    m === 2 && n === 2
      ? ({ kind: 'br', diagram: brDiagram(game) } as const)
      : m === 2
        ? ({ kind: 'rowGuarantee', envelope: rowGuarantee(game) } as const)
        : n === 2
          ? ({ kind: 'rowBestReply', envelope: rowBestReplyLines(game) } as const)
          : null;
  return { game, br, pure, dom, elim, mixed, pareto, security, risk, labels, picture, verdict: verdict(game, eqs, pareto.result, mixed.result.degenerate) };
}

const cellName = (g: Game, x: Cell) => `(${g.rowNames[x.r]}, ${g.colNames[x.c]})`;

export function describeEquilibrium(g: Game, e: Equilibrium): string {
  if (e.pure) return `${cellName(g, { r: e.rowSupport[0], c: e.colSupport[0] })} with payoffs (${e.rowValue}, ${e.colValue})`;
  const mix = (ns: string[], xs: Fraction[], support: number[]) => support.map((i) => `${xs[i]} ${ns[i]}`).join(' + ');
  return `Row plays ${mix(g.rowNames, e.p, e.rowSupport)}, Column plays ${mix(g.colNames, e.q, e.colSupport)}; expected payoffs (${e.rowValue.toDisplay()}, ${e.colValue.toDisplay()})`;
}

/** The one-line verdict at the top of the solution. */
export function verdict(g: Game, eqs: Equilibrium[], efficient: Cell[], degenerate: boolean): string {
  const parts: string[] = [];
  if (eqs.length === 1) parts.push(`One equilibrium: ${describeEquilibrium(g, eqs[0])}.`);
  else {
    const pure = eqs.filter((e) => e.pure).length;
    parts.push(`${eqs.length} equilibria (${pure} pure, ${eqs.length - pure} mixed). Theory alone cannot say which one players will reach: they must somehow settle on one (an equilibrium selection problem).`);
  }
  // A pure equilibrium that both players would gladly swap for another outcome is the PD lesson.
  for (const e of eqs.filter((x) => x.pure)) {
    const cell = { r: e.rowSupport[0], c: e.colSupport[0] };
    if (efficient.some((x) => x.r === cell.r && x.c === cell.c)) continue;
    const better = efficient.find((x) => rowPay(g, x.r, x.c).gte(e.rowValue) && colPay(g, x.r, x.c).gte(e.colValue));
    if (better) parts.push(`${cellName(g, cell)} is Pareto dominated by ${cellName(g, better)}: rational play leaves both worse off.`);
  }
  if (degenerate) parts.push(DEGENERATE_NOTE);
  return parts.join(' ');
}
