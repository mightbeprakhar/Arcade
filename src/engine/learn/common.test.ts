import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../random';
import { betaMean, logistic, newSeeds, normalize, sampleFrom, stream, streams } from './common';

describe('learner helpers', () => {
  it('logistic is 1/2 at 0, symmetric, and stable far out', () => {
    expect(logistic(0)).toBe(0.5);
    expect(logistic(2) + logistic(-2)).toBeCloseTo(1, 12);
    expect(logistic(-800)).toBe(0);
    expect(logistic(800)).toBe(1);
  });

  it('betaMean', () => {
    expect(betaMean(0.5, 1.5)).toBe(0.25);
    expect(betaMean(3, 1)).toBe(0.75);
  });

  it('normalize sums to 1 and keeps proportions; all-zero becomes uniform', () => {
    const n = normalize([1, 3, 0, 4]);
    expect(n.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(n).toEqual([0.125, 0.375, 0, 0.5]);
    expect(normalize([0, 0, 0, 0])).toEqual([0.25, 0.25, 0.25, 0.25]);
  });

  it('sampleFrom frequencies match the weights over 20k draws (±0.01)', () => {
    const ws = [0.1, 0.5, 0, 0.25, 0.15];
    const rng = mulberry32(42);
    const counts = ws.map(() => 0);
    const N = 20000;
    for (let i = 0; i < N; i++) counts[sampleFrom(ws, rng)]++;
    counts.forEach((c, i) => expect(Math.abs(c / N - ws[i])).toBeLessThan(0.01));
    expect(counts[2]).toBe(0);
  });

  it('sampleFrom never returns a zero-weight index, even when the draw is at the very top', () => {
    expect(sampleFrom([0.3, 0.7, 0], () => 0.9999999999)).toBe(1);
  });

  it('a stream resumed after k draws continues exactly where it left off', () => {
    const a = stream(7);
    const first = [a.next(), a.next(), a.next()];
    const b = stream(7, 2);
    expect(b.next()).toBe(first[2]);
    expect(a.draws()).toBe(3);
    const s = streams({ world: 1, mind: 2 });
    expect(s.world.next()).not.toBe(s.mind.next());
  });

  it('newSeeds gives two 32-bit seeds', () => {
    const s = newSeeds(mulberry32(5));
    for (const v of [s.world, s.mind]) expect(Number.isInteger(v) && v >= 0 && v < 2 ** 32).toBe(true);
  });
});
