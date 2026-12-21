import { describe, expect, it } from 'vitest';
import { Fraction, frac } from './fraction';
import { determinant, solve } from './linalg';

const M = (rows: (number | string)[][]) => rows.map((r) => r.map((x) => Fraction.from(x)));
const V = (xs: (number | string)[]) => xs.map((x) => Fraction.from(x));
const str = (xs: Fraction[] | null) => xs && xs.map(String);

describe('linalg.solve', () => {
  it('solves a 2 × 2 system with a fractional answer', () => {
    // x + y = 1, 2x − y = 0  →  x = 1/3, y = 2/3
    expect(str(solve(M([[1, 1], [2, -1]]), V([1, 0])))).toEqual(['1/3', '2/3']);
  });

  it('solves a 3 × 3 system with fractional coefficients', () => {
    // Rock–Paper–Scissors indifference: rows of the payoff matrix plus "probabilities sum to 1"
    const A = M([
      [0, -1, 1],
      [1, 0, -1],
      [1, 1, 1],
    ]);
    expect(str(solve(A, V([0, 0, 1])))).toEqual(['1/3', '1/3', '1/3']);
    const B = M([
      ['1/2', '1/3', 0],
      [0, '2/5', 1],
      [1, 0, '-1/4'],
    ]);
    const x = solve(B, V([1, 2, 3]))!;
    // Check A·x = b exactly
    B.forEach((row, i) => expect(Fraction.sum(row.map((a, j) => a.mul(x[j]))).eq(V([1, 2, 3])[i])).toBe(true));
  });

  it('swaps rows when the first pivot is zero', () => {
    expect(str(solve(M([[0, 1], [1, 0]]), V([5, 7])))).toEqual(['7', '5']);
    expect(str(solve(M([[0, 0, 1], [0, 2, 0], [3, 0, 0]]), V([1, 1, 1])))).toEqual(['1/3', '1/2', '1']);
  });

  it('returns null for singular systems', () => {
    expect(solve(M([[1, 2], [2, 4]]), V([3, 6]))).toBeNull(); // infinitely many solutions
    expect(solve(M([[1, 2], [2, 4]]), V([3, 7]))).toBeNull(); // none
    expect(solve(M([[0, 0], [0, 0]]), V([0, 0]))).toBeNull();
    expect(solve(M([[1, 1, 1], [1, 2, 3], [2, 3, 4]]), V([1, 2, 3]))).toBeNull(); // row 3 = row 1 + row 2
  });

  it('handles 1 × 1 and empty systems', () => {
    expect(str(solve(M([[4]]), V([2])))).toEqual(['1/2']);
    expect(solve(M([[0]]), V([2]))).toBeNull();
    expect(solve([], [])).toEqual([]);
  });

  it('does not modify its inputs', () => {
    const A = M([[0, 1], [1, 0]]);
    const b = V([5, 7]);
    solve(A, b);
    expect(A.map((r) => r.map(String))).toEqual([['0', '1'], ['1', '0']]);
    expect(b.map(String)).toEqual(['5', '7']);
  });

  it('rejects non-square input', () => {
    expect(() => solve(M([[1, 2, 3], [4, 5, 6]]), V([1, 2]))).toThrow(RangeError);
    expect(() => solve(M([[1, 2], [3, 4]]), V([1]))).toThrow(RangeError);
  });

  it('solves a 6 × 6 system exactly (Hilbert matrix, famously ill-conditioned)', () => {
    const n = 6;
    const H = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => frac(1, i + j + 1)));
    const ones = Array.from({ length: n }, () => Fraction.ONE);
    const b = H.map((row) => Fraction.sum(row)); // H · 1
    expect(str(solve(H, b))).toEqual(ones.map(String));
  });
});

describe('linalg.determinant', () => {
  it('computes exact determinants, with the sign of row swaps', () => {
    expect(determinant(M([[1, 2], [3, 4]])).toString()).toBe('-2');
    expect(determinant(M([[0, 1], [1, 0]])).toString()).toBe('-1');
    expect(determinant(M([[2, 0, 0], [0, '1/2', 0], [0, 0, 3]])).toString()).toBe('3');
    expect(determinant(M([[1, 2], [2, 4]])).isZero()).toBe(true);
  });
});
