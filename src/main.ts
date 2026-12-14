import './styles.css';

const boot = document.getElementById('boot');
const bootState = document.getElementById('boot-state');
/** A phone held upright, with a finger for a pointer. */
const UPRIGHT = '(orientation: portrait) and (max-width: 640px) and (pointer: coarse)';

/**
 * The opening painting lies behind the loading screen and behind the hint to turn the phone, and is
 * taken away when the game itself is to be seen. It is the same file the home page shows.
 */
function opening(shown: boolean): void {
  document.getElementById('opening')?.classList.toggle('gone', !shown);
}

/** Is the hint to turn the phone up? Then the painting stays behind it. */
function hintUp(): boolean {
  const hint = document.getElementById('rotate');
  if (!hint || hint.classList.contains('skipped') || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(UPRIGHT).matches;
}

function bootFailed(message: string): void {
  boot?.classList.add('failed');
  if (bootState) bootState.textContent = message;
}

function bootDone(): void {
  opening(hintUp());
  if (!boot) {
    document.body.classList.remove('booting');
    return;
  }
  boot.classList.add('gone');
  // The hint to turn the phone waits for the loading screen to fade out, so that the two
  // are never drawn one on top of the other.
  window.setTimeout(() => {
    boot.remove();
    document.body.classList.remove('booting');
  }, 900);
}

/**
 * Ask for every face of the bundled typeface up front. A browser fetches a face only when text
 * that needs it is drawn, so without this the first Sanskrit line would flash in a fallback font.
 */
function loadFonts(): Promise<unknown> {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts) return Promise.resolve();
  const faces: ReadonlyArray<readonly [font: string, sample: string]> = [
    ['16px Tiro', 'a'],
    ['16px Tiro', '\u0101'], // a with macron: the Latin Extended face, for transliterated Sanskrit
    ['16px Tiro', '\u0905'], // Devanagari letter a
    ['italic 16px Tiro', 'a'],
    ['italic 16px Tiro', '\u0101'],
  ];
  return Promise.all(faces.map(([font, sample]) => fonts.load(font, sample))).catch(() => undefined);
}

/**
 * A phone held upright is shown a hint to turn it (see #rotate in the stylesheet). If the phone
 * is turned upright in the middle of play, the game waits rather than run on behind the hint.
 */
function watchUpright(game: { pause(): void }): void {
  const hint = document.getElementById('rotate');
  if (!hint || typeof window.matchMedia !== 'function') return;
  const upright = window.matchMedia(UPRIGHT);
  upright.addEventListener('change', () => {
    if (upright.matches && !hint.classList.contains('skipped')) game.pause();
    opening(hintUp());
  });
  document.getElementById('rotate-skip')?.addEventListener('click', () => {
    hint.classList.add('skipped');
    opening(false);
  });
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV && (params.has('gallery') || params.has('cast'))) {
    // The art gallery and the cast sheet used while building the models and the docs;
    // not part of the game, and left out of the build.
    await loadFonts();
    if (params.has('cast')) await import('./dev/cast');
    else await import('./dev/gallery');
    bootDone();
    return;
  }

  const canvas = document.getElementById('game');
  const ui = document.getElementById('ui');
  if (!(canvas instanceof HTMLCanvasElement) || !ui) {
    bootFailed('The page did not load completely. Please reload.');
    return;
  }

  const { Game } = await import('./core/Game');
  let game: InstanceType<typeof Game>;
  try {
    game = new Game(canvas, ui);
  } catch (err) {
    console.error(err);
    bootFailed('This game needs WebGL. Please turn on hardware acceleration, or try another browser.');
    return;
  }
  (window as unknown as { __gandiva: unknown }).__gandiva = game.debugApi();
  // Let the fonts arrive (they are small) so no screen is first drawn in a fallback face, but never wait long.
  await Promise.race([loadFonts(), new Promise((r) => setTimeout(r, 1500))]);
  game.draw();
  game.start();
  watchUpright(game);
  bootDone();
}

main().catch((err: unknown) => {
  console.error(err);
  bootFailed('Something went wrong while loading. Please reload the page.');
});
