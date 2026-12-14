/** Small DOM helpers shared by the HUD, the menus and the touch controls. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Light markup for the game's own strings: `[F]` becomes a key cap and
 * `_word_` is set in italics. The text is escaped first.
 */
export function rich(text: string): string {
  return escapeHtml(text)
    .replace(/\[([^\]]{1,14})\]/g, '<kbd>$1</kbd>')
    .replace(/_([^_]+)_/g, '<em>$1</em>');
}

export function setRich(node: HTMLElement, text: string): void {
  node.innerHTML = rich(text);
}

/** The wheel that marks objectives throughout the game. */
export const CHAKRA_SVG =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.4"/>' +
  '<circle cx="16" cy="16" r="3.2" fill="currentColor"/>' +
  '<path d="M16 4v24M4 16h24M7.5 7.5l17 17M24.5 7.5l-17 17" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>';

const ICON_PATHS: Record<string, string> = {
  // a plain shaft
  arrow: '<path d="M5 27 25 7M25 7h-8M25 7v8" /><path d="M5 27l5-1M5 27l1-5" />',
  // a flame
  agneya: '<path d="M16 3c1 6 8 8 8 16a8 8 0 0 1-16 0c0-4 2-6 4-9 1 3 2 4 4 4 0-4-1-7 0-11z" />',
  // gusts
  vayavya: '<path d="M4 11h15a4 4 0 1 0-4-4M4 17h21a4 4 0 1 1-4 4M4 23h10" />',
  // waves
  varuna: '<path d="M3 12c3-4 6-4 9 0s6 4 9 0 5-3 8-1M3 20c3-4 6-4 9 0s6 4 9 0 5-3 8-1" />',
  // one form become many
  tvashtra: '<circle cx="16" cy="9" r="3.5"/><path d="M9 27c0-6 3-10 7-10s7 4 7 10" /><path d="M5 22c0-4 1.5-7 4-8M27 22c0-4-1.5-7-4-8" opacity=".6"/>',
  // the thunderbolt
  aindra: '<path d="M18 3 8 18h7l-2 11 11-16h-7z" />',
  gandiva:
    '<path d="M9 4c9 3 13 9 13 12s-4 9-13 12" /><path d="M9 4v24" stroke-width="1.2" /><path d="M9 16h17M22 12l4 4-4 4" /><path d="M6 14l3 2-3 2" />',
  conch: '<path d="M7 10c6-6 17-4 18 5s-8 13-14 9c-4-3-3-9 2-10 4-1 7 2 5 5" />',
};

export function icon(name: string): string {
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] ?? ''}</svg>`;
}
