import { BlockMath } from 'react-katex';
import { FitWidth } from './FitWidth';
import { Panel } from './comic';
import { LEARN as CHICKEN } from '../engine/learn/chicken';
import { LEARN as AD, TYPES } from '../engine/learn/advertising';
import { LEARN as ULT } from '../engine/learn/ultimatum';
import { LEARN as ATT } from '../engine/learn/attrition';
import { leafPayoff } from '../engine/startup';
import { ROUNDS } from '../engine/advertising';
import { useLearnerSlot } from '../state/learners';
import type { GameId } from '../state/results';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const rupee = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** The startup's entry rule, written from the engine's payoffs: p(A_H + (F_H − A_H)f) + (1 − p)(A_L + (F_L − A_L)f) > 0. */
function entryRuleTex() {
  const term = (d: 'High' | 'Low') => {
    const a = leafPayoff(d, 'Accommodate', false)[0];
    const s = leafPayoff(d, 'Fight', false)[0] - a;
    return `${a} ${s < 0 ? '-' : '+'} ${Math.abs(s)}\\hat f`;
  };
  return `\\text{Enter iff } p\\,(${term('High')}) + (1-p)\\,(${term('Low')}) > 0`;
}

type Card = { tex: string; lines: string[]; last: (v: number) => string };

function card(game: GameId): Card {
  switch (game) {
    case 'chicken':
      return {
        tex: `b = \\frac{${CHICKEN.w0}\\,b_0 + \\sum_i ${CHICKEN.gamma}^{\\,n-i} x_i}{${CHICKEN.w0} + \\sum_i ${CHICKEN.gamma}^{\\,n-i}}, \\qquad P(\\text{straight}) = \\frac{1}{1 + e^{-${CHICKEN.beta}(U_D - U_S)}}`,
        lines: [
          'It counted how often you went straight, with recent rounds counting most, and went straight itself only when that paid better against the driver it thought you were.',
          'Going straight early taught it you’re reckless, so it swerved: commitment through reputation.',
        ],
        last: (v) => `It finished believing you go straight ${pct(v)} of the time.`,
      };
    case 'advertising':
      return {
        tex: `P(k \\mid \\text{history}) \\;\\propto\\; P(k)\\prod_{t} P(\\text{your move}_t \\mid k)`,
        lines: [
          `It kept a probability for each of the ${TYPES.length} library strategies, updated them by Bayes’ rule every week, and planned ${AD.horizon} weeks ahead against that mix. Against a cooperative class it saved, then advertised in week ${ROUNDS}: with no future left, defecting costs nothing.`,
          'It never tested whether you were a pushover, because one test against a Grim Trigger costs 18 weeks of peace.',
        ],
        last: (v) => `By the end it was ${pct(v)} sure of its top guess for your strategy.`,
      };
    case 'ultimatum':
      return {
        tex: `\\text{accept at } x \\Rightarrow m \\le x, \\qquad \\text{reject at } x \\Rightarrow m > x \\qquad (\\text{tremble } \\varepsilon = ${ULT.epsilon})`,
        lines: [
          'Each answer told it only a bound on your minimum m, never the number itself. Each round it drew a guess from its belief and offered exactly that, so it kept probing near the edge.',
          'A tough Responder trains a repeated proposer to offer more. In the one-shot game, that toughness is an empty threat.',
        ],
        last: (v) => `Its final best guess at your minimum: ${rupee(v)}.`,
      };
    case 'attrition':
      return {
        tex: `\\hat h = \\frac{a}{a+b}: \\quad \\text{wait if } \\hat h > ${ATT.soft}\\,h^*(t), \\quad \\text{give in if } \\hat h < ${ATT.tough}\\,h^*(t), \\quad \\text{else mix at } h^*(t)`,
        lines: [
          'At its starting belief it plays the textbook. Give in fast once and it waits you out: leaving the equilibrium is exploitable.',
          'Its data are censored: once it gives in, it never sees how much longer you would have held out, so a class that would have waited for ever looks the same as one about to crack.',
        ],
        last: (v) => `It finished thinking you give in ${pct(v)} of minutes.`,
      };
    case 'startup':
      return {
        tex: entryRuleTex(),
        lines: [
          'This is the chain-store paradox (Selten 1978): backward induction says the incumbent should never fight, yet fighting early can pay, because the founder learns from it. That is reputation, as in Kreps and Wilson (1982).',
          'It learns only when it enters. Once it stays out it never finds out you were bluffing.',
        ],
        last: (v) => `It finished believing you fight ${pct(v)} of the time.`,
      };
  }
}

/** Debrief card: what the Learner did. Shown only if the class played the Learner in this game this session. */
export function LearnerDebrief({ game }: { game: GameId }) {
  const slot = useLearnerSlot(game);
  if (!slot.played) return null;
  const c = card(game);
  const last = slot.trail?.length ? slot.trail[slot.trail.length - 1] : undefined;
  return (
    <Panel className="mt-6 space-y-4 p-6">
      <span className="label">WHAT THE LEARNER DID</span>
      <div className="page overflow-hidden px-4 py-2">
        <FitWidth>
          <BlockMath math={c.tex} />
        </FitWidth>
      </div>
      <div className="space-y-3 text-xl">
        {c.lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {last !== undefined && <p className="text-ink-2">{c.last(last)}</p>}
      </div>
    </Panel>
  );
}
