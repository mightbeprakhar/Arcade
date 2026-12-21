import { GTFT_FORGIVENESS, payoffs, ROUNDS, STRATEGIES, type History, type Move, type Strategy } from '../advertising';
import { mulberry32, type Rng } from '../random';
import { blendWeights, field, normalize, type Description, type Learner } from './common';

/*
 * Advertising: Bean There (Shop B) works out which strategy the class is using, then plans ahead.
 *
 * Hypotheses: the class (Shop A) plays one of the seven library strategies, each equally likely at
 * first. Each week the class may also do something its strategy would not (a tremble, ε), so one
 * surprise never rules a strategy out completely. Bayes' rule after every week:
 *   P(type k | moves) ∝ P(type k) · Π [(1 − ε)·P_k(move | history) + ε/2].
 *
 * Action (receding horizon): look h = min(weeks left, 10) weeks ahead, score every one of the 2^h
 * plans of its own moves by the expected payoff against each type, weight by the posterior, and play
 * the first move of the best plan. Ties → Save. Re-plan next week. Once the horizon reaches week 20,
 * nothing comes after the last week, which is where endgame defection comes from.
 */

export const LEARN = {
  /** Chance the class makes a move its strategy would not. */
  epsilon: 0.1,
  /** Weeks it looks ahead (2^10 = 1,024 plans). */
  horizon: 10,
} as const;

export const TYPES: Strategy[] = STRATEGIES;

/** Context: the history so far (class = Shop A) and the length of the season. */
export type AdCtx = { classMoves: Move[]; aiMoves: Move[]; rounds?: number };
/** Plain-JSON belief: posterior probability of each type, in the order of TYPES. */
export type AdBelief = { post: number[] };

/**
 * P(type k advertises | history), with the class as "mine". Deterministic types are 0 or 1;
 * Generous TFT advertises with 0.75 after an AI Ad; Random is a fair coin.
 */
export function pAd(k: Strategy, h: History): number {
  if (k.id === 'random') return 0.5;
  if (k.id === 'gtft') return h.theirs.length > 0 && h.theirs[h.theirs.length - 1] === 'A' ? 1 - GTFT_FORGIVENESS : 0;
  return k.move(h, () => 0.5) === 'A' ? 1 : 0;
}

/** Likelihood of the class's move under type k, allowing for a tremble. */
export function likelihood(k: Strategy, h: History, m: Move): number {
  const p = pAd(k, h);
  const pm = m === 'A' ? p : 1 - p;
  return (1 - LEARN.epsilon) * pm + LEARN.epsilon / 2;
}

const aiPay = (classMove: Move, ai: Move) => payoffs(classMove, ai)[1];

/**
 * The AI's expected total over `plan` against type k, starting from the real history. Exact: the
 * stochastic types (Random, Generous TFT) depend only on the AI's (planned) moves, and Pavlov, the
 * one type that looks at its own past moves, is deterministic.
 */
export function expectedVsType(k: Strategy, ctx: AdCtx, plan: Move[]): number {
  const h: History = { mine: [...ctx.classMoves], theirs: [...ctx.aiMoves] };
  let total = 0;
  for (const ai of plan) {
    const p = pAd(k, h);
    total += p * aiPay('A', ai) + (1 - p) * aiPay('S', ai);
    // For deterministic types this is their actual move; for the others nothing downstream reads it.
    h.mine.push(p >= 0.5 ? 'A' : 'S');
    h.theirs.push(ai);
  }
  return total;
}

export type PlanChoice = { action: Move; bestIfSave: number; bestIfAd: number; plan: Move[]; horizon: number };

/** Best open-loop plan over the next h weeks; returns the first move, and the best value starting with each move. */
export function choosePlan(b: AdBelief, ctx: AdCtx): PlanChoice {
  const rounds = ctx.rounds ?? ROUNDS;
  const left = rounds - ctx.aiMoves.length;
  const h = Math.max(1, Math.min(left, LEARN.horizon));
  let best = { S: -Infinity, A: -Infinity };
  let bestPlan = { S: [] as Move[], A: [] as Move[] };
  const plan: Move[] = new Array(h);
  for (let mask = 0; mask < 1 << h; mask++) {
    for (let t = 0; t < h; t++) plan[t] = mask & (1 << t) ? 'A' : 'S';
    let v = 0;
    for (let k = 0; k < TYPES.length; k++) if (b.post[k] > 0) v += b.post[k] * expectedVsType(TYPES[k], ctx, plan);
    const first = plan[0];
    if (v > best[first] + 1e-9) {
      best = { ...best, [first]: v };
      bestPlan = { ...bestPlan, [first]: [...plan] };
    }
  }
  const action: Move = best.A > best.S + 1e-9 ? 'A' : 'S'; // ties → Save
  return { action, bestIfSave: best.S, bestIfAd: best.A, plan: bestPlan[action], horizon: h };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const k1 = (v: number) => `₹${Math.round(v)}k`;

function top(b: AdBelief) {
  let i = 0;
  b.post.forEach((p, j) => (p > b.post[i] ? (i = j) : null));
  // Every type it cannot tell apart from the leader (equal probability, to rounding).
  const tied = TYPES.filter((_, j) => Math.abs(b.post[j] - b.post[i]) < 1e-6);
  return { type: TYPES[i], p: b.post[i], index: i, tied };
}

/** "Tit-for-Tat" or, when it cannot tell several apart, "Always Save, Tit-for-Tat or Grim Trigger". */
function topNames(b: AdBelief): string {
  const names = top(b).tied.map((t) => t.name);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

export const adLearner: Learner<AdBelief, AdCtx, Move, Move> = {
  prior: () => ({ post: normalize(TYPES.map(() => 1)) }),

  act(b, ctx) {
    const c = choosePlan(b, ctx);
    const t = top(b);
    const lead =
      t.tied.length > 1
        ? `I can't tell whether you are ${topNames(b)} (${pct(t.p)} each).`
        : t.p > 0.5
          ? `I think you are playing ${t.type.name} (${pct(t.p)} sure).`
          : `My best guess is ${t.type.name}, but only ${pct(t.p)}.`;
    const last = ctx.aiMoves.length + c.horizon >= (ctx.rounds ?? ROUNDS);
    const ahead = `Looking ${c.horizon} week${c.horizon === 1 ? '' : 's'} ahead${last ? ' to the end of the season' : ''}, the best plan starting with Save earns ${k1(c.bestIfSave)} and the best starting with Ad earns ${k1(c.bestIfAd)}`;
    return { action: c.action, why: `${lead} ${ahead}, so I ${c.action === 'A' ? 'advertised' : 'saved'}.` };
  },

  update(b, m, ctx) {
    const h: History = { mine: ctx.classMoves, theirs: ctx.aiMoves };
    return { post: normalize(b.post.map((p, k) => p * likelihood(TYPES[k], h, m))) };
  },

  describe(b): Description {
    const t = top(b);
    const flat = t.tied.length === TYPES.length;
    return {
      headline: flat
        ? 'It has no idea yet: every strategy is equally likely.'
        : t.tied.length > 1
          ? `It thinks you are ${topNames(b)}, and cannot tell which (${pct(t.p)} each).`
          : `It thinks you are most likely ${t.type.name} (${pct(t.p)}).`,
      bars: TYPES.map((k, i) => ({ label: k.name, value: b.post[i] })),
    };
  },
};

/** The probability it gives its top type (the number plotted in How it learned). */
export const topProbability = (b: AdBelief) => top(b).p;
export const topType = (b: AdBelief) => top(b).type;

/* ---------- a whole season, and the Learner vs the library ---------- */

export type SeasonWeek = { week: number; classMove: Move; aiMove: Move; post: number[] };

/**
 * One 20-week season: the class follows `classMove(history)` (a library strategy, or a script),
 * the Learner plans every week and updates after it. `world` drives the class's own coin flips.
 */
export function playSeason(classMove: (h: History, world: Rng) => Move, world: Rng, rounds = ROUNDS, start: AdBelief = adLearner.prior({ classMoves: [], aiMoves: [] })) {
  const classMoves: Move[] = [];
  const aiMoves: Move[] = [];
  let b = start;
  const weeks: SeasonWeek[] = [];
  let classTotal = 0;
  let aiTotal = 0;
  for (let w = 1; w <= rounds; w++) {
    const ctx = { classMoves, aiMoves, rounds };
    const ai = adLearner.act(b, ctx, world).action;
    const m = classMove({ mine: [...classMoves], theirs: [...aiMoves] }, world);
    b = adLearner.update(b, m, ctx);
    const [pa, pb] = payoffs(m, ai);
    classTotal += pa;
    aiTotal += pb;
    classMoves.push(m);
    aiMoves.push(ai);
    weeks.push({ week: w, classMove: m, aiMove: ai, post: b.post });
  }
  return { weeks, belief: b, classMoves, aiMoves, classTotal, aiTotal };
}

export type LibraryRow = { id: string; name: string; believes: string; believesP: number; learnerTotal: number; rivalTotal: number; firstAd: number | null };

/** The Learner plays a 20-week season against each library strategy (seeded). */
export function learnerVsLibrary(seed = 2026): LibraryRow[] {
  return TYPES.map((s, i) => {
    const r = playSeason((h, world) => s.move(h, world), mulberry32(seed + i));
    const t = top(r.belief);
    const firstAd = r.aiMoves.indexOf('A');
    return { id: s.id, name: s.name, believes: topNames(r.belief), believesP: t.p, learnerTotal: r.aiTotal, rivalTotal: r.classTotal, firstAd: firstAd < 0 ? null : firstAd + 1 };
  });
}


/** Learner-mode benchmark: what Always Ad (the finite-horizon SPNE) earns in the first `weeks` weeks against a fresh Learner. */
export function alwaysAdVsLearner(weeks: number, world: Rng = () => 0.5, start?: AdBelief): number {
  const season = playSeason(() => 'A', world, ROUNDS, start);
  return season.weeks.slice(0, weeks).reduce((s, w) => s + payoffs(w.classMove, w.aiMove)[0], 0);
}

/** Memory across classes: the past class's posterior joins the uniform prior at half its weight. */
export function rememberAd(prior: AdBelief, past: unknown): AdBelief {
  return { post: blendWeights(prior.post, field(past, 'post')) };
}
