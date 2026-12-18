import './styles.css';

const boot = document.getElementById('boot');
const bootState = document.getElementById('boot-state');
/** A phone held upright, with a finger for a pointer. */
const UPRIGHT = '(orientation: portrait) and (max-width: 640px) and (pointer: coarse)';

/**
 * The opening painting lies behind the loading screen and behind the hint to turn the phone, and is
 * taken away when the game itself is to be seen. It is the same file the home page shows.
 */
const openingPic = document.getElementById('opening');
const openingAt = openingPic ? { parent: openingPic.parentNode, next: openingPic.nextSibling } : null;
let openingOut = 0;
function opening(shown: boolean): void {
  if (!openingPic || !openingAt?.parent) return;
  window.clearTimeout(openingOut);
  if (shown) {
    // put back, if it was taken out: a <picture> chooses its file again when it returns
    if (!openingPic.isConnected) openingAt.parent.insertBefore(openingPic, openingAt.next);
    openingPic.classList.remove('gone');
    return;
  }
  openingPic.classList.add('gone');
  // Once faded, it leaves the page. Left in it, the <picture> would fetch the other cut of the painting
  // the moment the phone was turned, a file that is then never shown.
  openingOut = window.setTimeout(() => openingPic.remove(), 800);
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

/**
 * The cheat. ?cheat in the address, or "gandiva" typed on the keyboard, opens every chapter; with it on,
 * "jaya" typed in play wins the chapter (the pause menu offers the same, for a phone).
 */
function watchCheat(game: { enableCheat(): void; winChapter(): void }, params: URLSearchParams): void {
  if (params.has('cheat')) game.enableCheat();
  let typed = '';
  window.addEventListener('keydown', (e) => {
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
    typed = (typed + e.key.toLowerCase()).slice(-12);
    if (typed.endsWith('gandiva')) {
      typed = '';
      game.enableCheat();
    } else if (typed.endsWith('jaya')) {
      typed = '';
      game.winChapter();
    }
  });
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV && (params.has('gallery') || params.has('cast') || params.has('motion'))) {
    // The art gallery and the cast sheet used while building the models and the docs;
    // not part of the game, and left out of the build.
    await loadFonts();
    if (!params.has('clay')) await (await import('./art/models')).loadModels(false);
    if (!params.has('coded')) await (await import('./art/clips')).loadClips();
    if (params.has('cast')) await import('./dev/cast');
    else if (params.has('motion')) await import('./dev/motion');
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

  // The Blender-made hero body comes with the game's code; phones take the lighter cut.
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  // the motion capture is not waited for: figures move with the coded motion until it arrives
  void import('./art/clips').then((c) => c.loadClips()).catch(() => undefined);
  const [{ Game }] = await Promise.all([
    import('./core/Game'),
    // at most a few seconds: on a slow line the game starts with the sculpted body rather than wait
    import('./art/models').then((m) =>
      Promise.race([m.loadModels(coarse), new Promise((done) => window.setTimeout(done, 4000))]).then(() => m.closeModels()),
    ),
  ]);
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
  watchCheat(game, params);
  bootDone();
}

main().catch((err: unknown) => {
  console.error(err);
  bootFailed('Something went wrong while loading. Please reload the page.');
});
