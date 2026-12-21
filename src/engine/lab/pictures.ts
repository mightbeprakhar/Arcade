import { Fraction } from './fraction';
import { colPay, rowPay, type Game } from './normalForm';

/*
 * Exact geometry for the Lab's pictures. The components only scale these points onto an SVG.
 */

export type Pt = [Fraction, Fraction];
export type Segment = [Pt, Pt];

/**
 * 2 × 2 best-response correspondences in the unit square, x = p = P(Row plays its 2nd strategy),
 * y = q = P(Column plays its 2nd strategy). Each player's correspondence is a list of segments;
 * `all` is true when that player is indifferent everywhere (the whole square).
 */
export type BRDiagram = { row: { segments: Segment[]; all: boolean }; col: { segments: Segment[]; all: boolean } };

const F0 = Fraction.ZERO;
const F1 = Fraction.ONE;

/**
 * d(t) = (1 − t)·d0 + t·d1 is the gain from switching to the 2nd strategy when the opponent plays its 2nd with probability t.
 * Returns the segments of the best-response graph along t, as (t, br) pairs: br = 1 where d > 0, 0 where d < 0,
 * and the whole range [0, 1] at points where d = 0.
 */
function brAlong(d0: Fraction, d1: Fraction): { segments: [[Fraction, Fraction], [Fraction, Fraction]][]; all: boolean } {
  if (d0.isZero() && d1.isZero()) return { segments: [], all: true };
  const breaks = [F0, F1];
  if (d0.sign() * d1.sign() < 0) breaks.splice(1, 0, d0.div(d0.sub(d1)));
  const d = (t: Fraction) => F1.sub(t).mul(d0).add(t.mul(d1));
  const segments: [[Fraction, Fraction], [Fraction, Fraction]][] = [];
  for (let i = 0; i + 1 < breaks.length; i++) {
    const [a, b] = [breaks[i], breaks[i + 1]];
    const s = d(a.add(b).div(2)).sign();
    const br = s > 0 ? F1 : F0;
    if (s !== 0) segments.push([[a, br], [b, br]]);
  }
  for (const t of breaks) if (d(t).isZero()) segments.push([[t, F0], [t, F1]]);
  return { segments, all: false };
}

export function brDiagram(g: Game): BRDiagram {
  if (g.rowNames.length !== 2 || g.colNames.length !== 2) throw new RangeError('The best-response diagram is for 2 × 2 games');
  // Row: gain from 2nd row strategy as a function of q.
  const r = brAlong(rowPay(g, 1, 0).sub(rowPay(g, 0, 0)), rowPay(g, 1, 1).sub(rowPay(g, 0, 1)));
  // Column: gain from 2nd column strategy as a function of p.
  const c = brAlong(colPay(g, 0, 1).sub(colPay(g, 0, 0)), colPay(g, 1, 1).sub(colPay(g, 1, 0)));
  return {
    // Row's graph: q runs along y, Row's choice p along x.
    row: { segments: r.segments.map(([[t0, b0], [t1, b1]]) => [[b0, t0], [b1, t1]] as Segment), all: r.all },
    // Column's graph: p runs along x, Column's choice q along y.
    col: { segments: c.segments.map(([[t0, b0], [t1, b1]]) => [[t0, b0], [t1, b1]] as Segment), all: c.all },
  };
}

/** A straight line over x ∈ [0, 1], given by its values at x = 0 and x = 1. */
export type Line = { label: string; at0: Fraction; at1: Fraction };
export type Envelope = {
  lines: Line[];
  /** the envelope as a polyline from x = 0 to x = 1 */
  points: Pt[];
  /** for a lower envelope: its highest point; for an upper envelope: its lowest point */
  extreme: Pt;
};

const lineAt = (l: Line, x: Fraction) => F1.sub(x).mul(l.at0).add(x.mul(l.at1));

/** Lower (min) or upper (max) envelope of the lines, exactly. Breakpoints can only be at line crossings. */
export function envelope(lines: Line[], kind: 'min' | 'max'): Envelope {
  const xs: Fraction[] = [F0, F1];
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i];
      const b = lines[j];
      const den = a.at0.sub(a.at1).sub(b.at0).add(b.at1);
      if (den.isZero()) continue;
      const x = a.at0.sub(b.at0).div(den);
      if (x.gt(0) && x.lt(1) && !xs.some((y) => y.eq(x))) xs.push(x);
    }
  xs.sort((a, b) => a.cmp(b));
  const env = (x: Fraction) => (kind === 'min' ? Fraction.min : Fraction.max)(...lines.map((l) => lineAt(l, x)));
  const points = xs.map((x) => [x, env(x)] as Pt);
  let extreme = points[0];
  for (const p of points) if (kind === 'min' ? p[1].gt(extreme[1]) : p[1].lt(extreme[1])) extreme = p;
  return { lines, points, extreme };
}

/**
 * 2 × n: Row mixes x = P(Row plays its 1st strategy). Each Column strategy gives Row a payoff line;
 * the lower envelope is what Row can guarantee, and its peak is Row's best guarantee (maximin) with a mixed strategy.
 */
export function rowGuarantee(g: Game): Envelope {
  if (g.rowNames.length !== 2) throw new RangeError('Needs exactly two row strategies');
  const lines = g.colNames.map((label, c) => ({ label, at0: rowPay(g, 1, c), at1: rowPay(g, 0, c) }));
  return envelope(lines, 'min');
}

/**
 * m × 2: Column mixes x = P(Column plays its 1st strategy). Each Row strategy gives a payoff line;
 * the upper envelope is Row's best-response payoff.
 */
export function rowBestReplyLines(g: Game): Envelope {
  if (g.colNames.length !== 2) throw new RangeError('Needs exactly two column strategies');
  const lines = g.rowNames.map((label, r) => ({ label, at0: rowPay(g, r, 1), at1: rowPay(g, r, 0) }));
  return envelope(lines, 'max');
}
