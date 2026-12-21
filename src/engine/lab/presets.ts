import type { Bimatrix } from '../bimatrix';
import { chickenGame } from '../chicken';
import { advertisingGame } from '../advertising';

/**
 * Ready-made games for the Lab. Payoffs are kept as the text a person would type, so a preset loads
 * straight into the editor. The arcade's own games are read from their engines, never retyped.
 */
export type NormalPreset = {
  id: string;
  name: string;
  /** one line on what to notice */
  blurb: string;
  players: [string, string];
  rows: string[];
  cols: string[];
  /** cells[i][j] = [row payoff, column payoff] as text */
  cells: [string, string][][];
};

function fromBimatrix(id: string, name: string, blurb: string, b: Bimatrix): NormalPreset {
  return {
    id,
    name,
    blurb,
    players: [b.rowPlayer, b.colPlayer],
    rows: [...b.rowLabels],
    cols: [...b.colLabels],
    cells: b.payoffs.map((row) => row.map(([x, y]) => [String(x), String(y)] as [string, string])),
  };
}

function preset(id: string, name: string, blurb: string, players: [string, string], rows: string[], cols: string[], cells: (number | string)[][][]): NormalPreset {
  return { id, name, blurb, players, rows, cols, cells: cells.map((row) => row.map(([x, y]) => [String(x), String(y)] as [string, string])) };
}

export const NORMAL_PRESETS: NormalPreset[] = [
  fromBimatrix('pd', 'Prisoner’s Dilemma (Advertising, ₹k)', 'Ad is dominant for both shops, yet both saving pays more.', { ...advertisingGame(), rowPlayer: 'Shop A', colPlayer: 'Shop B' }),
  fromBimatrix('chicken', 'Chicken', 'Two pure equilibria where one driver swerves, plus a risky mix.', chickenGame(false)),
  fromBimatrix('truck', 'Truck vs car', 'Same game, but the truck fears a crash less. Watch whose mix changes.', chickenGame(true)),
  preset('stag', 'Stag Hunt', 'Cooperation pays most, but hunting hare is safe: payoff dominance vs risk dominance.', ['Hunter A', 'Hunter B'], ['Stag', 'Hare'], ['Stag', 'Hare'], [
    [[4, 4], [0, 3]],
    [[3, 0], [3, 3]],
  ]),
  preset('bos', 'Battle of the Sexes', 'Both want to be together, but each prefers a different evening.', ['Partner A', 'Partner B'], ['Opera', 'Football'], ['Opera', 'Football'], [
    [[2, 1], [0, 0]],
    [[0, 0], [1, 2]],
  ]),
  preset('mp', 'Matching Pennies', 'Pure conflict, no pure equilibrium: both must randomise 50/50.', ['Matcher', 'Mismatcher'], ['Heads', 'Tails'], ['Heads', 'Tails'], [
    [[1, -1], [-1, 1]],
    [[-1, 1], [1, -1]],
  ]),
  preset('rps', 'Rock–Paper–Scissors', 'Zero-sum and symmetric: one third each, value 0.', ['Player A', 'Player B'], ['Rock', 'Paper', 'Scissors'], ['Rock', 'Paper', 'Scissors'], [
    [[0, 0], [-1, 1], [1, -1]],
    [[1, -1], [0, 0], [-1, 1]],
    [[-1, 1], [1, -1], [0, 0]],
  ]),
  preset('hawkdove', 'Hawk–Dove (V = 2, C = 4)', 'Fighting over a prize worth 2 at a cost of 4: Hawk with probability V/C = 1/2.', ['Animal A', 'Animal B'], ['Hawk', 'Dove'], ['Hawk', 'Dove'], [
    [[-1, -1], [2, 0]],
    [[0, 2], [1, 1]],
  ]),
  preset('3x3', '3 × 3 example (IESDS)', 'Dominated strategies fall away round by round until one cell is left.', ['Row', 'Column'], ['Top', 'Middle', 'Bottom'], ['Left', 'Centre', 'Right'], [
    [[4, 3], [5, 1], [6, 2]],
    [[2, 1], [8, 4], [3, 6]],
    [[3, 0], [9, 6], [2, 8]],
  ]),
];

export const presetById = (id: string) => NORMAL_PRESETS.find((p) => p.id === id);
