import { useEffect, useRef, useState } from 'react';
import { VotePanel } from '../../components/VotePanel';
import { NextStageButton } from '../../components/GameShell';
import { ActionWord, Narration, Panel } from '../../components/comic';
import { Slider, Toggle } from '../../components/ui';
import { ATTRITION, attritionPayoffs, concedeProbInMinute, cumulativeCost, hazard } from '../../engine/attrition';
import { MindPanel } from '../../components/MindPanel';
import { OpponentToggle } from '../../components/OpponentToggle';
import { newSeeds, stream, type Stream } from '../../engine/learn/common';
import { attCtx, attLearner, estimate, rememberAtt, type AttAction, type AttBelief } from '../../engine/learn/attrition';
import { startingBelief, useMemory } from '../../state/memory';
import { clearTrail, getLearnerSlot, saveBelief, setOpponent, useLearnerSlot, wipeBelief } from '../../state/learners';
import { Room } from './Room';
import type { AttState } from './AttritionGame';

export function AttPlay({ st }: { st: AttState }) {
  const { V, c } = ATTRITION;
  const g = st.escalating ? st.g : 0;
  const [minute, setMinute] = useState(st.round?.minute ?? 0);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const done = st.round !== null;
  const cost = cumulativeCost(minute, c, g);
  const pAI = concedeProbInMinute(minute, c, g);

  // The Learner: a roommate who watches every minute and remembers across standoffs (Textbook = as before).
  const slot = useLearnerSlot('attrition');
  useMemory('attrition'); // re-render when Remember past classes changes the starting belief
  const learner = slot.opponent === 'learner';
  const ctx = attCtx(minute, g, c, V);
  const belief = (slot.belief as AttBelief | undefined) ?? startingBelief('attrition', attLearner.prior(attCtx(0, g, c, V)), rememberAtt);
  const mind = useRef<Stream>(stream(newSeeds().mind));
  const [planned, setPlanned] = useState<{ key: string; action: AttAction; why: string } | null>(null);
  const [lastWhy, setLastWhy] = useState<string | null>(null);
  const planKey = `${minute}:${g}`;
  useEffect(() => {
    // Its move for this minute is fixed before the vote (the moves are simultaneous).
    if (learner && !done && planned?.key !== planKey) setPlanned({ key: planKey, ...attLearner.act(belief, ctx, mind.current.next) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learner, done, planKey, planned]);

  const decideLearner = (id: string) => {
    const plan = planned?.key === planKey ? planned : { key: planKey, ...attLearner.act(belief, ctx, mind.current.next) };
    const cur = (getLearnerSlot('attrition').belief as AttBelief | undefined) ?? startingBelief('attrition', attLearner.prior(attCtx(0, g, c, V)), rememberAtt);
    if (!getLearnerSlot('attrition').trail?.length) clearTrail('attrition', estimate(cur));
    const classConceded = id === 'concede';
    const next = attLearner.update(cur, { classConceded }, ctx);
    saveBelief('attrition', next, estimate(next));
    if (classConceded) {
      setLastWhy(`You gave in first, so its move did not matter. It had planned to ${plan.action === 'concede' ? 'give in' : 'wait'} this minute.`);
      st.setRound({ minute, classConceded: true, escalating: st.escalating, g: st.g });
      return;
    }
    setLastWhy(plan.why);
    if (plan.action === 'concede') st.setRound({ minute: minute + 1, classConceded: false, escalating: st.escalating, g: st.g });
    else setLastNote(['They’re not budging.', 'Still glaring.', 'The smell is getting worse.', 'They put headphones on.', 'A fly has moved in.'][minute % 5]);
    setMinute(minute + 1);
  };

  const decide = (id: string) => {
    if (learner) return decideLearner(id);
    if (id === 'concede') {
      st.setRound({ minute, classConceded: true, escalating: st.escalating, g: st.g });
      return;
    }
    // The class waits this minute; the roommate concedes with the equilibrium probability for this minute.
    if (Math.random() < pAI) {
      st.setRound({ minute: minute + 1, classConceded: false, escalating: st.escalating, g: st.g });
      setMinute(minute + 1);
    } else {
      setMinute(minute + 1);
      setLastNote(['They’re not budging.', 'Still glaring.', 'The smell is getting worse.', 'They put headphones on.', 'A fly has moved in.'][minute % 5]);
    }
  };

  const again = () => {
    st.setRound(null);
    setMinute(0);
    setLastNote(null);
    setPlanned(null);
    setLastWhy(null);
  };

  const trailMax = Math.max(0.2, ...(slot.trail ?? [0]));

  const res = st.round ? attritionPayoffs(st.round.minute, st.round.classConceded, V, c, st.round.escalating ? st.round.g : 0) : null;
  const maxCost = Math.max(V, cumulativeCost(Math.max(minute, 10), c, g));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <span className="chip text-gold">PLAY · ONE VOTE PER MINUTE</span>
        <div className="grid w-full max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
          <Toggle checked={st.escalating} onChange={(v) => minute === 0 && !done && st.setEscalating(v)} label="Trash piles up" sub="Cost per minute grows" />
          {st.escalating && <Slider label="Extra ₹/min each minute" value={st.g} min={1} max={10} step={1} onChange={(v) => minute === 0 && !done && st.setG(v)} format={(v) => `+${v}`} />}
        </div>
      </div>

      <OpponentToggle
        value={slot.opponent}
        locked={minute > 0 || done}
        onChange={(o) => {
          setOpponent('attrition', o);
          setPlanned(null);
          setLastWhy(null);
        }}
      />

      <Room minute={minute} moodA={done ? (st.round!.classConceded ? 'sad' : 'smug') : minute > 5 ? 'grim' : 'smug'} moodB={done ? (st.round!.classConceded ? 'smug' : 'sad') : minute > 5 ? 'grim' : 'smug'} costEach={cost} maxCost={maxCost} />

      {!done ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <VotePanel
            key={minute}
            title={`Minute ${minute + 1}: wait or concede?`}
            options={[
              { id: 'wait', label: 'Wait', sub: `Costs you ₹${(c + g * minute).toFixed(0)} this minute` },
              { id: 'concede', label: 'Concede', sub: 'Take the trash out now' },
            ]}
            onDecide={decide}
            lockLabel={`Lock minute ${minute + 1}`}
          />
          <div className="space-y-4">
            {lastNote && <Narration>{lastNote}</Narration>}
            <Narration current={false}>
              Each roommate values not going at ₹{V}. Waiting costs each of you ₹{c}
              {st.escalating ? ` plus ₹${st.g} more every minute` : ''} per minute. So far you have each burned ₹{Math.round(cost)}.
            </Narration>
            {learner ? (
              <p className="text-lg text-ink-3">
                Your roommate is the Learner: it watches every minute you wait or give in, and remembers you from one standoff to the next.
              </p>
            ) : (
            <p className="text-lg text-ink-3">
              Your roommate plays the equilibrium: they give in with probability {(pAI * 100).toFixed(1)}% this minute (hazard {(hazard(c + g * minute, V)).toFixed(2)} per minute).
            </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <Panel tone={st.round!.classConceded ? 'red' : 'teal'} className="p-6">
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div className="text-center">
                <div className="font-pixel text-xs">YOU (A)</div>
                <div className="font-mono text-6xl leading-none">₹{Math.round(res!.classPayoff)}</div>
              </div>
              <ActionWord text={st.round!.classConceded ? 'YOU CRACKED!' : 'THEY CRACKED!'} size={32} color={st.round!.classConceded ? '#ffcc4d' : '#fff4dc'} />
              <div className="text-center">
                <div className="font-pixel text-xs">ROOMMATE (B)</div>
                <div className="font-mono text-6xl leading-none">₹{Math.round(res!.aiPayoff)}</div>
              </div>
            </div>
          </Panel>
          <Narration>
            The standoff lasted {st.round!.minute} minute{st.round!.minute === 1 ? '' : 's'}. Together you burned ₹{Math.round(2 * cumulativeCost(st.round!.minute, c, st.round!.escalating ? st.round!.g : 0))} of misery
            fighting over a ₹{V} prize.
          </Narration>
          <div className="flex flex-wrap gap-4">
            <button className="btn-ghost" onClick={again}>
              ↺ PLAY AGAIN
            </button>
            <NextStageButton label="SOLVE IT" />
          </div>
        </div>
      )}
      {learner && (
        <MindPanel
          game="attrition"
          character="Your roommate"
          description={attLearner.describe(belief, done ? attCtx(0, g, c, V) : ctx)}
          why={lastWhy}
          nextWhy={planned?.key === planKey && !done ? `It will ${planned.action === 'concede' ? 'give in' : 'wait'} this minute.` : null}
          onWipe={() => {
            wipeBelief('attrition');
            setPlanned(null);
          }}
          trail={slot.trail}
          trailLabel="its estimate of your chance of giving in per minute"
          trailUnit="minute"
          trailDomain={[0, Math.ceil(trailMax * 10) / 10]}
          showChart={done}
        />
      )}
    </div>
  );
}
