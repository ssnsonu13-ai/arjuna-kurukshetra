/**
 * The shared tally: every arrow any player looses, added together in the
 * Firebase database (stats/arrows). The sign-in screen installs the link;
 * without it (dev, tests, login off) every call here does nothing.
 */
export interface TallyLink {
  add(n: number): Promise<void>;
  read(): Promise<number | null>;
}

declare global {
  // eslint-disable-next-line no-var
  var __gandivaTally: TallyLink | undefined;
}

let pending = 0;
let timer = 0;

/** Count one loosed arrow; sent in batches so a long fight costs few writes. */
export function tallyArrow(): void {
  if (!globalThis.__gandivaTally) return;
  pending++;
  if (pending >= 25) flushTally();
  else if (!timer) timer = window.setTimeout(flushTally, 60_000);
}

export function flushTally(): void {
  if (timer) { clearTimeout(timer); timer = 0; }
  const link = globalThis.__gandivaTally;
  if (!link || pending <= 0) return;
  const n = Math.min(pending, 500);
  pending -= n;
  link.add(n).catch(() => { /* the tally is a nicety; play goes on */ });
}

/** The total so far, or null when it cannot be read. */
export function readTally(): Promise<number | null> {
  const link = globalThis.__gandivaTally;
  return link ? link.read().catch(() => null) : Promise.resolve(null);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushTally(); });
  window.addEventListener('pagehide', flushTally);
}
