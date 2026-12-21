import type { ReactNode } from 'react';
import { MAX_NODES } from '../../engine/lab/extensiveForm';
import { addChild, removeChild, setKind, updateChild, updateNode, type DraftNode, type TreeDraft } from '../../engine/lab/extDraft';
import type { TreeNode as DrawNode } from '../../components/GameTree';
import { COL, NASH, ROW } from './bits';

const field = 'border-4 border-black bg-deep px-2 py-1 text-lg text-ink focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold';

type Kind = 'p1' | 'p2' | 'chance' | 'terminal';
const kindOf = (n: DraftNode): Kind => (n.kind === 'terminal' ? 'terminal' : n.kind === 'chance' ? 'chance' : n.player === 1 ? 'p1' : 'p2');
const colorOf = (n: DraftNode) => (n.kind === 'chance' ? NASH : n.kind === 'terminal' ? '#a39bc9' : n.player === 1 ? ROW : COL);

/**
 * The tree as an indented outline: every node is a card where you pick who moves (player 1, player 2, chance)
 * or make it a terminal with two payoffs. Actions can be renamed, added and deleted (with their subtree).
 */
type Ctx = { draft: TreeDraft; onChange: (d: TreeDraft) => void; errors: Record<string, string>; full: boolean };

function NodeCard({ n, depth, via, ctx }: { n: DraftNode; depth: number; via?: ReactNode; ctx: Ctx }): JSX.Element {
const { draft, onChange, errors, full } = ctx;
  const err = errors[n.id];
  return (
    <div className={depth ? 'border-l-4 pl-3 sm:pl-4' : ''} style={depth ? { borderColor: '#3a3480' } : undefined}>
      {via}
      <div className={`space-y-3 border-4 bg-panel p-3 ${err ? 'border-red' : 'border-black'}`} style={{ borderLeftColor: err ? undefined : colorOf(n), borderLeftWidth: 8 }}>
        {/* At 480px and below the type select and the name stack, so the name box keeps its width. */}
        <div className="flex flex-col gap-2 min-[481px]:flex-row min-[481px]:flex-wrap min-[481px]:items-center">
          <select
            aria-label="Node type"
            className={`${field} w-full min-[481px]:w-auto`}
            value={kindOf(n)}
            onChange={(e) => {
              const k = e.target.value as Kind;
              onChange(k === 'p1' || k === 'p2' ? setKind(draft, n.id, 'decision', k === 'p1' ? 1 : 2) : setKind(draft, n.id, k));
            }}
          >
            <option value="p1">{draft.players[0] || 'Player 1'} moves</option>
            <option value="p2">{draft.players[1] || 'Player 2'} moves</option>
            <option value="chance">Chance (Nature)</option>
            <option value="terminal">End: payoffs</option>
          </select>
          {n.kind !== 'terminal' && (
            <input aria-label="Node label" className={`${field} w-full min-w-0 min-[481px]:w-auto min-[481px]:flex-1`} placeholder="Label (optional)" value={n.label} onChange={(e) => onChange(updateNode(draft, n.id, { label: e.target.value }))} />
          )}
          {n.kind === 'terminal' && (
            <div className="flex gap-2">
            {([0, 1] as const).map((k) => (
              <input
                key={k}
                aria-label={`${draft.players[k] || `Player ${k + 1}`}'s payoff`}
                className={`${field} w-24 text-center font-mono text-3xl leading-none`}
                style={{ color: k ? COL : ROW }}
                placeholder="0"
                value={n.payoffs[k]}
                onChange={(e) => {
                  const payoffs = [...n.payoffs] as [string, string];
                  payoffs[k] = e.target.value;
                  onChange(updateNode(draft, n.id, { payoffs }));
                }}
              />
            ))}
            </div>
          )}
        </div>
        {err && <p className="text-base leading-snug text-red">{err}</p>}
        {n.kind !== 'terminal' && (
          <button className="btn-text" disabled={full} onClick={() => onChange(addChild(draft, n.id))}>
            + ADD {n.kind === 'chance' ? 'OUTCOME' : 'ACTION'}
          </button>
        )}
      </div>
      {n.kind !== 'terminal' && (
        <div className="mt-3 space-y-3">
          {n.children.map((c, i) => (
            <NodeCard
              key={c.node.id}
              ctx={ctx}
              n={c.node}
              depth={depth + 1}
              via={
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="font-pixel text-xs text-ink-3">{n.kind === 'chance' ? 'IF' : 'ACTION'}</span>
                  <input aria-label="Action name" className={`${field} w-40`} value={c.action} onChange={(e) => onChange(updateChild(draft, n.id, i, { action: e.target.value }))} />
                  {n.kind === 'chance' && (
                    <>
                      <span className="font-pixel text-xs text-ink-3">PROB</span>
                      <input aria-label="Probability" className={`${field} w-24 text-center font-mono text-2xl leading-none text-gold`} value={c.prob} onChange={(e) => onChange(updateChild(draft, n.id, i, { prob: e.target.value }))} />
                    </>
                  )}
                  <button className="btn-text text-red" onClick={() => onChange(removeChild(draft, n.id, i))} aria-label={`Delete action ${c.action} and everything below it`}>
                    DELETE
                  </button>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function TreeEditor({ draft, onChange, errors, nodeCount }: { draft: TreeDraft; onChange: (d: TreeDraft) => void; errors: Record<string, string>; nodeCount: number }) {
  const full = nodeCount >= MAX_NODES;
  return (
    <div className="space-y-3">
      <NodeCard n={draft.root} depth={0} ctx={{ draft, onChange, errors, full }} />
      <p className="text-base text-ink-3">
        {nodeCount} of {MAX_NODES} nodes. Deleting an action removes everything below it.
      </p>
    </div>
  );
}

/** "Incumbent: High demand"; just the player when the label is empty or repeats their name. */
function caption(draft: TreeDraft, n: DraftNode): string {
  const who = draft.players[n.player - 1] || `Player ${n.player}`;
  const label = n.label.trim();
  return label && label !== who ? `${who}: ${label}` : who;
}

/** Draft → the arcade's GameTree format, so the drawing updates live even before the numbers are valid. */
export function drawable(draft: TreeDraft): DrawNode {
  const conv = (n: DraftNode): DrawNode =>
    n.kind === 'terminal'
      ? { id: n.id, kind: 'terminal', payoff: [n.payoffs[0].trim() || '?', n.payoffs[1].trim() || '?'] }
      : {
          id: n.id,
          kind: n.kind,
          player: n.kind === 'decision' ? caption(draft, n) : undefined,
          children: n.children.map((c, i) => ({ id: `${n.id}:${i}`, label: c.action || '?', prob: n.kind === 'chance' ? c.prob : undefined, to: conv(c.node) })),
        };
  return conv(draft.root);
}

export function playerColors(draft: TreeDraft): Record<string, string> {
  const colors: Record<string, string> = {};
  const go = (n: DraftNode) => {
    if (n.kind === 'decision') colors[caption(draft, n)] = n.player === 1 ? ROW : COL;
    n.children.forEach((c) => go(c.node));
  };
  go(draft.root);
  return colors;
}
