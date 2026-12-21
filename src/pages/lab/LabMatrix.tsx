import type { BestResponses, Cell, Game } from '../../engine/lab/normalForm';
import { COL, EFFICIENT, NASH, ROW } from './bits';

const has = (cells: Cell[] | undefined, r: number, c: number) => !!cells?.some((x) => x.r === r && x.c === c);

/**
 * Any m × n payoff matrix, in the same look as the arcade's PayoffMatrix: Row's payoff in blue, Column's in red,
 * best responses underlined, Nash cells framed in gold. Removed rows / columns (IESDS) are greyed out.
 * Wide games scroll sideways inside the box instead of widening the page.
 */
export function LabMatrix({
  game,
  players = ['Row', 'Column'],
  br,
  nash,
  efficient,
  goneRows,
  goneCols,
  caption,
}: {
  game: Game;
  players?: [string, string];
  br?: BestResponses;
  nash?: Cell[];
  efficient?: Cell[];
  goneRows?: Set<number>;
  goneCols?: Set<number>;
  caption?: string;
}) {
  const ul = { textDecoration: 'underline', textUnderlineOffset: 6, textDecorationThickness: 3 } as const;
  return (
    <div className="overflow-x-auto pb-2">
      <table className="mx-auto border-separate" style={{ borderSpacing: 8 }}>
        {caption && <caption className="pb-2 text-left text-base text-ink-3">{caption}</caption>}
        <thead>
          <tr>
            <th />
            <th colSpan={game.colNames.length} className="pb-1 text-center font-pixel text-xs font-normal" style={{ color: COL }}>
              {players[1]}
            </th>
          </tr>
          <tr>
            <th className="pr-2 text-right font-pixel text-xs font-normal" style={{ color: ROW }}>
              {players[0]}
            </th>
            {game.colNames.map((name, c) => (
              <th key={c} className={`min-w-[6rem] px-2 text-center text-lg font-bold ${goneCols?.has(c) ? 'text-ink-3 line-through' : 'text-ink'}`}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {game.rowNames.map((name, r) => (
            <tr key={r}>
              <th className={`whitespace-nowrap pr-2 text-right text-lg font-bold ${goneRows?.has(r) ? 'text-ink-3 line-through' : 'text-ink'}`}>{name}</th>
              {game.colNames.map((_, c) => {
                const [a, b] = game.payoffs[r][c];
                const gone = goneRows?.has(r) || goneCols?.has(c);
                const isNash = has(nash, r, c);
                const isEff = has(efficient, r, c);
                return (
                  <td
                    key={c}
                    className={`relative whitespace-nowrap border-4 px-4 py-3 text-center ${gone ? 'border-black bg-night opacity-40' : 'border-black bg-deep'}`}
                    style={isNash ? { outline: `4px solid ${NASH}`, outlineOffset: 2 } : isEff ? { outline: `4px dashed ${EFFICIENT}`, outlineOffset: 2 } : undefined}
                  >
                    <span className="font-mono text-4xl leading-none">
                      <span style={{ color: ROW, ...(br?.row[c].includes(r) ? ul : {}) }}>{a.toString()}</span>
                      <span className="text-ink-3">, </span>
                      <span style={{ color: COL, ...(br?.col[r].includes(c) ? ul : {}) }}>{b.toString()}</span>
                    </span>
                    {isNash && <span className="mt-1 block font-pixel text-xs text-gold">NASH</span>}
                    {!isNash && isEff && <span className="mt-1 block font-pixel text-xs" style={{ color: EFFICIENT }}>EFFICIENT</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
