declare global {
  interface Window {
    gandivaCount?: (name: string) => void;
  }
}

/** One event on the visit-count dashboard (set up by the page itself, and silent off the published site). */
export function count(name: string): void {
  try {
    window.gandivaCount?.(name);
  } catch {
    // counting must never stop the game
  }
}
