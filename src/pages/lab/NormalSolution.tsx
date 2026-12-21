import { useMemo, useState } from 'react';
import { MathBlock, type MathLine } from '../../components/MathBlock';
import type { Analysis } from '../../engine/lab/analyze';
import type { Step } from '../../engine/lab/normalForm';
import { Frac, Note, Panel, Steps } from './bits';
import { LabMatrix } from './LabMatrix';
import { BRPicture, EnvelopePicture } from './Pictures';

/** Turns a derivation into MathBlock lines: sentences become notes, equations become KaTeX lines. */
export function derivationLines(steps: Step[]): MathLine[] {
  const lines: MathLine[] = [];
  for (const s of steps) {
    if (s.text && s.latex) {
      lines.push({ tex: [], note: s.text });
      lines.push({ tex: s.latex });
    } else if (s.latex) lines.push({ tex: s.latex });
    else if (s.text) lines.push({ tex: [], note: s.text });
  }
  return lines;
}

export function NormalSolution({ a, players }: { a: Analysis; players: [string, string] }) {
  const g = a.game;
  const eqs = a.mixed.result.equilibria;
  const pureCells = a.pure.result;
  const [round, setRound] = useState(0);
  const [selected, setSelected] = useState(0);
  const rounds = a.elim.result.rounds;
  const gone = useMemo(() => {
    const rows = new Set<number>();
    const cols = new Set<number>();
    for (const rd of rounds.slice(0, round)) for (const d of rd.removed) (d.player === 'row' ? rows : cols).add(d.dominated);
    return { rows, cols };
  }, [rounds, round]);
  const elimSteps = a.elim.steps.filter((s) => {
    const m = /^Round (\d+)\./.exec(s.text);
    return m ? Number(m[1]) <= round : round === rounds.length;
  });
  const eq = eqs[selected] ?? eqs[0];

  return (
    <div className="space-y-6">
      <Panel n={1} title="Summary">
        <div className="flex flex-wrap gap-2">
          {a.labels.result.length ? (
            a.labels.result.map((l) => (
              <span key={l} className="chip bg-gold text-black">
                {l.toUpperCase()}
              </span>
            ))
          ) : (
            <span className="chip">NO CLASSIC SHAPE</span>
          )}
          <span className="chip">
            {eqs.length} EQUILIBRI{eqs.length === 1 ? 'UM' : 'A'}
          </span>
        </div>
        <p className="text-2xl leading-snug text-ink">{a.verdict}</p>
        {a.labels.result.length > 0 && <Steps steps={a.labels.steps} />}
        {a.risk.result && <Steps steps={a.risk.steps} />}
      </Panel>

      <Panel n={2} title="Best responses">
        <LabMatrix game={g} players={players} br={a.br.result} nash={pureCells} caption="Underlined: best response to the other player's strategy. Gold frame: both underlined, a pure Nash equilibrium." />
        <Steps steps={[...a.br.steps, ...a.pure.steps]} />
      </Panel>

      <Panel n={3} title="Dominance and IESDS">
        <Steps steps={a.dom.steps} />
        <LabMatrix game={g} players={players} goneRows={gone.rows} goneCols={gone.cols} caption={rounds.length ? `After round ${round} of ${rounds.length}` : undefined} />
        {rounds.length > 0 && (
          <div className="flex flex-wrap items-center gap-4">
            <button className="btn-ghost" disabled={round === 0} onClick={() => setRound((r) => Math.max(0, r - 1))}>
              ◀ BACK
            </button>
            <button className="btn-primary" disabled={round === rounds.length} onClick={() => setRound((r) => Math.min(rounds.length, r + 1))}>
              {round === rounds.length ? 'ALL ROUNDS DONE' : `ELIMINATE ROUND ${round + 1} ▶`}
            </button>
            <span className="font-pixel text-xs text-ink-3">
              {round}/{rounds.length}
            </span>
          </div>
        )}
        <Steps steps={elimSteps} />
      </Panel>

      <Panel n={4} title="All equilibria">
        {a.mixed.result.degenerate && <Note tone="warn">{a.mixed.steps.at(-1)!.text}</Note>}
        <Steps steps={a.mixed.steps.slice(0, 1)} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-4 border-black text-left">
            <thead className="bg-deep">
              <tr className="font-pixel text-xs text-ink-3">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">{players[0].toUpperCase()} MIX</th>
                <th className="px-3 py-2">{players[1].toUpperCase()} MIX</th>
                <th className="px-3 py-2">PAYOFFS</th>
              </tr>
            </thead>
            <tbody>
              {eqs.map((e, i) => (
                <tr key={i} className={`border-t-4 border-black ${i === selected ? 'bg-panel2' : 'bg-panel'}`}>
                  <td className="px-3 py-2">
                    <button
                      className={`chip ${i === selected ? 'bg-gold text-black' : ''}`}
                      aria-pressed={i === selected}
                      aria-label={`Show how equilibrium ${i + 1} is derived`}
                      onClick={() => setSelected(i)}
                    >
                      {i + 1} {e.pure ? 'PURE' : 'MIXED'}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-lg">
                    <Mix names={g.rowNames} xs={e.p} support={e.rowSupport} />
                  </td>
                  <td className="px-3 py-2 text-lg">
                    <Mix names={g.colNames} xs={e.q} support={e.colSupport} />
                  </td>
                  <td className="px-3 py-2 text-2xl">
                    (<Frac f={e.rowValue} />, <Frac f={e.colValue} />)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {eq && <MathBlock key={selected} title={`How equilibrium ${selected + 1} is found`} lines={derivationLines(eq.derivation)} />}
      </Panel>

      <Panel n={5} title="Pareto and security levels">
        <LabMatrix game={g} players={players} nash={pureCells} efficient={a.pareto.result} caption="Dashed teal: Pareto efficient (no other cell is better for one player without being worse for the other)." />
        <Steps steps={a.pareto.steps.slice(-1)} />
        <Steps steps={a.security.steps} />
        {a.security.result.zeroSum && (
          <p className="text-2xl text-ink">
            Value of the game for {players[0]}: <Frac f={a.security.result.zeroSum.value} className="text-4xl text-teal" />
          </p>
        )}
      </Panel>

      <Panel n={6} title="Picture">
        {a.picture?.kind === 'br' && <BRPicture game={g} diagram={a.picture.diagram} equilibria={eqs} />}
        {a.picture?.kind === 'rowGuarantee' && (
          <EnvelopePicture
            env={a.picture.envelope}
            xLabel={`x = P(Row plays ${g.rowNames[0]})`}
            envLabel="what Row can guarantee (the lower envelope)"
            extremeLabel="best guarantee"
          />
        )}
        {a.picture?.kind === 'rowBestReply' && (
          <EnvelopePicture env={a.picture.envelope} xLabel={`x = P(Column plays ${g.colNames[0]})`} envLabel="Row’s best-reply payoff (the upper envelope)" extremeLabel="lowest point" />
        )}
        {!a.picture && <p className="text-lg text-ink-3">Pictures are drawn when one player has exactly two strategies (2 × 2, 2 × n or m × 2).</p>}
      </Panel>
    </div>
  );
}

function Mix({ names, xs, support }: { names: string[]; xs: Analysis['mixed']['result']['equilibria'][number]['p']; support: number[] }) {
  if (support.length === 1) return <span className="font-bold">{names[support[0]]}</span>;
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      {support.map((i) => (
        <span key={i}>
          <Frac f={xs[i]} className="text-2xl" /> {names[i]}
        </span>
      ))}
    </span>
  );
}
