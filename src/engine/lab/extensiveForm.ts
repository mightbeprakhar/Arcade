import { Fraction } from './fraction';
import type { Game, Step } from './normalForm';

/*
 * Two-player extensive-form games with perfect information: decision nodes, chance nodes and terminal payoffs.
 * (No information sets in this phase.) Everything is exact.
 */

export type Decision = { kind: 'decision'; id: string; player: 1 | 2; label: string; children: { action: string; node: TreeNode }[] };
export type Chance = { kind: 'chance'; id: string; label: string; children: { prob: Fraction; action: string; node: TreeNode }[] };
export type Terminal = { kind: 'terminal'; id: string; payoffs: [Fraction, Fraction] };
export type TreeNode = Decision | Chance | Terminal;
export type Tree = { players: [string, string]; root: TreeNode };

export type Pair = [Fraction, Fraction];
export const edgeId = (parentId: string, index: number) => `${parentId}:${index}`;

/** Every node with its depth, parent first (pre-order). */
export function walk(root: TreeNode): { node: TreeNode; depth: number; parent?: string; index?: number }[] {
  const out: { node: TreeNode; depth: number; parent?: string; index?: number }[] = [];
  const go = (n: TreeNode, depth: number, parent?: string, index?: number) => {
    out.push({ node: n, depth, parent, index });
    if (n.kind !== 'terminal') n.children.forEach((c, i) => go(c.node, depth + 1, n.id, i));
  };
  go(root, 0);
  return out;
}

/** Shows a number the way people type it: 0.9 rather than 9/10 when the decimal is exact and short. */
export function friendly(f: Fraction): string {
  const d = f.toDecimal(6);
  return Fraction.tryParse(d)?.eq(f) ? d : f.toString();
}

export const MAX_NODES = 60;

export type TreeIssue = { nodeId: string; message: string };

/** Chance probabilities are ≥ 0 and add up to 1, no decision or chance node is empty, ids are unique, actions at a node have different names. */
export function validate(tree: Tree): { ok: boolean; issues: TreeIssue[] } {
  const issues: TreeIssue[] = [];
  const nodes = walk(tree.root);
  const seen = new Set<string>();
  for (const { node } of nodes) {
    if (seen.has(node.id)) issues.push({ nodeId: node.id, message: `Two nodes share the id "${node.id}"` });
    seen.add(node.id);
    if (node.kind === 'terminal') continue;
    const where = node.kind === 'chance' ? `Chance node${node.label ? ` "${node.label}"` : ''}` : `${tree.players[node.player - 1]}'s node${node.label ? ` "${node.label}"` : ''}`;
    if (!node.children.length) {
      issues.push({ nodeId: node.id, message: `${where} has no actions: add one, or make it a terminal` });
      continue;
    }
    const names = node.children.map((c) => c.action.trim());
    const dup = names.find((a, i) => names.indexOf(a) !== i);
    if (dup !== undefined) issues.push({ nodeId: node.id, message: `${where} has two actions called "${dup}"` });
    if (node.kind === 'chance') {
      const neg = node.children.find((c) => c.prob.lt(0));
      if (neg) issues.push({ nodeId: node.id, message: `${where}: probability ${friendly(neg.prob)} is negative` });
      const sum = Fraction.sum(node.children.map((c) => c.prob));
      if (!sum.eq(1)) issues.push({ nodeId: node.id, message: `Chance probabilities add up to ${friendly(sum)}, not 1` });
    }
  }
  if (nodes.length > MAX_NODES) issues.push({ nodeId: tree.root.id, message: `The tree has ${nodes.length} nodes; the Lab handles up to ${MAX_NODES}` });
  return { ok: issues.length === 0, issues };
}

const fmtPair = ([a, b]: Pair) => `(${friendly(a)}, ${friendly(b)})`;
const latexPair = ([a, b]: Pair) => `(${a.toLatex()},\\ ${b.toLatex()})`;

export type BIStep = Step & { nodeId: string };

export type BackwardInduction = {
  /** value of every node (taking the first of any tied actions) */
  values: Record<string, Pair>;
  /** at each decision node, every action that is optimal (indices) */
  choices: Record<string, number[]>;
  /** edges (parent:index) never chosen at decision nodes: crossed out */
  pruned: string[];
  /** edges on the equilibrium path: chosen actions from the root, and every branch of a chance node on the path */
  path: string[];
  /** solving order, deepest nodes first */
  steps: BIStep[];
  /** every subgame-perfect equilibrium in pure strategies (ties give several) */
  spnes: { plan: Record<string, number>; value: Pair }[];
};

/** Backward induction: solve the deepest nodes first, each player picks the action with the highest value for them. */
export function backwardInduction(tree: Tree): BackwardInduction {
  const v = validate(tree);
  if (!v.ok) throw new Error(v.issues.map((i) => i.message).join('; '));
  const nodes = walk(tree.root);
  const values: Record<string, Pair> = {};
  const choices: Record<string, number[]> = {};
  const pruned: string[] = [];
  const steps: BIStep[] = [];
  const name = (n: TreeNode) => (n.kind === 'terminal' ? '' : n.label ? ` (${n.label})` : '');

  // Deepest first; among equal depth, top to bottom as drawn.
  const order = nodes.map((x, i) => ({ ...x, i })).sort((a, b) => b.depth - a.depth || a.i - b.i);
  for (const { node } of order) {
    if (node.kind === 'terminal') {
      values[node.id] = node.payoffs;
      continue;
    }
    if (node.kind === 'chance') {
      const val: Pair = [0, 1].map((k) => Fraction.sum(node.children.map((c) => c.prob.mul(values[c.node.id][k])))) as Pair;
      values[node.id] = val;
      steps.push({
        nodeId: node.id,
        text: `Nature${name(node)}: weight each branch by its probability. Expected payoffs ${node.children.map((c) => `${friendly(c.prob)} × ${fmtPair(values[c.node.id])}`).join(' + ')} = ${fmtPair(val)}.`,
        latex: `${node.children.map((c) => `${c.prob.toLatex()}\\cdot${latexPair(values[c.node.id])}`).join(' + ')} = ${latexPair(val)}`,
      });
      continue;
    }
    const k = node.player - 1;
    const own = node.children.map((c) => values[c.node.id][k]);
    const best = Fraction.max(...own);
    const winners = own.flatMap((x, i) => (x.eq(best) ? [i] : []));
    choices[node.id] = winners;
    node.children.forEach((_, i) => !winners.includes(i) && pruned.push(edgeId(node.id, i)));
    values[node.id] = values[node.children[winners[0]].node.id];
    const who = tree.players[k];
    const options = node.children.map((c) => `${c.action} gives ${friendly(values[c.node.id][k])}`).join(', ');
    const pick = winners.map((i) => node.children[i].action);
    steps.push({
      nodeId: node.id,
      text:
        winners.length === 1
          ? `${who}${name(node)}: ${options}. Choose ${pick[0]}; ${node.children.length > 1 ? 'cross out the rest. ' : ''}Value ${fmtPair(values[node.id])}.`
          : `${who}${name(node)}: ${options}. ${who} is indifferent between ${pick.join(' and ')}: each choice gives a different subgame-perfect equilibrium.`,
    });
  }

  // Equilibrium path from the root (first of any tied actions).
  const path: string[] = [];
  const follow = (n: TreeNode) => {
    if (n.kind === 'terminal') return;
    const idx = n.kind === 'decision' ? [choices[n.id][0]] : n.children.map((_, i) => i);
    for (const i of idx) {
      path.push(edgeId(n.id, i));
      follow(n.children[i].node);
    }
  };
  follow(tree.root);

  return { values, choices, pruned, path, steps, spnes: allSpne(tree) };
}

const SPNE_LIMIT = 256;

/**
 * Every pure-strategy SPNE: a plan picks one action at every decision node, optimal given the plans below it.
 * When a player is indifferent, each tied action is followed separately, since it can change what players above do.
 */
export function allSpne(tree: Tree): { plan: Record<string, number>; value: Pair }[] {
  type Out = { plan: Record<string, number>; value: Pair };
  const solve = (n: TreeNode): Out[] => {
    if (n.kind === 'terminal') return [{ plan: {}, value: n.payoffs }];
    const sub = n.children.map((c) => solve(c.node));
    // every combination of the children's own equilibria
    let combos: Out[][] = [[]];
    for (const options of sub) {
      combos = combos.flatMap((acc) => options.map((o) => [...acc, o]));
      if (combos.length > SPNE_LIMIT) combos = combos.slice(0, SPNE_LIMIT);
    }
    const out: Out[] = [];
    for (const combo of combos) {
      const plan = Object.assign({}, ...combo.map((o) => o.plan)) as Record<string, number>;
      if (n.kind === 'chance') {
        const value = [0, 1].map((k) => Fraction.sum(n.children.map((c, i) => c.prob.mul(combo[i].value[k])))) as Pair;
        out.push({ plan, value });
      } else {
        const k = n.player - 1;
        const best = Fraction.max(...combo.map((o) => o.value[k]));
        combo.forEach((o, i) => o.value[k].eq(best) && out.push({ plan: { ...plan, [n.id]: i }, value: o.value }));
      }
      if (out.length >= SPNE_LIMIT) break;
    }
    return out;
  };
  return solve(tree.root);
}

/* ---------------- strategic (normal) form ---------------- */

export const MAX_PLANS = 64;

export type NormalFormOf = {
  game: Game;
  /** for each player, the decision nodes their plan names refer to, in order */
  nodeOrder: [string[], string[]];
  /** human-readable key: "Plans list the action at High, then Low" */
  legend: [string, string];
};

/**
 * Converts the tree to its strategic form: a strategy is a complete contingent plan (one action at every one of
 * the player's decision nodes, even those their own earlier moves rule out). Chance is averaged out.
 * Throws when a player has more than 64 plans.
 */
export function toNormalForm(tree: Tree): NormalFormOf {
  const v = validate(tree);
  if (!v.ok) throw new Error(v.issues.map((i) => i.message).join('; '));
  const decisions = walk(tree.root)
    .map((x) => x.node)
    .filter((n): n is Decision => n.kind === 'decision');
  const nodeOrder = [1, 2].map((p) => decisions.filter((d) => d.player === p)) as [Decision[], Decision[]];
  const plansFor = (ds: Decision[]): number[][] => {
    const count = ds.reduce((k, d) => k * d.children.length, 1);
    if (count > MAX_PLANS) throw new RangeError(`${count} plans is too many to list (the Lab shows up to ${MAX_PLANS} per player)`);
    let plans: number[][] = [[]];
    for (const d of ds) plans = plans.flatMap((p) => d.children.map((_, i) => [...p, i]));
    return plans;
  };
  const plans = [plansFor(nodeOrder[0]), plansFor(nodeOrder[1])];
  const planName = (ds: Decision[], plan: number[]) => (ds.length ? plan.map((a, j) => ds[j].children[a].action).join(' · ') : 'No move');

  const outcome = (n: TreeNode, choice: Record<string, number>): Pair => {
    if (n.kind === 'terminal') return n.payoffs;
    if (n.kind === 'decision') return outcome(n.children[choice[n.id]].node, choice);
    const vals = n.children.map((c) => outcome(c.node, choice));
    return [0, 1].map((k) => Fraction.sum(n.children.map((c, i) => c.prob.mul(vals[i][k])))) as Pair;
  };
  const toChoice = (ds: Decision[], plan: number[]) => Object.fromEntries(ds.map((d, j) => [d.id, plan[j]]));

  const game: Game = {
    rowNames: plans[0].map((p) => planName(nodeOrder[0], p)),
    colNames: plans[1].map((p) => planName(nodeOrder[1], p)),
    payoffs: plans[0].map((p1) => plans[1].map((p2) => outcome(tree.root, { ...toChoice(nodeOrder[0], p1), ...toChoice(nodeOrder[1], p2) }))),
  };
  const legend = nodeOrder.map((ds, i) =>
    ds.length > 1 ? `${tree.players[i]}'s plans list an action for each of their nodes, in order: ${ds.map((d, j) => d.label || `node ${j + 1}`).join(', ')}.` : '',
  ) as [string, string];
  return { game, nodeOrder: [nodeOrder[0].map((d) => d.id), nodeOrder[1].map((d) => d.id)], legend };
}

/* ---------------- builders ---------------- */

let seq = 0;
/** A fresh node id (unique within this session). */
export const newId = (prefix = 'n') => `${prefix}${++seq}`;

export const term = (id: string, a: Fraction | number, b: Fraction | number): Terminal => ({ kind: 'terminal', id, payoffs: [Fraction.from(a), Fraction.from(b)] });
export const decide = (id: string, player: 1 | 2, label: string, children: [string, TreeNode][]): Decision => ({
  kind: 'decision',
  id,
  player,
  label,
  children: children.map(([action, node]) => ({ action, node })),
});
export const chance = (id: string, label: string, children: [string, Fraction | number | string, TreeNode][]): Chance => ({
  kind: 'chance',
  id,
  label,
  children: children.map(([action, prob, node]) => ({ action, prob: Fraction.from(prob), node })),
});

/** The cells of the strategic form that are subgame perfect (each SPNE plan's row and column). */
export function spneCells(tree: Tree, nf: NormalFormOf, spnes: { plan: Record<string, number> }[]): { r: number; c: number }[] {
  const byId = new Map(walk(tree.root).map((x) => [x.node.id, x.node]));
  const index = (ids: string[], plan: Record<string, number>) =>
    ids.reduce((acc, id) => {
      const n = byId.get(id) as Decision;
      return acc * n.children.length + plan[id];
    }, 0);
  const cells = spnes.map((s) => ({ r: index(nf.nodeOrder[0], s.plan), c: index(nf.nodeOrder[1], s.plan) }));
  return cells.filter((x, i) => cells.findIndex((y) => y.r === x.r && y.c === x.c) === i);
}
