import { Fraction } from './fraction';

/**
 * Solves the square system A·x = b exactly by Gaussian elimination over Fractions.
 * Returns null when A is singular (no unique solution). Inputs are not modified.
 */
export function solve(A: Fraction[][], b: Fraction[]): Fraction[] | null {
  const n = A.length;
  if (b.length !== n || A.some((row) => row.length !== n)) throw new RangeError(`solve needs a square ${n} × ${n} system with ${n} right-hand values`);
  if (n === 0) return [];
  // Augmented matrix [A | b]
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Any non-zero pivot will do: arithmetic is exact, so there is no rounding to guard against.
    let pivot = col;
    while (pivot < n && M[pivot][col].isZero()) pivot++;
    if (pivot === n) return null;
    if (pivot !== col) [M[col], M[pivot]] = [M[pivot], M[col]];

    const p = M[col][col];
    for (let k = col; k <= n; k++) M[col][k] = M[col][k].div(p);
    for (let r = 0; r < n; r++) {
      if (r === col || M[r][col].isZero()) continue;
      const f = M[r][col];
      for (let k = col; k <= n; k++) M[r][k] = M[r][k].sub(f.mul(M[col][k]));
    }
  }
  return M.map((row) => row[n]);
}

/** Determinant by elimination (exact). */
export function determinant(A: Fraction[][]): Fraction {
  const n = A.length;
  if (A.some((row) => row.length !== n)) throw new RangeError('determinant needs a square matrix');
  const M = A.map((row) => [...row]);
  let det = Fraction.ONE;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    while (pivot < n && M[pivot][col].isZero()) pivot++;
    if (pivot === n) return Fraction.ZERO;
    if (pivot !== col) {
      [M[col], M[pivot]] = [M[pivot], M[col]];
      det = det.neg();
    }
    det = det.mul(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (M[r][col].isZero()) continue;
      const f = M[r][col].div(M[col][col]);
      for (let k = col; k < n; k++) M[r][k] = M[r][k].sub(f.mul(M[col][k]));
    }
  }
  return det;
}
