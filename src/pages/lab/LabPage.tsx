import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { analyzeNormal, draftFromPreset, parseDraft, type Analysis, type NormalDraft } from '../../engine/lab/analyze';
import { presetById } from '../../engine/lab/presets';
import type { Game } from '../../engine/lab/normalForm';
import { latexReport } from '../../engine/lab/latex';
import { decodeShare, shareHref } from '../../engine/lab/share';
import { CopyButton, Note } from './bits';
import { ExtensiveTab } from './ExtensiveTab';
import { NormalEditor } from './NormalEditor';
import { NormalSolution } from './NormalSolution';

const START_PRESET = 'pd';

/** The Game Lab: type in any two-player game and get the full, exact, step-by-step solution. */
export default function LabPage() {
  // A share link (/lab?g=...) opens that exact game, already solved. Read once, when the page opens.
  const [params] = useSearchParams();
  const [shared] = useState(() => decodeShare(params.get('g')));
  const badLink = params.has('g') && shared === null;
  const [draft, setDraft] = useState<NormalDraft>(() => (shared?.kind === 'normal' ? shared.draft : draftFromPreset(presetById(START_PRESET)!)));
  const [presetId, setPresetId] = useState(shared?.kind === 'normal' ? 'custom' : START_PRESET);
  const [attempted, setAttempted] = useState(false);
  const [solved, setSolved] = useState<{ analysis: Analysis; key: string; players: [string, string] } | null>(null);
  const solutionRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'normal' | 'tree'>(shared?.kind === 'tree' ? 'tree' : 'normal');
  const [pendingSolve, setPendingSolve] = useState<false | 'scroll' | 'quiet'>(shared?.kind === 'normal' ? 'quiet' : false);

  useEffect(() => {
    document.title = 'Game Lab · Game Theory Arcade';
  }, []);

  const parsed = useMemo(() => parseDraft(draft), [draft]);
  const draftKey = JSON.stringify(draft);
  const stale = solved !== null && solved.key !== draftKey;
  // While typing, flag only boxes that are not numbers; flag empty ones once Solve has been pressed.
  const cellErrors = parsed.ok ? {} : Object.fromEntries(Object.entries(parsed.cellErrors).filter(([, msg]) => attempted || msg !== 'Empty'));

  // "Open in the normal-form tab" from a tree: load the converted game, switch tab, solve.
  const openNormal = (g: Game, players: [string, string]) => {
    setDraft({ players, rows: [...g.rowNames], cols: [...g.colNames], cells: g.payoffs.map((row) => row.map(([a, b]) => [a.toString(), b.toString()] as [string, string])) });
    setPresetId('custom');
    setTab('normal');
    setPendingSolve('scroll');
  };
  useEffect(() => {
    if (!pendingSolve) return;
    setPendingSolve(false);
    solve(pendingSolve === 'scroll');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSolve]);

  const solve = (scroll = true) => {
    setAttempted(true);
    if (!parsed.ok) return;
    setSolved({ analysis: analyzeNormal(parsed.game), key: draftKey, players: [draft.players[0].trim() || 'Row', draft.players[1].trim() || 'Column'] });
    if (scroll) requestAnimationFrame(() => solutionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-24 pt-8 sm:px-8">
        <header className="space-y-4">
          <Link to="/" className="btn-text">
            ◀ ARCADE
          </Link>
          <h1 className="text-3xl text-gold sm:text-5xl">GAME LAB</h1>
          <p className="max-w-3xl text-2xl leading-snug text-ink-2">
            Type in any two-player game, as a payoff matrix or as a game tree. The Lab finds every Nash equilibrium, pure and mixed, as exact fractions, and shows the
            working: best responses, dominance, Pareto efficiency, security levels and backward induction.
          </p>
        </header>

        {badLink && <Note tone="warn">That share link is broken or cut short, so the Lab opened with its usual example. Ask for the link again, copied in full.</Note>}
        {shared && (
          <Note>
            Opened from a link: this is the game that was shared{shared.kind === 'tree' ? ' (a game tree)' : ''}, already solved. Change anything you like; the link itself stays as it was.
          </Note>
        )}

        <div role="tablist" aria-label="Kind of game" className="flex flex-wrap gap-4">
          {(
            [
              ['normal', 'NORMAL FORM', 'Simultaneous moves: a payoff matrix'],
              ['tree', 'EXTENSIVE FORM', 'Sequential moves: a game tree'],
            ] as const
          ).map(([id, label, sub]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`border-4 border-black px-4 py-3 text-left shadow-hard-sm focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold ${tab === id ? 'bg-gold text-black' : 'bg-panel text-ink hover:bg-panel2'}`}
            >
              <span className="block font-pixel text-sm">{label}</span>
              <span className={`block text-base ${tab === id ? 'text-black' : 'text-ink-3'}`}>{sub}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" hidden={tab !== 'normal'} className="space-y-8">
          <section className="panel space-y-6 p-4 sm:p-6" aria-label="Game editor">
            <h2 className="text-sm text-ink-2">NORMAL FORM · SIMULTANEOUS MOVES</h2>
            <NormalEditor
              draft={draft}
              onChange={(d) => {
                setDraft(d);
                if (presetId !== 'custom' && presetId !== 'blank' && JSON.stringify(d) !== JSON.stringify(draftFromPreset(presetById(presetId)!))) setPresetId('custom');
              }}
              cellErrors={cellErrors}
              presetId={presetId}
              onPreset={(id) => {
                setPresetId(id);
                setAttempted(false);
              }}
            />
            {attempted && !parsed.ok && <Note tone="error">{parsed.message}</Note>}
            <div className="flex flex-wrap items-center gap-4">
              <button className="btn-primary" onClick={() => solve()}>
                SOLVE ▶
              </button>
              <CopyButton label="COPY SHARE LINK" text={() => window.location.origin + shareHref({ kind: 'normal', draft })} />
              <CopyButton
                label="COPY AS LATEX"
                disabled={!solved || stale}
                text={() => (solved ? latexReport(solved.analysis.game, solved.players, solved.analysis.mixed.result.equilibria) : '')}
              />
              {stale && <span className="text-lg text-gold">The game has changed since the last solve. Press Solve again.</span>}
            </div>
          </section>

          <div ref={solutionRef} className="reveal">
            {solved && (
              <div className={stale ? 'opacity-50' : undefined}>
                <NormalSolution key={solved.key} a={solved.analysis} players={solved.players} />
              </div>
            )}
          </div>
        </div>

        <div role="tabpanel" hidden={tab !== 'tree'}>
          <ExtensiveTab onOpenNormal={openNormal} initial={shared?.kind === 'tree' ? shared.draft : undefined} />
        </div>
      </div>
    </div>
  );
}
