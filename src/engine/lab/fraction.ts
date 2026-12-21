/**
 * Exact rational numbers on bigint, so every Game Lab result is shown as 1/10, never 0.1000000002.
 * A Fraction is immutable and always reduced, with a positive denominator.
 */

function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export class FractionParseError extends Error {
  constructor(input: string, reason: string) {
    super(`"${input}" is not a number: ${reason}`);
    this.name = 'FractionParseError';
  }
}

export type FractionLike = Fraction | number | bigint | string;

export class Fraction {
  /** Numerator (carries the sign). */
  readonly n: bigint;
  /** Denominator, always > 0. */
  readonly d: bigint;

  private constructor(n: bigint, d: bigint) {
    if (d === 0n) throw new RangeError('Fraction with denominator 0');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    this.n = g > 1n ? n / g : n;
    this.d = g > 1n ? d / g : d;
  }

  static readonly ZERO = new Fraction(0n, 1n);
  static readonly ONE = new Fraction(1n, 1n);

  /** n / d from integers. Non-integer numbers are rejected: use `from` or `parse` for those. */
  static of(n: number | bigint, d: number | bigint = 1): Fraction {
    return new Fraction(toBigInt(n), toBigInt(d));
  }

  /**
   * Any finite JS number, read through its shortest decimal form, so `from(0.1)` is exactly 1/10.
   * Strings are parsed and Fractions are returned unchanged.
   */
  static from(x: FractionLike): Fraction {
    if (x instanceof Fraction) return x;
    if (typeof x === 'bigint') return new Fraction(x, 1n);
    if (typeof x === 'string') return Fraction.parse(x);
    if (!Number.isFinite(x)) throw new RangeError(`Cannot make a Fraction from ${x}`);
    if (Number.isInteger(x) && Number.isSafeInteger(x)) return new Fraction(BigInt(x), 1n);
    return Fraction.parse(String(x));
  }

  /**
   * Reads what a person types: an integer ("-3"), a decimal ("0.25", "-.5", "2."), a fraction ("1/4", "-3/8"),
   * a fraction of decimals ("0.5/2") and scientific notation ("1e-3"). Surrounding spaces and a leading "+" are allowed.
   * Throws FractionParseError on anything else, including a zero denominator.
   */
  static parse(input: string): Fraction {
    const s = input.trim();
    if (s === '') throw new FractionParseError(input, 'it is empty');
    const slash = s.indexOf('/');
    if (slash >= 0) {
      if (s.indexOf('/', slash + 1) >= 0) throw new FractionParseError(input, 'it has more than one "/"');
      const top = parseDecimal(s.slice(0, slash).trim(), input);
      const bottom = parseDecimal(s.slice(slash + 1).trim(), input);
      if (bottom.isZero()) throw new FractionParseError(input, 'the denominator is 0');
      return top.div(bottom);
    }
    return parseDecimal(s, input);
  }

  /** Like parse, but returns null instead of throwing. */
  static tryParse(input: string): Fraction | null {
    try {
      return Fraction.parse(input);
    } catch {
      return null;
    }
  }

  add(o: FractionLike): Fraction {
    const b = Fraction.from(o);
    return new Fraction(this.n * b.d + b.n * this.d, this.d * b.d);
  }
  sub(o: FractionLike): Fraction {
    const b = Fraction.from(o);
    return new Fraction(this.n * b.d - b.n * this.d, this.d * b.d);
  }
  mul(o: FractionLike): Fraction {
    const b = Fraction.from(o);
    return new Fraction(this.n * b.n, this.d * b.d);
  }
  div(o: FractionLike): Fraction {
    const b = Fraction.from(o);
    if (b.n === 0n) throw new RangeError('Division by zero');
    return new Fraction(this.n * b.d, this.d * b.n);
  }
  neg(): Fraction {
    return new Fraction(-this.n, this.d);
  }
  abs(): Fraction {
    return this.n < 0n ? this.neg() : this;
  }
  inv(): Fraction {
    return Fraction.ONE.div(this);
  }

  /** -1, 0 or 1. */
  cmp(o: FractionLike): -1 | 0 | 1 {
    const b = Fraction.from(o);
    const l = this.n * b.d;
    const r = b.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  eq(o: FractionLike): boolean {
    const b = Fraction.from(o);
    return this.n === b.n && this.d === b.d;
  }
  lt(o: FractionLike): boolean {
    return this.cmp(o) < 0;
  }
  lte(o: FractionLike): boolean {
    return this.cmp(o) <= 0;
  }
  gt(o: FractionLike): boolean {
    return this.cmp(o) > 0;
  }
  gte(o: FractionLike): boolean {
    return this.cmp(o) >= 0;
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  isInteger(): boolean {
    return this.d === 1n;
  }
  sign(): -1 | 0 | 1 {
    return this.n < 0n ? -1 : this.n > 0n ? 1 : 0;
  }

  toNumber(): number {
    // Divide in bigint first when the parts are too large for doubles.
    const big = 2n ** 1000n;
    if (this.n > big || this.n < -big || this.d > big) {
      const scale = 10n ** 30n;
      return Number((this.n * scale) / this.d) / 1e30;
    }
    return Number(this.n) / Number(this.d);
  }

  /** "1/10", "-3", "7/2". */
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }

  /** KaTeX: "-3", "\tfrac{1}{10}", "-\tfrac{1}{4}". */
  toLatex(): string {
    if (this.d === 1n) return this.n.toString();
    const sign = this.n < 0n ? '-' : '';
    const n = this.n < 0n ? -this.n : this.n;
    return `${sign}\\tfrac{${n}}{${this.d}}`;
  }

  /** Rounded decimal for display next to the exact value, e.g. "0.333" for 1/3. Trailing zeros are dropped. */
  toDecimal(digits = 3): string {
    const scale = 10n ** BigInt(digits);
    const neg = this.n < 0n;
    const n = neg ? -this.n : this.n;
    let q = (n * scale * 2n + this.d) / (this.d * 2n); // rounded half up
    const whole = q / scale;
    q %= scale;
    const frac = q.toString().padStart(digits, '0').replace(/0+$/, '');
    const body = frac ? `${whole}.${frac}` : whole.toString();
    return neg && body !== '0' ? `-${body}` : body;
  }

  /** The exact value plus a decimal in brackets when it is not a whole number: "1/3 (0.333)". */
  toDisplay(digits = 3): string {
    return this.d === 1n ? this.toString() : `${this.toString()} (${this.toDecimal(digits)})`;
  }

  toJSON(): string {
    return this.toString();
  }

  static sum(xs: Iterable<FractionLike>): Fraction {
    let s = Fraction.ZERO;
    for (const x of xs) s = s.add(x);
    return s;
  }
  /** Largest of one or more values. */
  static max(...xs: FractionLike[]): Fraction {
    if (!xs.length) throw new RangeError('Fraction.max of nothing');
    let m = Fraction.from(xs[0]);
    for (const x of xs) if (Fraction.from(x).gt(m)) m = Fraction.from(x);
    return m;
  }
  /** Smallest of one or more values. */
  static min(...xs: FractionLike[]): Fraction {
    if (!xs.length) throw new RangeError('Fraction.min of nothing');
    let m = Fraction.from(xs[0]);
    for (const x of xs) if (Fraction.from(x).lt(m)) m = Fraction.from(x);
    return m;
  }
}

/** Shorthand: frac(1, 10), frac("0.25"), frac(3). */
export function frac(n: FractionLike, d?: number | bigint): Fraction {
  if (d === undefined) return Fraction.from(n);
  return Fraction.from(n).div(Fraction.of(d));
}

function toBigInt(x: number | bigint): bigint {
  if (typeof x === 'bigint') return x;
  if (!Number.isInteger(x)) throw new RangeError(`Fraction.of needs integers, got ${x}: use Fraction.from instead`);
  return BigInt(x);
}

const DECIMAL = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

function parseDecimal(s: string, original: string): Fraction {
  const m = DECIMAL.exec(s);
  if (!m || (m[2] === '' && (m[3] === undefined || m[3] === ''))) throw new FractionParseError(original, 'use a whole number, a decimal like 0.25, or a fraction like 1/4');
  const [, sign, int, dec = '', exp] = m;
  let n = BigInt((int || '0') + dec);
  let d = 10n ** BigInt(dec.length);
  if (exp) {
    const e = Number(exp);
    if (Math.abs(e) > 300) throw new FractionParseError(original, 'the exponent is too large');
    if (e >= 0) n *= 10n ** BigInt(e);
    else d *= 10n ** BigInt(-e);
  }
  if (sign === '-') n = -n;
  return Fraction.of(n, d);
}
