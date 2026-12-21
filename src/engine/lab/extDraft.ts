import { Fraction } from './fraction';
import { validate, walk, type Tree, type TreeNode } from './extensiveForm';

/*
 * The tree editor's model: the same tree, but with probabilities and payoffs kept as typed text.
 * All edits are pure functions returning a new draft, so they are easy to test and to undo.
 */

export type DraftKind = 'decision' | 'chance' | 'terminal';
export type DraftChild = { action: string; prob: string; node: DraftNode };
export type DraftNode = { id: string; kind: DraftKind; player: 1 | 2; label: string; payoffs: [string, string]; children: DraftChild[] };
export type TreeDraft = { players: [string, string]; root: DraftNode };

let seq = 0;
const nid = () => `d${Date.now().toString(36)}${(++seq).toString(36)}`;

export const draftLeaf = (a = '', b = '', id = nid()): DraftNode => ({ id, kind: 'terminal', player: 1, label: '', payoffs: [a, b], children: [] });

/** Engine tree → draft (for presets and for loading a shared link). */
export function toDraft(tree: Tree): TreeDraft {
  const conv = (n: TreeNode): DraftNode => {
    if (n.kind === 'terminal') return { id: n.id, kind: 'terminal', player: 1, label: '', payoffs: [n.payoffs[0].toString(), n.payoffs[1].toString()], children: [] };
    return {
      id: n.id,
      kind: n.kind,
      player: n.kind === 'decision' ? n.player : 1,
      label: n.label,
      payoffs: ['', ''],
      children: n.children.map((c) => ({ action: c.action, prob: 'prob' in c ? (c.prob as Fraction).toString() : '', node: conv(c.node) })),
    };
  };
  return { players: [...tree.players], root: conv(tree.root) };
}

export type DraftErrors = Record<string, string>;
export type DraftParse = { ok: true; tree: Tree } | { ok: false; errors: DraftErrors; message: string };

/** Draft → engine tree, with one message per broken node (keyed by node id) plus a summary line. */
export function parseTreeDraft(d: TreeDraft): DraftParse {
  const errors: DraftErrors = {};
  const add = (id: string, msg: string) => (errors[id] = errors[id] ? `${errors[id]}; ${msg}` : msg);
  const num = (text: string, id: string, what: string): Fraction => {
    if (text.trim() === '') {
      add(id, `Type ${what}`);
      return Fraction.ZERO;
    }
    const f = Fraction.tryParse(text);
    if (!f) add(id, `${what[0].toUpperCase()}${what.slice(1)} "${text}" is not a number`);
    return f ?? Fraction.ZERO;
  };
  const conv = (n: DraftNode): TreeNode => {
    if (n.kind === 'terminal') return { kind: 'terminal', id: n.id, payoffs: [num(n.payoffs[0], n.id, 'both payoffs'), num(n.payoffs[1], n.id, 'both payoffs')] };
    if (n.kind === 'decision') return { kind: 'decision', id: n.id, player: n.player, label: n.label.trim(), children: n.children.map((c) => ({ action: c.action.trim() || '?', node: conv(c.node) })) };
    return {
      kind: 'chance',
      id: n.id,
      label: n.label.trim(),
      children: n.children.map((c) => ({ action: c.action.trim() || '?', prob: num(c.prob, n.id, 'every probability'), node: conv(c.node) })),
    };
  };
  const tree: Tree = { players: [d.players[0].trim() || 'Player 1', d.players[1].trim() || 'Player 2'], root: conv(d.root) };
  // Structural checks only make sense once every number has been read.
  if (!Object.keys(errors).length) for (const issue of validate(tree).issues) add(issue.nodeId, issue.message);
  for (const { node } of walk(tree.root)) if (node.kind !== 'terminal' && node.children.some((c) => c.action === '?')) add(node.id, 'Give every action a name');
  const n = Object.keys(errors).length;
  if (n) return { ok: false, errors, message: n === 1 ? Object.values(errors)[0] : `${n} nodes need fixing (marked in red).` };
  return { ok: true, tree };
}

/* ---------------- edits ---------------- */

function mapNode(n: DraftNode, id: string, f: (n: DraftNode) => DraftNode): DraftNode {
  if (n.id === id) return f(n);
  return { ...n, children: n.children.map((c) => ({ ...c, node: mapNode(c.node, id, f) })) };
}
const onTree = (d: TreeDraft, id: string, f: (n: DraftNode) => DraftNode): TreeDraft => ({ ...d, root: mapNode(d.root, id, f) });

export function findNode(d: TreeDraft, id: string): DraftNode | null {
  let found: DraftNode | null = null;
  const go = (n: DraftNode) => {
    if (n.id === id) found = n;
    n.children.forEach((c) => go(c.node));
  };
  go(d.root);
  return found;
}

export const countNodes = (d: TreeDraft) => {
  let k = 0;
  const go = (n: DraftNode) => {
    k++;
    n.children.forEach((c) => go(c.node));
  };
  go(d.root);
  return k;
};

/**
 * Turns a node into a decision (for player 1 or 2), a chance node or a terminal. A new decision or chance node
 * gets two actions ending in empty terminals; changing between decision and chance keeps the subtrees.
 */
export function setKind(d: TreeDraft, id: string, kind: DraftKind, player: 1 | 2 = 1): TreeDraft {
  return onTree(d, id, (n) => {
    if (kind === 'terminal') return { ...n, kind, children: [] };
    const children = n.children.length
      ? n.children
      : [
          { action: kind === 'chance' ? 'High' : 'A', prob: '1/2', node: draftLeaf() },
          { action: kind === 'chance' ? 'Low' : 'B', prob: '1/2', node: draftLeaf() },
        ];
    const prob = kind === 'chance' && n.kind !== 'chance' ? `1/${children.length}` : undefined;
    return { ...n, kind, player, children: children.map((c) => ({ ...c, prob: prob ?? c.prob })) };
  });
}

export const updateNode = (d: TreeDraft, id: string, patch: Partial<Pick<DraftNode, 'label' | 'player' | 'payoffs'>>) => onTree(d, id, (n) => ({ ...n, ...patch }));

export const updateChild = (d: TreeDraft, parentId: string, index: number, patch: Partial<Pick<DraftChild, 'action' | 'prob'>>) =>
  onTree(d, parentId, (n) => ({ ...n, children: n.children.map((c, i) => (i === index ? { ...c, ...patch } : c)) }));

/** Adds an action ending in an empty terminal. */
export const addChild = (d: TreeDraft, parentId: string) =>
  onTree(d, parentId, (n) => ({ ...n, children: [...n.children, { action: `${n.kind === 'chance' ? 'Event' : 'Action'} ${n.children.length + 1}`, prob: '0', node: draftLeaf() }] }));

/** Deletes an action and everything below it. */
export const removeChild = (d: TreeDraft, parentId: string, index: number) => onTree(d, parentId, (n) => ({ ...n, children: n.children.filter((_, i) => i !== index) }));
