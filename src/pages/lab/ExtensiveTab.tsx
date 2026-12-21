import { useEffect, useMemo, useRef, useState } from 'react';
import { GameTree } from '../../components/GameTree';
import { backwardInduction, edgeId, friendly, spneCells, toNormalForm, walk, type BackwardInduction, type NormalFormOf, type Tree } from '../../engine/lab/extensiveForm';
import { countNodes, draftLeaf, parseTreeDraft, toDraft, type TreeDraft } from '../../engine/lab/extDraft';
import { MAX_STRATS } from '../../engine/lab/analyze';
import { pureNash, type Game } from '../../engine/lab/normalForm';
import { TREE_PRESETS, treePresetById } from '../../engine/lab/treePresets';
import { COL, CopyButton, Note, Panel, ROW, Steps } from './bits';
import { latexTreeReport } from '../../engine/lab/latex';
import { shareHref } from '../../engine/lab/share';
import { LabMatrix } from './LabMatrix';
import { TreeEditor, drawable, playerColors } from './TreeEditor';

const START = 'entry';
const STEP_MS = 1400;
/** The tree's smallest text is 17 units; 0.72× keeps it at 12px or more. 1.15× stops tall trees growing huge. */
const TREE_SCALE: [number, number] = [0.72, 1.15];
/** bg-deep, the drawing's canvas colour (label backdrops match it). */
const CANVAS = '#151233';

const blankTree = (): TreeDraft => ({
  players: ['Player 1', 'Player 2'],
  root: { id: `root${Date.now().toString(36)}`, kind: 'decision', player: 1, label: '', payoffs: ['', ''], children: [
    { action: 'Left', prob: '', node: draftLeaf() },
    { action: 'Right', prob: '', node: draftLeaf() },
  ] },
});

type Solved = { tree: Tree; bi: BackwardInduction; key: string; nf: NormalFormOf | null; nfError: string | null };

/** Sequential games: build a tree, then watch backward induction solve it from the leaves up. */
export function ExtensiveTab({ onOpenNormal, initial }: { onOpenNormal: (g: Game, players: [string, string]) => void; initial?: TreeDraft }) {
  const [draft, setDraft] = useState<TreeDraft>(() => initial ?? toDraft(treePresetById(START)!.build()));
  const [presetId, setPresetId] = useState(initial ? 'custom' : START);
  const [attempted, setAttempted] = useState(false);
  const [solved, setSolved] = useState<Solved | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const parsed = useMemo(() => parseTreeDraft(draft), [draft]);
  const key = JSON.stringify(draft);
  const stale = solved !== null && solved.key !== key;
  const nodeCount = countNodes(draft);
  const preset = treePresetById(presetId);

  const total = solved?.bi.steps.length ?? 0;
  useEffect(() => {
    if (!playing) return;
    if (step >= total) return setPlaying(false);
    const t = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, total]);

  // A shared link opens already solved.
  useEffect(() => {
    if (initial) solve(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const solve = (scroll = true) => {
    setAttempted(true);
    if (!parsed.ok) return;
    const tree = parsed.tree;
    const bi = backwardInduction(tree);
    let nf: NormalFormOf | null = null;
    let nfError: string | null = null;
    try {
      nf = toNormalForm(tree);
    } catch (e) {
      nfError = e instanceof Error ? e.message : String(e);
    }
    setSolved({ tree, bi, key, nf, nfError });
    setStep(0);
    setPlaying(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (scroll) requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  // What the drawing shows at this point of the animation.
  const view = useMemo(() => {
    const values: Record<string, string> = {};
    const pruned = new Set<string>();
    const chosen = new Set<string>();
    if (!solved || stale) return { values, pruned, chosen, path: new Set<string>() };
    const { bi, tree } = solved;
    const byId = new Map(walk(tree.root).map((x) => [x.node.id, x.node]));
    for (const s of bi.steps.slice(0, step)) {
      const [a, b] = bi.values[s.nodeId];
      values[s.nodeId] = `(${friendly(a)}, ${friendly(b)})`;
      const n = byId.get(s.nodeId);
      if (n?.kind === 'decision') n.children.forEach((_, i) => (bi.choices[n.id].includes(i) ? chosen : pruned).add(edgeId(n.id, i)));
    }
    return { values, pruned, chosen, path: step >= bi.steps.length ? new Set(bi.path) : new Set<string>() };
  }, [solved, stale, step]);

  const errors = parsed.ok ? {} : attempted ? parsed.errors : Object.fromEntries(Object.entries(parsed.errors).filter(([, m]) => !m.startsWith('Type ')));

  return (
    <div className="space-y-8">
      <section className="panel space-y-6 p-4 sm:p-6" aria-label="Tree editor">
        <h2 className="text-sm text-ink-2">EXTENSIVE FORM · SEQUENTIAL MOVES</h2>
        <Note>Perfect information only: every player sees all earlier moves. Information sets (hidden moves) are not supported yet.</Note>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block md:col-span-1">
            <span className="label">PRESET</span>
            <select
              className="mt-2 block w-full border-4 border-black bg-panel2 px-3 py-2 text-lg text-ink focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold"
              value={presetId}
              onChange={(e) => {
                const id = e.target.value;
                setPresetId(id);
                setAttempted(false);
                if (id === 'blank') setDraft(blankTree());
                else {
                  const p = treePresetById(id);
                  if (p) setDraft(toDraft(p.build()));
                }
              }}
            >
              <option value="custom">Your own tree</option>
              <option value="blank">Blank tree</option>
              {TREE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {preset && <span className="mt-2 block text-base text-ink-3">{preset.blurb}</span>}
          </label>
          {([0, 1] as const).map((k) => (
            <label key={k} className="block">
              <span className="label" style={{ color: k ? COL : ROW }}>
                PLAYER {k + 1}
              </span>
              <input
                className="mt-2 w-full border-4 border-black bg-panel2 px-2 py-1 text-lg font-bold text-ink focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold"
                value={draft.players[k]}
                onChange={(e) => {
                  const players = [...draft.players] as [string, string];
                  players[k] = e.target.value;
                  setDraft({ ...draft, players });
                  setPresetId('custom');
                }}
              />
            </label>
          ))}
        </div>

        {/* The drawing takes the full panel width above the editor, so its text stays readable (at least 12px). */}
        <div className="space-y-6">
          <div className="overflow-x-auto border-4 border-black bg-deep p-2">
            <GameTree
              root={drawable(draft)}
              playerColors={playerColors(draft)}
              values={view.values}
              pruned={view.pruned}
              chosen={view.chosen}
              highlightPath={view.path}
              scaleRange={TREE_SCALE}
              labelBackdrop={CANVAS}
            />
          </div>
          <div className="max-h-[48rem] overflow-y-auto pr-1">
            <TreeEditor
              draft={draft}
              errors={errors}
              nodeCount={nodeCount}
              onChange={(d) => {
                setDraft(d);
                setPresetId('custom');
              }}
            />
          </div>
        </div>
        {attempted && !parsed.ok && <Note tone="error">{parsed.message}</Note>}
        <div className="flex flex-wrap items-center gap-4">
          <button className="btn-primary" onClick={() => solve()}>
            SOLVE BY BACKWARD INDUCTION ▶
          </button>
          <CopyButton label="COPY SHARE LINK" text={() => window.location.origin + shareHref({ kind: 'tree', draft })} />
          {stale && <span className="text-lg text-gold">The tree has changed since the last solve. Press Solve again.</span>}
        </div>
      </section>

      <div ref={resultRef} className="reveal">
        {solved && !stale && (
          <div className="space-y-6">
            <Panel n={1} title="Backward induction, step by step">
              <div className="flex flex-wrap items-center gap-4">
                <button className="btn-ghost" disabled={step === 0} onClick={() => (setPlaying(false), setStep((s) => Math.max(0, s - 1)))}>
                  ◀ BACK
                </button>
                <button className="btn-primary" disabled={step >= total} onClick={() => (setPlaying(false), setStep((s) => Math.min(total, s + 1)))}>
                  {step >= total ? 'SOLVED' : 'NEXT NODE ▶'}
                </button>
                <button className="btn-ghost" onClick={() => (step >= total ? (setStep(0), setPlaying(true)) : setPlaying((p) => !p))}>
                  {playing ? 'PAUSE' : step >= total ? 'REPLAY' : 'PLAY'}
                </button>
                <button className="btn-text" onClick={() => (setPlaying(false), setStep(total))}>
                  SHOW ALL
                </button>
                <span className="font-pixel text-xs text-ink-3">
                  {step}/{total}
                </span>
              </div>
              <p className="text-base text-ink-3">The tree above fills in as you step: each node gets its value, unchosen actions are crossed out, and the equilibrium path lights up at the end.</p>
              <ol className="space-y-2 text-lg leading-snug">
                {solved.bi.steps.map((s, i) => (
                  <li key={i} className={`flex gap-3 ${i < step ? 'text-ink-2' : 'text-ink-3 opacity-40'}`}>
                    <span className={`mt-2 h-3 w-3 shrink-0 ${i === step - 1 ? 'bg-gold' : 'bg-ink-3'}`} aria-hidden />
                    <span>{s.text}</span>
                  </li>
                ))}
              </ol>
            </Panel>

            <Panel n={2} title="Subgame-perfect equilibria">
              <SpneList tree={solved.tree} bi={solved.bi} />
            </Panel>

            <Panel n={3} title="Normal form (strategic form)" defaultOpen={false}>
              {solved.nfError && <Note tone="warn">{solved.nfError}</Note>}
              {solved.nf && <NormalView tree={solved.tree} bi={solved.bi} nf={solved.nf} onOpenNormal={onOpenNormal} />}
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}

function SpneList({ tree, bi }: { tree: Tree; bi: BackwardInduction }) {
  const decisions = walk(tree.root).map((x) => x.node).filter((n) => n.kind === 'decision');
  return (
    <div className="space-y-4">
      <p className="text-2xl leading-snug text-ink">
        {bi.spnes.length === 1 ? 'One subgame-perfect equilibrium' : `${bi.spnes.length} subgame-perfect equilibria (a player is indifferent somewhere)`}.
      </p>
      {bi.spnes.map((s, i) => (
        <div key={i} className="border-4 border-black bg-deep p-4">
          <div className="font-pixel text-xs text-gold">SPNE {i + 1}</div>
          <ul className="mt-2 space-y-1 text-lg">
            {decisions.map((n) =>
              n.kind === 'decision' ? (
                <li key={n.id}>
                  <span style={{ color: n.player === 1 ? ROW : COL }}>{tree.players[n.player - 1]}</span>
                  {n.label ? ` at ${n.label}` : ''}: <b>{n.children[s.plan[n.id]].action}</b>
                </li>
              ) : null,
            )}
          </ul>
          <p className="mt-2 text-lg text-ink-2">
            Expected payoffs: <span className="font-mono text-3xl leading-none">({friendly(s.value[0])}, {friendly(s.value[1])})</span>
          </p>
        </div>
      ))}
      <p className="text-base text-ink-3">A plan lists a move at every node, even ones never reached: what a player would do there is what makes threats credible or not.</p>
    </div>
  );
}

function NormalView({ tree, bi, nf, onOpenNormal }: { tree: Tree; bi: BackwardInduction; nf: NormalFormOf; onOpenNormal: (g: Game, players: [string, string]) => void }) {
  const ne = pureNash(nf.game).result;
  const sp = spneCells(tree, nf, bi.spnes);
  const notSp = ne.filter((c) => !sp.some((x) => x.r === c.r && x.c === c.c));
  const fits = nf.game.rowNames.length <= MAX_STRATS && nf.game.colNames.length <= MAX_STRATS;
  const cell = (c: { r: number; c: number }) => `(${nf.game.rowNames[c.r]}, ${nf.game.colNames[c.c]})`;
  return (
    <div className="space-y-4">
      {nf.legend.filter(Boolean).map((l) => (
        <p key={l} className="text-lg text-ink-2">
          {l}
        </p>
      ))}
      <LabMatrix game={nf.game} players={tree.players} nash={ne} caption="Gold frames: the pure Nash equilibria of the strategic form." />
      <Steps
        steps={[
          { text: `Subgame perfect: ${sp.map(cell).join('; ')}.` },
          ...(notSp.length
            ? [{ text: `Nash but not subgame perfect: ${notSp.map(cell).join('; ')}. These rely on a threat the player would not actually carry out if the moment came: backward induction rules them out.` }]
            : [{ text: 'Every pure Nash equilibrium here is also subgame perfect.' }]),
        ]}
      />
      <div className="flex flex-wrap items-center gap-4">
        <CopyButton label="COPY AS LATEX" text={() => latexTreeReport(nf.game, tree.players, sp)} />
      </div>
      {fits ? (
        <button className="btn-ghost" onClick={() => onOpenNormal(nf.game, tree.players)}>
          OPEN IN THE NORMAL-FORM TAB ▶
        </button>
      ) : (
        <p className="text-base text-ink-3">
          This strategic form is {nf.game.rowNames.length} × {nf.game.colNames.length}, larger than the normal-form editor’s {MAX_STRATS} × {MAX_STRATS}, so it is shown here only.
        </p>
      )}
    </div>
  );
}
