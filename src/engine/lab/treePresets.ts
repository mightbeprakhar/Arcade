import { Fraction } from './fraction';
import { chance, decide, term, type Tree } from './extensiveForm';
import { STARTUP } from '../startup';

/*
 * Ready-made trees for the Lab. Startup Entry is built from the arcade's own numbers in startup.ts.
 */

/** The Startup Entry game (CLAUDE.md, game 5). With `credible`, Low-demand Fight pays the incumbent its reputation value. */
export function entryTree(p: Fraction | number | string = STARTUP.pHigh, credible = false): Tree {
  const P = Fraction.from(p);
  const pay = (x: readonly [number, number]) => [x[0], x[1]] as const;
  const lowFight = credible ? [STARTUP.Low.Fight[0], STARTUP.credibleLowFight] : pay(STARTUP.Low.Fight);
  return {
    players: ['Startup', 'Incumbent'],
    root: decide('root', 1, 'Startup', [
      [
        'Enter',
        chance('nature', 'Demand', [
          ['High', P, decide('high', 2, 'High demand', [['Accommodate', term('h-acc', ...pay(STARTUP.High.Accommodate))], ['Fight', term('h-fight', ...pay(STARTUP.High.Fight))]])],
          ['Low', Fraction.ONE.sub(P), decide('low', 2, 'Low demand', [['Accommodate', term('l-acc', ...pay(STARTUP.Low.Accommodate))], ['Fight', term('l-fight', lowFight[0], lowFight[1])]])],
        ]),
      ],
      ['Stay Out', term('out', ...pay(STARTUP.stayOut))],
    ]),
  };
}

/** Small Ultimatum: split ₹3,000, offers of 0, 1,000 or 2,000 to the Responder. */
export function smallUltimatumTree(): Tree {
  const pie = 3000;
  const offers = [0, 1000, 2000];
  return {
    players: ['Proposer', 'Responder'],
    root: decide('root', 1, 'Proposer', offers.map((x) => [`Offer ${x}`, decide(`r${x}`, 2, `Offer ${x}`, [['Accept', term(`a${x}`, pie - x, x)], ['Reject', term(`x${x}`, 0, 0)]])] as [string, ReturnType<typeof term> | ReturnType<typeof decide>])),
  };
}

/** Four-stage Centipede: each player can Take now or Pass and let the pot grow. */
export function centipedeTree(): Tree {
  const takes: [number, number][] = [
    [1, 0],
    [0, 2],
    [3, 1],
    [2, 4],
  ];
  const end = term('end', 4, 3);
  let node: Tree['root'] = end;
  for (let i = takes.length - 1; i >= 0; i--) node = decide(`s${i + 1}`, ((i % 2) + 1) as 1 | 2, `Stage ${i + 1}`, [['Take', term(`t${i + 1}`, ...takes[i])], ['Pass', node]]);
  return { players: ['Player 1', 'Player 2'], root: node };
}

export type TreePreset = { id: string; name: string; blurb: string; build: () => Tree };

export const TREE_PRESETS: TreePreset[] = [
  { id: 'entry', name: 'Startup Entry', blurb: 'The arcade’s game 5: Fight is never a best response, so the threat is empty and the startup enters.', build: () => entryTree() },
  { id: 'entry-credible', name: 'Entry with credible threat', blurb: 'Reputation makes Low-demand Fight pay 5: now the threat bites when demand is low.', build: () => entryTree(STARTUP.pHigh, true) },
  { id: 'ultimatum', name: 'Small Ultimatum (₹3,000)', blurb: 'The Responder is indifferent at an offer of 0, so there are two subgame-perfect equilibria.', build: smallUltimatumTree },
  { id: 'centipede', name: 'Centipede (4 stages)', blurb: 'Passing makes both richer, yet backward induction says take at the very first move.', build: centipedeTree },
];

export const treePresetById = (id: string) => TREE_PRESETS.find((p) => p.id === id);
