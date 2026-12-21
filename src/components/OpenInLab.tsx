import { Link } from 'react-router-dom';

/** A small link from a game's Solve stage to the Game Lab, with this game's payoffs already loaded. */
export function OpenInLab({ to, note }: { to: string; note: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-lg text-ink-3">
      <Link to={to} className="btn-text">
        OPEN IN GAME LAB ▶
      </Link>
      <span>{note}</span>
    </p>
  );
}
