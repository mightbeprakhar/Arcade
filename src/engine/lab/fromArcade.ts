import { ATTRITION } from '../attrition';
import { OFFERS, outcome } from '../ultimatum';
import { draftFromPreset, type NormalDraft } from './analyze';
import { toDraft } from './extDraft';
import { decide, term, type Tree } from './extensiveForm';
import { presetById } from './presets';
import { shareHref, type Shared } from './share';
import { entryTree } from './treePresets';
import { Fraction } from './fraction';

/*
 * "Open in Game Lab" from each arcade game: the game's own payoffs, read from its engine,
 * turned into a Lab link. Nothing here is retyped.
 */

const normal = (id: string): Shared => ({ kind: 'normal', draft: draftFromPreset(presetById(id)!) });

/** The full Ultimatum game: every offer in ₹1,000 steps, then Accept or Reject. */
export function ultimatumTree(): Tree {
  return {
    players: ['Proposer', 'Responder'],
    root: decide(
      'root',
      1,
      'Offer',
      OFFERS.map((x) => {
        const [pa, ra] = outcome(x, true);
        const [pr, rr] = outcome(x, false);
        return [`Offer ${x}`, decide(`r${x}`, 2, `Offer ${x}`, [['Accept', term(`a${x}`, pa, ra)], ['Reject', term(`x${x}`, pr, rr)]])];
      }),
    ),
  };
}

/**
 * One minute of the trash standoff as a 2 × 2 game. If the other concedes you win V; if you concede
 * you get 0 (conceding together: you both go, 0 each); if both wait, each pays c for the minute and
 * the standoff goes on (worth 0 in equilibrium, because waiting burns the whole prize).
 * Mixed equilibrium: concede with probability c / (V + c) = 1/11 per minute, close to the game's λ = c/V = 0.1.
 */
export function attritionDraft(V = ATTRITION.V, c = ATTRITION.c): NormalDraft {
  const s = (x: number) => String(x);
  return {
    players: ['Roommate A', 'Roommate B'],
    rows: ['Concede', 'Wait'],
    cols: ['Concede', 'Wait'],
    cells: [
      [[s(0), s(0)], [s(0), s(V)]],
      [[s(V), s(0)], [s(-c), s(-c)]],
    ],
  };
}

export const labLinks = {
  chicken: (asymmetric: boolean) => shareHref(normal(asymmetric ? 'truck' : 'chicken')),
  advertising: () => shareHref(normal('pd')),
  ultimatum: () => shareHref({ kind: 'tree', draft: toDraft(ultimatumTree()) }),
  startup: (p: number, credible: boolean) => shareHref({ kind: 'tree', draft: toDraft(entryTree(p, credible)) }),
  attrition: () => shareHref({ kind: 'normal', draft: attritionDraft() }),
};

/** The line under the attrition game's Lab link, with its numbers worked out here rather than typed into the UI. */
export function attritionLabNote(V = ATTRITION.V, c = ATTRITION.c): string {
  return `One minute of the standoff as a 2 × 2 game in the Lab: concede with probability c/(V + c) = ${Fraction.of(c, V + c).toDisplay()} per minute, close to λ = c/V = ${c / V}, and the prize is burnt in full.`;
}
