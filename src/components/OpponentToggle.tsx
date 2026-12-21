import type { Opponent } from '../state/learners';

const LINES: Record<Opponent, string> = {
  textbook: 'plays the equilibrium and never adapts.',
  learner: 'watches you and adapts every round.',
};

/**
 * TEXTBOOK | LEARNER, styled like the games' other mode toggles. It can only change before round 1
 * of a series; `unavailable` replaces it with one line saying why the Learner is not offered.
 */
export function OpponentToggle({ value, onChange, locked, unavailable }: { value: Opponent; onChange: (o: Opponent) => void; locked: boolean; unavailable?: string }) {
  if (unavailable) return <p className="text-lg text-ink-3">Opponent: Textbook only. {unavailable}</p>;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Opponent">
        <span className="label mr-2">OPPONENT</span>
        {(
          [
            ['textbook', 'TEXTBOOK'],
            ['learner', 'LEARNER'],
          ] as const
        ).map(([o, l]) => (
          <button key={o} className={`btn-ghost ${value === o ? '!border-gold !text-gold' : ''}`} aria-pressed={value === o} disabled={locked && value !== o} onClick={() => !locked && onChange(o)}>
            {l}
          </button>
        ))}
      </div>
      <p className="text-lg text-ink-3">
        {value === 'textbook' ? 'Textbook' : 'Learner'}: {LINES[value]}
        {locked ? ' Start a new game to switch.' : ''}
      </p>
    </div>
  );
}
