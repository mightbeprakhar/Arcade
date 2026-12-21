import { describe, expect, it } from 'vitest';
import { Fraction, FractionParseError, frac } from './fraction';

const s = (f: Fraction) => f.toString();

describe('Fraction: construction and reduction', () => {
  it('always reduces', () => {
    expect(s(Fraction.of(2, 4))).toBe('1/2');
    expect(s(Fraction.of(10, 5))).toBe('2');
    expect(s(Fraction.of(-6, 9))).toBe('-2/3');
  });

  it('keeps the denominator positive', () => {
    expect(s(Fraction.of(1, -2))).toBe('-1/2');
    expect(s(Fraction.of(-1, -2))).toBe('1/2');
    expect(Fraction.of(3, -7).d).toBe(7n);
  });

  it('normalises zero to 0/1', () => {
    const z = Fraction.of(0, -5);
    expect(z.n).toBe(0n);
    expect(z.d).toBe(1n);
    expect(z.isZero()).toBe(true);
  });

  it('rejects a zero denominator and non-integers in of()', () => {
    expect(() => Fraction.of(1, 0)).toThrow(RangeError);
    expect(() => Fraction.of(0.5)).toThrow(RangeError);
  });

  it('reads JS numbers through their decimal form, exactly', () => {
    expect(s(Fraction.from(0.1))).toBe('1/10');
    expect(s(Fraction.from(-0.25))).toBe('-1/4');
    expect(s(Fraction.from(1e-7))).toBe('1/10000000');
    expect(Fraction.from(0.1).add(0.2).eq(Fraction.from(0.3))).toBe(true); // 0.1 + 0.2 = 0.3 exactly
    expect(() => Fraction.from(Infinity)).toThrow(RangeError);
  });

  it('handles numbers far beyond the double range', () => {
    const big = Fraction.of(10n ** 40n, 3n);
    expect(big.mul(3).eq(Fraction.of(10n ** 40n))).toBe(true);
    expect(big.toNumber()).toBeCloseTo(3.3333333333333335e39, -25);
  });
});

describe('Fraction: arithmetic', () => {
  it('adds, subtracts, multiplies and divides', () => {
    expect(s(frac(1, 2).add(frac(1, 3)))).toBe('5/6');
    expect(s(frac(1, 2).sub(frac(3, 4)))).toBe('-1/4');
    expect(s(frac(2, 3).mul(frac(9, 4)))).toBe('3/2');
    expect(s(frac(2, 3).div(frac(4, 9)))).toBe('3/2');
    expect(s(frac(-3, 5).neg())).toBe('3/5');
    expect(s(frac(-3, 5).abs())).toBe('3/5');
    expect(s(frac(-3, 5).inv())).toBe('-5/3');
  });

  it('accepts plain numbers and strings as operands', () => {
    expect(s(frac(1, 4).add(1))).toBe('5/4');
    expect(s(frac(1, 4).mul('0.5'))).toBe('1/8');
  });

  it('throws on division by zero', () => {
    expect(() => frac(1).div(0)).toThrow(RangeError);
    expect(() => Fraction.ZERO.inv()).toThrow(RangeError);
  });

  it('compares exactly', () => {
    expect(frac(1, 3).cmp(frac(1, 3))).toBe(0);
    expect(frac(1, 3).cmp(frac(1, 2))).toBe(-1);
    expect(frac(-1, 3).cmp(frac(-1, 2))).toBe(1);
    expect(frac(2, 4).eq(frac(1, 2))).toBe(true);
    expect(frac(1, 3).lt(0.34)).toBe(true);
    expect(frac(1, 3).gte(frac(1, 3))).toBe(true);
    expect(frac(-2).sign()).toBe(-1);
  });

  it('sums and takes min / max', () => {
    expect(s(Fraction.sum([frac(1, 3), frac(1, 3), frac(1, 3)]))).toBe('1');
    expect(s(Fraction.sum([]))).toBe('0');
    expect(s(Fraction.max(frac(1, 3), frac(1, 2), frac(-4)))).toBe('1/2');
    expect(s(Fraction.min(frac(1, 3), frac(1, 2), frac(-4)))).toBe('-4');
    expect(() => Fraction.max()).toThrow(RangeError);
  });
});

describe('Fraction: parse', () => {
  it.each([
    ['0.25', '1/4'],
    ['1/4', '1/4'],
    ['-3', '-3'],
    ['+3', '3'],
    ['  7  ', '7'],
    ['-0.5', '-1/2'],
    ['-.5', '-1/2'],
    ['2.', '2'],
    ['-3/8', '-3/8'],
    ['6/-4', '-3/2'],
    ['0.5/2', '1/4'],
    ['1e3', '1000'],
    ['2.5E-2', '1/40'],
    ['10000', '10000'],
    ['0', '0'],
    ['-0', '0'],
  ])('parse(%j) = %s', (input, out) => {
    expect(s(Fraction.parse(input))).toBe(out);
  });

  it.each(['', '  ', 'abc', '1/0', '1/2/3', '1..2', '.', '-', '1,5', '0x10', '1/ ', 'NaN'])('rejects %j', (input) => {
    expect(() => Fraction.parse(input)).toThrow(FractionParseError);
    expect(Fraction.tryParse(input)).toBeNull();
  });

  it('explains the problem in the error message', () => {
    expect(() => Fraction.parse('1/0')).toThrow(/denominator is 0/);
    expect(() => Fraction.parse('abc')).toThrow(/fraction like 1\/4/);
  });
});

describe('Fraction: display', () => {
  it('toString', () => {
    expect(frac(1, 10).toString()).toBe('1/10');
    expect(frac(-3).toString()).toBe('-3');
    expect(`${frac(7, 2)}`).toBe('7/2');
  });

  it('toLatex', () => {
    expect(frac(1, 10).toLatex()).toBe('\\tfrac{1}{10}');
    expect(frac(-1, 4).toLatex()).toBe('-\\tfrac{1}{4}');
    expect(frac(-3).toLatex()).toBe('-3');
  });

  it('toDecimal rounds and drops trailing zeros', () => {
    expect(frac(1, 3).toDecimal()).toBe('0.333');
    expect(frac(2, 3).toDecimal()).toBe('0.667');
    expect(frac(-2, 3).toDecimal()).toBe('-0.667');
    expect(frac(1, 4).toDecimal()).toBe('0.25');
    expect(frac(5).toDecimal()).toBe('5');
    expect(frac(-1, 10000).toDecimal()).toBe('0');
    expect(frac(1, 8).toDecimal(2)).toBe('0.13');
  });

  it('toDisplay adds the decimal only for non-integers', () => {
    expect(frac(1, 3).toDisplay()).toBe('1/3 (0.333)');
    expect(frac(4).toDisplay()).toBe('4');
  });

  it('toNumber and JSON', () => {
    expect(frac(1, 4).toNumber()).toBe(0.25);
    expect(JSON.stringify({ p: frac(1, 3) })).toBe('{"p":"1/3"}');
  });
});
