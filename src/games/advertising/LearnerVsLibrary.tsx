import { useState } from 'react';
import { Panel } from '../../components/comic';
import { rupeeK } from '../../components/ui';
import { ROUNDS } from '../../engine/advertising';
import { learnerVsLibrary, type LibraryRow } from '../../engine/learn/advertising';

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The Learner plays a 20-week season against each library strategy (seeded, so the table is the same every time). */
export function LearnerVsLibraryCard() {
  const [rows, setRows] = useState<LibraryRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    // Let the button repaint first: the seven seasons take a few hundred milliseconds.
    setTimeout(() => {
      setRows(learnerVsLibrary());
      setBusy(false);
    }, 30);
  };
  return (
    <Panel className="mt-8 space-y-4 p-4 sm:p-6">
      <div className="font-pixel text-xs text-gold">THE LEARNER VS THE LIBRARY</div>
      <h3 className="text-2xl">Who does the Learner think it is playing?</h3>
      <p className="max-w-3xl text-xl text-ink-2">
        The Learner plays {ROUNDS} weeks against each strategy in the tournament. Every week it updates which strategy it thinks it faces, then looks up to 10 weeks ahead.
      </p>
      {!rows ? (
        <button className="btn-primary" onClick={run} disabled={busy}>
          {busy ? 'RUNNING…' : 'RUN THE SEVEN SEASONS ▶'}
        </button>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-lg">
              <thead>
                <tr className="font-pixel text-xs text-ink-3">
                  <th className="border-b-2 border-panel2 py-2 pr-4">RIVAL</th>
                  <th className="border-b-2 border-panel2 py-2 pr-4">WHAT IT ENDED UP BELIEVING</th>
                  <th className="border-b-2 border-panel2 py-2 pr-4 text-right">LEARNER</th>
                  <th className="border-b-2 border-panel2 py-2 pr-4 text-right">RIVAL</th>
                  <th className="border-b-2 border-panel2 py-2 text-right">FIRST AD</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="border-b border-panel2 py-2 pr-4 text-ink">{r.name}</td>
                    <td className="border-b border-panel2 py-2 pr-4 text-ink-2">
                      {r.believes} <span className="font-mono text-2xl leading-none text-gold">{pct(r.believesP)}</span>
                      {r.believes.includes(' or ') ? ' each' : ''}
                    </td>
                    <td className="border-b border-panel2 py-2 pr-4 text-right font-mono text-2xl leading-none text-red">{rupeeK(r.learnerTotal)}</td>
                    <td className="border-b border-panel2 py-2 pr-4 text-right font-mono text-2xl leading-none text-blue">{rupeeK(r.rivalTotal)}</td>
                    <td className="border-b border-panel2 py-2 text-right font-mono text-2xl leading-none">{r.firstAd === null ? 'never' : `week ${r.firstAd}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-lg text-ink-2">
            Against the five strategies that start by saving it never finds out which one it faces: it never advertises to test them, because one test against Grim Trigger
            would cost the rest of the season. It saves until the last week, then advertises once, since nothing comes after week {ROUNDS}.
          </p>
        </>
      )}
    </Panel>
  );
}
