import { MAX_STRATS, MIN_STRATS, type NormalDraft } from './analyze';
import { MAX_NODES } from './extensiveForm';
import type { DraftNode, TreeDraft } from './extDraft';

/*
 * Share links: the whole game goes into the URL as compact JSON in base64url (`/lab?g=...`).
 * No backend, so a link keeps working offline and forever. Decoding never trusts the link:
 * anything malformed comes back as null and the Lab just opens normally.
 */

export type Shared = { kind: 'normal'; draft: NormalDraft } | { kind: 'tree'; draft: TreeDraft };

// Compact forms. Normal: { k: 'n', p, r, c, x: cells }. Tree: { k: 't', p, t: node } where a node is
// [a, b] (terminal payoffs), { p: 1 | 2, l, a: [[action, node], ...] } (decision) or { l, c: [[action, prob, node], ...] } (chance).
type CNode = [string, string] | { p: 1 | 2; l: string; a: [string, CNode][] } | { l: string; c: [string, string, CNode][] };

const MAX_TEXT = 60;

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

const compactNode = (n: DraftNode): CNode => {
  if (n.kind === 'terminal') return [n.payoffs[0], n.payoffs[1]];
  if (n.kind === 'decision') return { p: n.player, l: n.label, a: n.children.map((c) => [c.action, compactNode(c.node)]) };
  return { l: n.label, c: n.children.map((c) => [c.action, c.prob, compactNode(c.node)]) };
};

export function encodeShare(s: Shared): string {
  const body =
    s.kind === 'normal'
      ? { k: 'n', p: s.draft.players, r: s.draft.rows, c: s.draft.cols, x: s.draft.cells }
      : { k: 't', p: s.draft.players, t: compactNode(s.draft.root) };
  return toBase64Url(JSON.stringify(body));
}

/** The path (with query) that opens this game in the Lab. */
export const shareHref = (s: Shared) => `/lab?g=${encodeShare(s)}`;

// --- decoding, with a check at every step ---

class Bad extends Error {}
const str = (v: unknown): string => {
  if (typeof v !== 'string' || v.length > MAX_TEXT) throw new Bad();
  return v;
};
const pair = (v: unknown): [string, string] => {
  if (!Array.isArray(v) || v.length !== 2) throw new Bad();
  return [str(v[0]), str(v[1])];
};
const list = (v: unknown, min: number, max: number): unknown[] => {
  if (!Array.isArray(v) || v.length < min || v.length > max) throw new Bad();
  return v;
};

function decodeNormal(o: Record<string, unknown>): NormalDraft {
  const rows = list(o.r, MIN_STRATS, MAX_STRATS).map(str);
  const cols = list(o.c, MIN_STRATS, MAX_STRATS).map(str);
  const cells = list(o.x, rows.length, rows.length).map((row) => list(row, cols.length, cols.length).map(pair));
  return { players: pair(o.p), rows, cols, cells };
}

function decodeTree(o: Record<string, unknown>): TreeDraft {
  let count = 0;
  let seq = 0;
  const id = () => `s${++seq}`;
  const node = (v: unknown, depth: number): DraftNode => {
    if (++count > MAX_NODES || depth > MAX_NODES) throw new Bad();
    if (Array.isArray(v)) return { id: id(), kind: 'terminal', player: 1, label: '', payoffs: pair(v), children: [] };
    if (typeof v !== 'object' || v === null) throw new Bad();
    const n = v as Record<string, unknown>;
    const me = id();
    if ('a' in n) {
      if (n.p !== 1 && n.p !== 2) throw new Bad();
      const children = list(n.a, 1, MAX_NODES).map((c) => {
        const [action, child] = list(c, 2, 2);
        return { action: str(action), prob: '', node: node(child, depth + 1) };
      });
      return { id: me, kind: 'decision', player: n.p, label: str(n.l), payoffs: ['', ''], children };
    }
    const children = list(n.c, 1, MAX_NODES).map((c) => {
      const [action, prob, child] = list(c, 3, 3);
      return { action: str(action), prob: str(prob), node: node(child, depth + 1) };
    });
    return { id: me, kind: 'chance', player: 1, label: str(n.l), payoffs: ['', ''], children };
  };
  return { players: pair(o.p), root: node(o.t, 0) };
}

export function decodeShare(code: string | null | undefined): Shared | null {
  if (!code || code.length > 20000) return null;
  try {
    const o = JSON.parse(fromBase64Url(code)) as unknown;
    if (typeof o !== 'object' || o === null) return null;
    const rec = o as Record<string, unknown>;
    if (rec.k === 'n') return { kind: 'normal', draft: decodeNormal(rec) };
    if (rec.k === 't') return { kind: 'tree', draft: decodeTree(rec) };
    return null;
  } catch {
    return null;
  }
}
