import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyzeNormal, draftFromPreset, parseDraft, type Analysis, type NormalDraft } from '../../engine/lab/analyze';
import { presetById } from '../../engine/lab/presets';
import { Note } from './bits';
import { NormalEditor } from './NormalEditor';
import { NormalSolution } from './NormalSolution';

const START_PRESET = 'pd';

/** The Game Lab: type in any two-player game and get the full, exact, step-by-step solution. */
export default function LabPage() {
  const [draft, setDraft] = useState<NormalDraft>(() => draftFromPreset(presetById(START_PRESET)!));
  const [presetId, setPresetId] = useState(START_PRESET);
  const [attempted, setAttempted] = useState(false);
  const [solved, setSolved] = useState<{ analysis: Analysis; key: string; players: [string, string] } | null>(null);
  const solutionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = 'Game Lab · Game Theory Arcade';
  }, []);

  const parsed = useMemo(() => parseDraft(draft), [draft]);
  const draftKey = JSON.stringify(draft);
  const stale = solved !== null && solved.key !== draftKey;
  // While typing, flag only boxes that are not numbers; flag empty ones once Solve has been pressed.
  const cellErrors = parsed.ok ? {} : Object.fromEntries(Object.entries(parsed.cellErrors).filter(([, msg]) => attempted || msg !== 'Empty'));

  const solve = () => {
    setAttempted(true);
    if (!parsed.ok) return;
    setSolved({ analysis: analyzeNormal(parsed.game), key: draftKey, players: [draft.players[0].trim() || 'Row', draft.players[1].trim() || 'Column'] });
    requestAnimationFrame(() => solutionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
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
            Type in any two-player game. The Lab finds every Nash equilibrium, pure and mixed, as exact fractions, and shows the working: best responses, dominance, Pareto
            efficiency and security levels.
          </p>
        </header>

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
            <button className="btn-primary" onClick={solve}>
              SOLVE ▶
            </button>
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
    </div>
  );
}
