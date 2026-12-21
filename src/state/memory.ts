import { useSyncExternalStore } from 'react';
import { readJSON, removeKey, writeJSON } from './storage';
import type { GameId } from './results';

/*
 * Optional: the Learners remember past classes. OFF by default, so a demo or viva always meets the
 * same, predictable Learner.
 *
 * When on, each game's latest belief in this class is kept in localStorage. When the next class
 * starts (a new tab, or NEW SESSION on the arcade floor), that belief becomes the game's memory, and
 * every series then starts from the prior blended with it at half the prior's strength (see
 * engine/learn/common.ts: MEMORY_WEIGHT). Forget all classes clears it.
 */

const KEY = 'gt-arcade-learner-memory-v1';

type GameMemory = {
  /** The remembered belief of past classes (blended into the prior). */
  past?: unknown;
  /** How many past classes it has played. */
  classes: number;
  /** This class's latest belief, and which class (session) it belongs to. */
  last?: unknown;
  lastSession?: string;
};
type Memory = { on: boolean; games: Partial<Record<GameId, GameMemory>> };

const EMPTY: Memory = { on: false, games: {} };

function load(): Memory {
  if (typeof window === 'undefined') return EMPTY;
  const m = readJSON<Memory>(KEY, EMPTY, 'local');
  if (!m || typeof m !== 'object' || typeof m.games !== 'object' || m.games === null) return EMPTY;
  return { on: m.on === true, games: m.games };
}

let memory: Memory = load();
const listeners = new Set<() => void>();

function set(next: Memory) {
  memory = next;
  writeJSON(KEY, memory, 'local');
  listeners.forEach((l) => l());
}

const gameOf = (id: GameId): GameMemory => memory.games[id] ?? { classes: 0 };

/** Turn Remember past classes on or off. Off keeps what it already remembers, but stops using it. */
export function setRemember(on: boolean) {
  set({ ...memory, on });
}

/** Forget all classes: every game's memory is cleared (the switch stays as it is). */
export function forgetAllClasses() {
  set({ on: memory.on, games: {} });
  if (!memory.on) removeKey(KEY, 'local');
}

/** While on, keep this class's latest belief so the next class can inherit it. */
export function rememberBelief(id: GameId, belief: unknown, session: string) {
  if (!memory.on) return;
  set({ ...memory, games: { ...memory.games, [id]: { ...gameOf(id), last: belief, lastSession: session } } });
}

/** A new class has started: what each game learned in an earlier class becomes its memory. */
export function foldPastClasses(session: string) {
  const games: Memory['games'] = {};
  let changed = false;
  (Object.keys(memory.games) as GameId[]).forEach((id) => {
    const g = gameOf(id);
    if (g.last !== undefined && g.lastSession !== session) {
      games[id] = { past: g.last, classes: g.classes + 1 };
      changed = true;
    } else games[id] = g;
  });
  if (changed) set({ ...memory, games });
}

/**
 * The belief a new series starts from: the prior, blended with past classes when Remember past
 * classes is on. `blend` is the game's remember function from engine/learn.
 */
export function startingBelief<B>(id: GameId, prior: B, blend: (prior: B, past: unknown) => B): B {
  const g = gameOf(id);
  if (!memory.on || g.past === undefined) return prior;
  try {
    return blend(prior, g.past);
  } catch {
    return prior;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** For the Inside its head panel: is the switch on, and how many past classes this game remembers. */
export function useMemory(id: GameId): { on: boolean; classes: number } {
  const on = useSyncExternalStore(subscribe, () => memory.on, () => false);
  const classes = useSyncExternalStore(subscribe, () => gameOf(id).classes, () => 0);
  return { on, classes };
}

/** Re-read storage (for tests). */
export function reloadMemory() {
  memory = load();
}
