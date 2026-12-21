import { Link } from 'react-router-dom';
import { MAX_STRATS, MIN_STRATS, blankDraft, draftFromPreset, resizeDraft, type NormalDraft } from '../../engine/lab/analyze';
import { NORMAL_PRESETS, presetById } from '../../engine/lab/presets';
import { COL, ROW } from './bits';

const SIZES = Array.from({ length: MAX_STRATS - MIN_STRATS + 1 }, (_, i) => MIN_STRATS + i);

const nameInput = 'w-full min-w-[6rem] border-4 border-black bg-panel2 px-2 py-1 text-lg font-bold text-ink focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold';

/**
 * The payoff grid: two boxes per cell (Row's payoff in blue, Column's in red). Tab moves box to box,
 * left to right, then down. Invalid boxes are outlined in red with a short message under them.
 */
export function NormalEditor({
  draft,
  onChange,
  cellErrors,
  presetId,
  onPreset,
}: {
  draft: NormalDraft;
  onChange: (d: NormalDraft) => void;
  cellErrors: Record<string, string>;
  presetId: string;
  onPreset: (id: string) => void;
}) {
  const m = draft.rows.length;
  const n = draft.cols.length;
  const preset = presetById(presetId);
  const setCell = (r: number, c: number, k: 0 | 1, v: string) => {
    const cells = draft.cells.map((row) => row.map((p) => [...p] as [string, string]));
    cells[r][c][k] = v;
    onChange({ ...draft, cells });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="label">PRESET</span>
          <select
            className="mt-2 block w-full border-4 border-black bg-panel2 px-3 py-2 text-lg text-ink focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold"
            value={presetId}
            onChange={(e) => {
              const id = e.target.value;
              onPreset(id);
              if (id === 'blank') onChange(blankDraft(m, n));
              else {
                const p = presetById(id);
                if (p) onChange(draftFromPreset(p));
              }
            }}
          >
            <option value="custom">Your own game</option>
            <option value="blank">Blank {m} × {n}</option>
            {NORMAL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {preset && <span className="mt-2 block text-base text-ink-3">{preset.blurb}</span>}
        </label>
        <div className="flex flex-wrap items-end gap-4">
          <SizeSelect label="ROW STRATEGIES" value={m} onChange={(k) => onChange(resizeDraft(draft, k, n))} color={ROW} />
          <span className="pb-3 font-pixel text-sm text-ink-3">×</span>
          <SizeSelect label="COLUMN STRATEGIES" value={n} onChange={(k) => onChange(resizeDraft(draft, m, k))} color={COL} />
        </div>
      </div>

      <p className="text-base text-ink-3">
        Or play the real thing in the arcade:{' '}
        <Link className="btn-text" to="/chicken">
          GAME OF CHICKEN
        </Link>{' '}
        ·{' '}
        <Link className="btn-text" to="/advertising">
          ADVERTISING GAME
        </Link>
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {([0, 1] as const).map((k) => (
          <label key={k} className="block">
            <span className="label" style={{ color: k ? COL : ROW }}>
              {k ? 'COLUMN PLAYER' : 'ROW PLAYER'}
            </span>
            <input
              className={`${nameInput} mt-2`}
              value={draft.players[k]}
              onChange={(e) => {
                const players = [...draft.players] as [string, string];
                players[k] = e.target.value;
                onChange({ ...draft, players });
              }}
            />
          </label>
        ))}
      </div>

      <div className="overflow-x-auto border-4 border-black bg-deep p-3 sm:p-4">
        <table className="border-separate" style={{ borderSpacing: 8 }}>
          <thead>
            <tr>
              <th className="text-left text-sm text-ink-3">
                <span style={{ color: ROW }}>{draft.players[0] || 'Row'}</span> ↓ <span style={{ color: COL }}>{draft.players[1] || 'Column'}</span> →
              </th>
              {draft.cols.map((name, c) => (
                <th key={c}>
                  <input
                    aria-label={`Column strategy ${c + 1} name`}
                    className={nameInput}
                    style={{ color: COL }}
                    value={name}
                    onChange={(e) => onChange({ ...draft, cols: draft.cols.map((x, j) => (j === c ? e.target.value : x)) })}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((name, r) => (
              <tr key={r}>
                <th className="align-top">
                  <input
                    aria-label={`Row strategy ${r + 1} name`}
                    className={nameInput}
                    style={{ color: ROW }}
                    value={name}
                    onChange={(e) => onChange({ ...draft, rows: draft.rows.map((x, i) => (i === r ? e.target.value : x)) })}
                  />
                </th>
                {draft.cols.map((_, c) => (
                  <td key={c} className="border-4 border-black bg-panel p-2 align-top">
                    <div className="flex gap-2">
                      {([0, 1] as const).map((k) => {
                        const err = cellErrors[`${r},${c},${k}`];
                        const id = `cell-${r}-${c}-${k}`;
                        return (
                          <div key={k} className="w-[4.5rem]">
                            <input
                              id={id}
                              inputMode="text"
                              autoComplete="off"
                              aria-label={`${k ? 'Column' : 'Row'} payoff when Row plays ${draft.rows[r] || `R${r + 1}`} and Column plays ${draft.cols[c] || `C${c + 1}`}`}
                              aria-invalid={!!err}
                              aria-describedby={err ? `${id}-err` : undefined}
                              className={`w-full border-4 bg-deep px-2 py-1 text-center font-mono text-3xl leading-none focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold ${err ? 'border-red' : 'border-black'}`}
                              style={{ color: k ? COL : ROW }}
                              value={draft.cells[r][c][k]}
                              placeholder="0"
                              onChange={(e) => setCell(r, c, k, e.target.value)}
                            />
                            {err && (
                              <span id={`${id}-err`} className="mt-1 block text-xs leading-tight text-red">
                                {err}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-base text-ink-3">Payoffs can be whole numbers, decimals or fractions: 3, -1.5, 1/4. Each cell is (Row’s payoff, Column’s payoff).</p>
    </div>
  );
}

function SizeSelect({ label, value, onChange, color }: { label: string; value: number; onChange: (k: number) => void; color: string }) {
  return (
    <label className="block">
      <span className="label" style={{ color }}>
        {label}
      </span>
      <select
        className="mt-2 block border-4 border-black bg-panel2 px-3 py-2 font-mono text-3xl leading-none text-ink focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {SIZES.map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </select>
    </label>
  );
}
