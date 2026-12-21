import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fightEstimate, rememberStart, startLearner } from '../engine/learn/startup';

/** A Map-backed Web Storage, so the stores can be tested without a browser. */
function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

const prior = () => startLearner.prior({ p: 0.6 });

describe('Remember past classes (state)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('window', { localStorage: fakeStorage(), sessionStorage: fakeStorage() });
  });

  it('is off by default: the Learner always starts from its prior', async () => {
    const L = await import('./learners');
    const M = await import('./memory');
    L.saveBelief('startup', { a: 2.5, b: 1.5 });
    L.clearAllLearners();
    expect(M.startingBelief('startup', prior(), rememberStart)).toEqual(prior());
  });

  it('when on, a finished class becomes the next class’s memory, at half the prior’s strength', async () => {
    const L = await import('./learners');
    const M = await import('./memory');
    M.setRemember(true);
    L.saveBelief('startup', { a: 2.5, b: 1.5 });
    // Same class: nothing is blended yet.
    expect(M.startingBelief('startup', prior(), rememberStart)).toEqual(prior());
    // NEW SESSION = the next class.
    L.clearAllLearners();
    expect(fightEstimate(M.startingBelief('startup', prior(), rememberStart))).toBeCloseTo(0.375, 12);
    // Turning it off stops using the memory without forgetting it.
    M.setRemember(false);
    expect(M.startingBelief('startup', prior(), rememberStart)).toEqual(prior());
    M.setRemember(true);
    expect(fightEstimate(M.startingBelief('startup', prior(), rememberStart))).toBeCloseTo(0.375, 12);
    M.forgetAllClasses();
    expect(M.startingBelief('startup', prior(), rememberStart)).toEqual(prior());
  });

  it('a new tab is a new class too, and survives a broken memory entry', async () => {
    const ls = fakeStorage();
    vi.stubGlobal('window', { localStorage: ls, sessionStorage: fakeStorage() });
    let M = await import('./memory');
    let L = await import('./learners');
    M.setRemember(true);
    L.saveBelief('startup', { a: 2.5, b: 1.5 });
    // A new tab: fresh sessionStorage, same localStorage.
    vi.resetModules();
    vi.stubGlobal('window', { localStorage: ls, sessionStorage: fakeStorage() });
    M = await import('./memory');
    L = await import('./learners');
    void L;
    expect(fightEstimate(M.startingBelief('startup', prior(), rememberStart))).toBeCloseTo(0.375, 12);
    // A refresh (same tab storage) is the same class: it is not counted again.
    const ss = fakeStorage();
    vi.resetModules();
    vi.stubGlobal('window', { localStorage: ls, sessionStorage: ss });
    await import('./learners');
    vi.resetModules();
    await import('./learners');
    M = await import('./memory');
    expect(JSON.parse(ls.getItem('gt-arcade-learner-memory-v1')!).games.startup.classes).toBe(1);
    // Broken memory in storage: start from the prior rather than crash.
    ls.setItem('gt-arcade-learner-memory-v1', '{not json');
    vi.resetModules();
    M = await import('./memory');
    expect(M.startingBelief('startup', prior(), rememberStart)).toEqual(prior());
  });
});
