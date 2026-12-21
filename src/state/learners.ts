import type { Seeds } from '../engine/learn/common';
import { useSyncExternalStore } from 'react';
import { readJSON, writeJSON } from './storage';
import type { GameId } from './results';
import { foldPastClasses, rememberBelief } from './memory';

/*
 * The Learner's memory, one slot per game, in sessionStorage for the same reason as results.ts:
 * a refresh keeps it, a new tab is a new class. Beliefs are plain JSON (see engine/learn/common.ts),
 * so this store does not need to know their shape; each game reads its own with a type.
 */

export type Opponent = 'textbook' | 'learner';

export type LearnerSlot = {
  /** Which opponent the class faces. Textbook is the default and plays exactly as before. */
  opponent: Opponent;
  /** The Learner's current belief (undefined = still at its prior). */
  belief?: unknown;
  /** The key belief number after each round, for the How it learned chart. */
  trail?: number[];
  /** True once the class has finished a round against the Learner this session (shows the debrief card). */
  played?: boolean;
  /** The two seeds of the current series, so the Nash benchmark can replay it against a fresh Learner. */
  seeds?: Seeds;
};

/** `session` identifies this class, so memory across classes can tell one class from the next. */
type Store = { slots: Partial<Record<GameId, LearnerSlot>>; showNext: boolean; session?: string };

const KEY = 'gt-arcade-learners-v1';
const EMPTY: Store = { slots: {}, showNext: false };
const DEFAULT_SLOT: LearnerSlot = { opponent: 'textbook' };

const newSession = () => `${Date.now().toString(36)}-${Math.floor(Math.random() * 2 ** 32).toString(36)}`;

function load(): Store {
  if (typeof window === 'undefined') return EMPTY;
  const s = readJSON<Store>(KEY, EMPTY, 'session');
  // Anything unexpected in storage: start clean rather than crash.
  if (!s || typeof s !== 'object' || typeof s.slots !== 'object' || s.slots === null) return startSession(EMPTY);
  if (typeof s.session !== 'string') return startSession({ slots: s.slots, showNext: s.showNext === true });
  return { slots: s.slots, showNext: s.showNext === true, session: s.session };
}

/** A new class: give it an id, and let earlier classes become the Learners' memory (if that is on). */
function startSession(s: Store): Store {
  const session = newSession();
  foldPastClasses(session);
  const next = { ...s, session };
  writeJSON(KEY, next, 'session');
  return next;
}

let state: Store = load();
const listeners = new Set<() => void>();

function set(next: Store) {
  state = next;
  writeJSON(KEY, state, 'session');
  listeners.forEach((l) => l());
}

const slotOf = (id: GameId): LearnerSlot => state.slots[id] ?? DEFAULT_SLOT;
const patch = (id: GameId, p: Partial<LearnerSlot>) => set({ ...state, slots: { ...state.slots, [id]: { ...slotOf(id), ...p } } });

export function setOpponent(id: GameId, opponent: Opponent) {
  patch(id, { opponent });
}

/** Store the belief after a round, and the number to plot for it. */
export function saveBelief(id: GameId, belief: unknown, trailValue?: number) {
  const s = slotOf(id);
  patch(id, { belief, played: true, trail: trailValue === undefined ? s.trail : [...(s.trail ?? []), trailValue] });
  if (state.session) rememberBelief(id, belief, state.session);
}

/** Start a fresh How it learned chart (a new series) without forgetting the belief. */
export function clearTrail(id: GameId, start?: number) {
  patch(id, { trail: start === undefined ? [] : [start] });
}

/** Remember the seeds of a new series (for the benchmark replay). */
export function setSeeds(id: GameId, seeds: Seeds) {
  patch(id, { seeds });
}

/** Wipe its memory: back to the prior. The opponent choice is kept. */
export function wipeBelief(id: GameId) {
  patch(id, { belief: undefined, trail: [] });
}

/** Presenter-only teaching toggle: show the Learner's next move before the round resolves. */
export function setShowNext(on: boolean) {
  set({ ...state, showNext: on });
}

/** Clear every slot (used by NEW SESSION on the hub). */
export function clearAllLearners() {
  set(startSession(EMPTY));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useLearnerSlot(id: GameId): LearnerSlot {
  return useSyncExternalStore(subscribe, () => slotOf(id), () => DEFAULT_SLOT);
}

export function useShowNext(): boolean {
  return useSyncExternalStore(subscribe, () => state.showNext, () => false);
}

/** Read without subscribing (for event handlers). */
export const getLearnerSlot = slotOf;
