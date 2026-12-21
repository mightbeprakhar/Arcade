import { useState, type ReactNode } from 'react';
import type { Fraction } from '../../engine/lab/fraction';
import { BLUE, GOLD, RED } from '../../components/ui';

export const ROW = BLUE;
export const COL = RED;
export const NASH = GOLD;
export const EFFICIENT = '#47c9a8';

/** An exact value, with its decimal in brackets when it is not a whole number: 1/3 (0.333). */
export function Frac({ f, decimal = true, className = '' }: { f: Fraction; decimal?: boolean; className?: string }) {
  return (
    <span className={`whitespace-nowrap font-mono leading-none ${className}`}>
      {f.toString()}
      {decimal && !f.isInteger() && <span className="ml-1 text-[0.7em] text-ink-3">({f.toDecimal()})</span>}
    </span>
  );
}

/** A solution panel with a numbered heading that opens and closes on click (no hover-only controls). */
export function Panel({ n, title, children, defaultOpen = true, id }: { n?: number; title: string; children: ReactNode; defaultOpen?: boolean; id?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="panel" id={id}>
      <h3>
        <button
          className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm focus:outline-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold sm:px-6"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {n !== undefined && <span className="grid h-8 w-8 shrink-0 place-items-center border-4 border-black bg-gold text-xs text-black">{n}</span>}
          <span className="flex-1 text-ink">{title.toUpperCase()}</span>
          <span className="text-ink-3" aria-hidden>
            {open ? '▼' : '▶'}
          </span>
        </button>
      </h3>
      {open && <div className="space-y-4 border-t-4 border-black px-4 pb-6 pt-4 sm:px-6">{children}</div>}
    </section>
  );
}

/** Plain-language working, one sentence per line. */
export function Steps({ steps }: { steps: { text: string }[] }) {
  return (
    <ol className="space-y-2 text-lg leading-snug text-ink-2">
      {steps
        .filter((s) => s.text)
        .map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-2 h-3 w-3 shrink-0 bg-ink-3" aria-hidden />
            <span>{s.text}</span>
          </li>
        ))}
    </ol>
  );
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' }) {
  const cls = tone === 'error' ? 'bg-red text-black' : tone === 'warn' ? 'bg-gold text-black' : 'bg-cream text-paperink';
  return <p className={`border-4 border-black px-4 py-3 text-lg leading-snug shadow-hard-sm ${cls}`}>{children}</p>;
}
