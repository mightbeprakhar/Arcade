import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aiChickenMove, solveChicken, type Move } from '../engine/chicken';
import { aiMove, runTournament, STRATEGIES, ROUNDS, type Move as AdMove } from '../engine/advertising';
import { aiResponderAccepts, ALPHA_TYPES, drawAlpha, drawHumanOffer, ULT_ROUNDS } from '../engine/ultimatum';
import { concedeProbInMinute, simulateStandoffs } from '../engine/attrition';
import { drawDemand, founderEnters, incumbentChoice, MARKETS, STARTUP, type IncAction } from '../engine/startup';
import { mulberry32 } from '../engine/random';
import { recordAdvertising, recordAttrition, recordChickenRoom, recordChickenSeries, recordStartup, recordUltimatum, type Market, type UltRound } from './record';

/*
 * Regression: with the opponent on Textbook, a seeded series in each game produces the same moves,
 * payoffs and recorded Humans-vs-Nash rows as before the Learning AI extension. The snapshot was
 * taken from the code as it was before that work and must never change unless a game's rules do.
 */

const recorded: unknown[] = [];
vi.mock('./results', async (orig) => ({
  ...(await orig<typeof import('./results')>()),
  recordResult: (id: string, r: object) => recorded.push({ id, ...JSON.parse(JSON.stringify(r)) }),
}));

beforeEach(() => {
  recorded.length = 0;
});

describe('Textbook mode is unchanged', () => {
  it('Chicken: a best-of-5 series against the MSNE driver, both bridges', () => {
    const out = [false, true].map((asym) => {
      const sol = solveChicken(asym);
      const rng = mulberry32(asym ? 22 : 11);
      const classMoves: Move[] = [1, 0, 0, 1, 0];
      const rounds = classMoves.map((a) => ({ a, b: aiChickenMove(sol, rng), committed: false }));
      recordChickenSeries(sol, rounds, asym);
      recordChickenRoom(sol, { a: 1, b: 1 }, asym);
      return rounds;
    });
    expect({ out, recorded }).toMatchSnapshot();
  });

  it('Advertising: a 20-week season against every library rival, and the tournament', () => {
    const script: AdMove[] = Array.from({ length: ROUNDS }, (_, i) => (i % 7 === 3 || i === ROUNDS - 1 ? 'A' : 'S'));
    const seasons = STRATEGIES.map((s, k) => {
      const rng = mulberry32(100 + k);
      const cm: AdMove[] = [];
      const am: AdMove[] = [];
      script.forEach((c) => {
        am.push(aiMove(s, cm, am, rng));
        cm.push(c);
      });
      recordAdvertising(cm, am, s.id, false, null);
      return am.join('');
    });
    recordAdvertising(script, script, STRATEGIES[2].id, true, STRATEGIES[2].id);
    const tour = [0, 0.05].map((noise) => runTournament(STRATEGIES, { noise, reps: 20, seed: 7 }).map((r) => [r.id, +r.total.toFixed(4), r.rank]));
    expect({ seasons, tour, recorded }).toMatchSnapshot();
  });

  it('Ultimatum: Round A against hidden types and Round B against strangers', () => {
    const rng = mulberry32(5);
    const a: UltRound[] = [1000, 2000, 3000, 4000, 5000].slice(0, ULT_ROUNDS).map((offer) => {
      const type = drawAlpha(rng);
      return { mode: 'proposer', offer, alphaIdx: ALPHA_TYPES.indexOf(type), accepted: aiResponderAccepts(offer, type.alpha) };
    });
    const b: UltRound[] = [0, 2000, 3000, 4000, 6000].slice(0, ULT_ROUNDS).map((min) => {
      const offer = drawHumanOffer(rng);
      return { mode: 'responder', min, offer, accepted: offer >= min };
    });
    recordUltimatum(a, b);
    expect({ a, b, recorded }).toMatchSnapshot();
  });

  it('Waiting Game: standoffs against the textbook roommate', () => {
    const rng = mulberry32(3);
    const { c } = { c: 20 };
    const standoffs = [0, 3, 8, 30].flatMap((quitAt) =>
      [0, 4].map((g) => {
        // As in Play: the class waits until quitAt; each waited minute the roommate gives in with h*(t).
        for (let t = 0; t < 200; t++) {
          if (t >= quitAt) return { minute: t, classConceded: true, escalating: g > 0, g };
          if (rng() < concedeProbInMinute(t, c, g)) return { minute: t + 1, classConceded: false, escalating: g > 0, g };
        }
        return { minute: 200, classConceded: false, escalating: g > 0, g };
      }),
    );
    standoffs.forEach((s) => recordAttrition(s));
    const sim = simulateStandoffs(500, 0.1, 0.1, mulberry32(9));
    expect({ standoffs, recorded, sim: [+sim.meanLength.toFixed(6), +sim.pAWins.toFixed(6)] }).toMatchSnapshot();
  });

  it('Startup: five markets as founder and as incumbent, with and without reputation', () => {
    const out = [false, true].flatMap((credible) => {
      const rng = mulberry32(credible ? 31 : 13);
      const founder: Market[] = [true, false, true, true, false].slice(0, MARKETS).map((enter) => {
        const demand = drawDemand(STARTUP.pHigh, rng);
        return { entered: enter, demand, action: enter ? incumbentChoice(demand, credible) : 'Accommodate' };
      });
      recordStartup('founder', founder, STARTUP.pHigh, credible);
      const responses: IncAction[] = ['Fight', 'Accommodate', 'Fight', 'Accommodate', 'Accommodate'];
      const incumbent: Market[] = responses.slice(0, MARKETS).map((action) => {
        const entered = founderEnters(STARTUP.pHigh, credible);
        return { entered, demand: drawDemand(STARTUP.pHigh, rng), action: entered ? action : 'Accommodate' };
      });
      recordStartup('incumbent', incumbent, STARTUP.pHigh, credible);
      return [founder, incumbent];
    });
    expect({ out, recorded }).toMatchSnapshot();
  });
});
