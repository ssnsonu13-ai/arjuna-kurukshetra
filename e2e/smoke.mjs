/**
 * End-to-end smoke test: plays the built game in headless Chromium.
 *
 *   npm run build && npm run e2e
 *
 * The build in dist/ is served from a sub-path (as GitHub Pages serves it), and the game is
 * opened where the site keeps it, under play/. Then:
 *   - the page must load with no console errors and no failed requests;
 *   - every menu screen must open;
 *   - a new game must start from the menu, pause and resume;
 *   - a fall must bring up the counsel screen, and "Arise" must put Arjuna back;
 *   - all five chapters must run to their end (the stages play themselves in
 *     the game's self-play mode, with the clock stepped by the test);
 *   - progress must survive a reload;
 *   - the same must hold on a phone-sized touch screen;
 *   - a phone held upright must be asked to turn, and play must wait meanwhile.
 *
 * Environment:
 *   BASE_URL        test a site that is already running instead of dist/ (the address of its home page)
 *   SLOW_MS=150     make the server here take this long over each answer, as a real one does
 *   CHROMIUM_PATH   use this browser binary
 *   E2E_SHOTS=dir   also save screenshots into this directory
 */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveDist } from './serve.mjs';

const SHOTS = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : '';
const TITLE = 'GANDIVA: Arjuna at Kurukshetra';
const CHAPTER_TITLES = ['The Despair', 'The Bed of Arrows', 'The Sworn', 'Before the Sun Sets', 'The Wheel'];

// --- a very small test harness -------------------------------------------------------------

const results = [];

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function equal(actual, expected, what) {
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );
}

async function check(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ok    ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (err) {
    results.push({ name, ok: false });
    console.log(`  FAIL  ${name}\n        ${String(err?.message ?? err).replace(/\n/g, '\n        ')}`);
  }
}

/** Messages a software-rendered headless browser prints that say nothing about the game. */
const NOISE = /GPU stall due to ReadPixels|Automatic fallback to software WebGL|swiftshader|GroupMarkerNotSet/i;

/** Open the game in a fresh browser context and collect everything that goes wrong on the page. */
async function open(browser, base, { width, height, touch = false, scale = 1, query = 'quality=low' }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    if (NOISE.test(m.text())) return;
    problems.push(`console ${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`request failed: ${r.url()} (${r.failure()?.errorText ?? '?'})`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  const url = query ? `${base}?${query}` : base;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__gandiva), null, { timeout: 60_000 });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
  const game = {
    context,
    page,
    problems,
    snap: () => page.evaluate(() => window.__gandiva.snapshot()),
    /** Stop the game's own clock; from here the test steps it. */
    manual: (on) => page.evaluate((v) => window.__gandiva.manual(v), on),
    auto: (on) => page.evaluate((v) => window.__gandiva.auto(v), on),
    /** Advance the game by `seconds` of its own time. */
    step: (seconds, draw = false) =>
      page.evaluate(([n, d]) => window.__gandiva.step(1 / 30, n, d), [Math.round(seconds * 30), draw]),
    start: (chapter, stage = 0) => page.evaluate(([c, s]) => window.__gandiva.game.startChapter(c, s), [chapter, stage]),
    buttons: () => page.$$eval('.menus button', (list) => list.map((b) => b.textContent.trim())),
    heading: () => page.$eval('.menus h1, .menus h2', (h) => h.textContent.trim()).catch(() => ''),
    click: (label) => page.locator('.menus button', { hasText: label }).first().click(),
    shot: async (name) => {
      if (!SHOTS) return;
      await mkdir(SHOTS, { recursive: true });
      await page.waitForTimeout(600); // let a screen finish fading in
      await page.evaluate(() => window.__gandiva.step(0, 1, true));
      await page.screenshot({ path: resolve(SHOTS, `${name}.png`) });
    },
    noProblems: () => assert(problems.length === 0, `the page reported problems:\n${problems.join('\n')}`),
  };
  return game;
}

/** Step a chapter in self-play until it ends; returns the simulated seconds it took. */
async function playChapter(game, chapter, limit = 1500) {
  await game.auto(true);
  await game.start(chapter, 0);
  let t = 0;
  for (; t < limit; t += 2) {
    await game.step(2);
    const s = await game.snap();
    if (s.state !== 'play') break;
  }
  await game.auto(false);
  return t;
}

// --- the scenarios ---------------------------------------------------------------------------

async function desktop(browser, base) {
  const g = await open(browser, base, { width: 1280, height: 720 });

  await check('desktop: the page loads and shows the title menu', async () => {
    equal(await g.page.title(), TITLE, 'document title');
    const s = await g.snap();
    equal([s.state, s.screen], ['title', 'title'], 'state and screen');
    equal(await g.heading(), 'GANDIVA', 'title heading');
    equal(await g.buttons(), ['Begin', 'Chapters', 'How to play', 'Codex', 'Settings'], 'title menu');
    const gl = await g.page.evaluate(() => {
      const c = document.getElementById('game');
      const ctx = window.__gandiva.game.renderer.getContext();
      return { w: c.width, h: c.height, lost: ctx.isContextLost() };
    });
    assert(gl.w > 0 && gl.h > 0 && !gl.lost, `canvas ${gl.w}x${gl.h}, context lost: ${gl.lost}`);
    await g.shot('desktop-title');
    g.noProblems();
  });

  await check('desktop: the bundled fonts load (Latin and Devanagari)', async () => {
    await g.page.evaluate(() => document.fonts.ready);
    const faces = await g.page.evaluate(() => [...document.fonts].map((f) => `${f.family}:${f.status}`));
    assert(faces.some((f) => /Tiro.*:loaded/.test(f)), `no Tiro face loaded: ${faces.join(', ')}`);
    assert(!faces.some((f) => f.endsWith(':error')), `a font failed to load: ${faces.join(', ')}`);
    // the Devanagari title of a chapter must be drawn with the bundled face, not a fallback
    const ok = await g.page.evaluate(() => document.fonts.check('20px Tiro', 'शरशय्या') && document.fonts.check('20px Tiro', 'Gāṇḍīva'));
    assert(ok, 'Tiro is not ready for Devanagari or accented Latin text');
  });

  // Tiro's own figures are old-style, and its 1 is then the size and shape of a small capital I.
  await check('desktop: numbers are set in lining figures, so that verse 1.1 is not read as I.I', async () => {
    const r = await g.page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const wrong = [];
      let seen = 0;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!/\d/.test(n.nodeValue)) continue;
        const el = n.parentElement;
        if (!el || el.closest('script, style, noscript')) continue;
        seen += 1;
        const asked = getComputedStyle(el).fontVariantNumeric;
        if (!asked.includes('lining-nums')) wrong.push(`"${n.nodeValue.trim().slice(0, 30)}" in <${el.localName} class="${el.className}"> asks for ${asked}`);
      }
      // text set with the `font` shorthand, which resets the property, must get them as well,
      // and a counter must keep its figures of equal width
      const asked = (cls) => {
        const probe = document.createElement('div');
        probe.className = cls;
        probe.textContent = '1.1';
        document.body.append(probe);
        const value = getComputedStyle(probe).fontVariantNumeric;
        probe.remove();
        return value;
      };
      return { seen, wrong, verse: asked('verse-ref'), counter: asked('stat-value') };
    });
    assert(r.seen > 0, 'found no numbers on the title screen');
    assert(r.wrong.length === 0, r.wrong.join('\n'));
    assert(r.verse.includes('lining-nums'), `a verse reference asks for ${r.verse}`);
    assert(r.counter.includes('lining-nums') && r.counter.includes('tabular-nums'), `a counter asks for ${r.counter}`);
  });

  await check('desktop: every menu screen opens and returns', async () => {
    await g.click('How to play');
    equal((await g.snap()).screen, 'how', 'screen');
    equal(await g.heading(), 'How to play', 'heading');
    await g.shot('desktop-how');
    await g.click('Back');

    await g.click('Codex');
    equal((await g.snap()).screen, 'codex', 'screen');
    const entries = await g.page.$$eval('.menus .codex-list button', (l) => l.map((b) => b.textContent.trim()));
    assert(entries.length >= 6, `expected the codex entries as buttons, found ${entries.length}`);
    for (const e of entries) {
      await g.page.locator('.menus .codex-list button', { hasText: e }).first().click();
      equal(await g.page.$eval('.menus .codex-page h3', (h) => h.textContent.trim()), e, 'codex page');
      const sources = await g.page.$$eval('.menus .codex-src > div', (l) => l.length);
      assert(sources >= 2, `the codex entry "${e}" lists no sources`);
    }
    await g.shot('desktop-codex');
    await g.click('Back');

    await g.click('Settings');
    equal((await g.snap()).screen, 'settings', 'screen');
    await g.shot('desktop-settings');
    await g.page.keyboard.press('Escape');
    // the key is acted on in the game's next frame
    await g.page.waitForFunction(() => window.__gandiva.snapshot().screen === 'title', null, { timeout: 5_000 }).catch(() => undefined);
    equal((await g.snap()).screen, 'title', 'Escape returns to the title');

    await g.click('Chapters');
    equal((await g.snap()).screen, 'chapters', 'screen');
    const text = await g.page.$eval('.menus', (m) => m.textContent);
    for (const t of CHAPTER_TITLES) assert(text.includes(t), `the chapter list does not name "${t}"`);
    await g.shot('desktop-chapters');
    await g.click('Back');
    equal((await g.snap()).screen, 'title', 'screen');
    g.noProblems();
  });

  await check('desktop: a new game starts from the menu, pauses and resumes', async () => {
    await g.click('Begin');
    let s = await g.snap();
    equal([s.state, s.screen, s.chapter, s.stage], ['play', 'none', 0, 0], 'after Begin');
    assert(await g.page.locator('.hud').isVisible(), 'the HUD is not visible');
    await g.page.waitForFunction(() => /The Despair/.test(document.querySelector('.chapter-card')?.textContent ?? ''), null, { timeout: 15_000 });
    await g.page.keyboard.press('Escape');
    await g.page.waitForFunction(() => window.__gandiva.snapshot().state === 'paused', null, { timeout: 5_000 });
    equal(await g.heading(), 'Paused', 'pause heading');
    await g.shot('desktop-paused');
    await g.click('Resume');
    s = await g.snap();
    equal(s.state, 'play', 'after Resume');
    g.noProblems();
  });

  await check('desktop: a fall brings counsel from the Gita, and Arise puts Arjuna back', async () => {
    await g.manual(true);
    await g.start(1, 0);
    // No blow lands while a scene is being told, so let the opening play itself out first.
    await g.auto(true);
    let s = await g.snap();
    for (let i = 0; i < 240 && (s.frozen || s.hold); i++) {
      await g.step(0.5);
      s = await g.snap();
    }
    await g.auto(false);
    assert(!s.frozen && !s.hold, 'the opening scene of chapter 2 never handed over to the player');
    await g.page.evaluate(() => {
      const d = window.__gandiva;
      d.game.player.onStrike(5000, 0, 0, d.game, false);
    });
    s = await g.snap();
    equal(s.alive, false, 'alive after a mortal blow');
    for (let i = 0; i < 10 && s.state === 'play'; i++) {
      await g.step(1);
      s = await g.snap();
    }
    equal([s.state, s.screen], ['over', 'fallen'], 'state and screen after the fall');
    const text = await g.page.$eval('.menus', (m) => m.textContent);
    assert(/Bhagavad Gītā \d+\.\d+/.test(text), 'the fallen screen quotes no verse');
    equal(await g.buttons(), ['Arise', 'Leave the field'], 'fallen menu');
    await g.shot('desktop-fallen');
    await g.click('Arise');
    await g.step(1);
    s = await g.snap();
    equal([s.state, s.alive, s.chapter, s.stage], ['play', true, 1, 0], 'after Arise');
    assert(s.hp > 50, `Arjuna rose with ${s.hp} prana`);
    equal(s.stats.falls, 1, 'falls counted');
    g.noProblems();
  });

  for (let c = 0; c < CHAPTER_TITLES.length; c++) {
    await check(`desktop: chapter ${c + 1}, "${CHAPTER_TITLES[c]}", plays through to its end`, async () => {
      await g.manual(true);
      const seconds = await playChapter(g, c);
      const s = await g.snap();
      equal([s.state, s.screen], ['over', 'chapterDone'], `state and screen after ${seconds}s of play`);
      equal(await g.heading(), CHAPTER_TITLES[c], 'heading of the summary');
      equal(s.unlocked, Math.min(c + 1, CHAPTER_TITLES.length - 1), 'chapters unlocked');
      equal(s.finished, c === CHAPTER_TITLES.length - 1, 'war finished');
      await g.shot(`desktop-chapter-${c + 1}-done`);
      g.noProblems();
    });
  }

  await check('desktop: the ending follows the last chapter', async () => {
    await g.click('Continue');
    equal((await g.snap()).screen, 'ending', 'screen');
    equal(await g.heading(), 'The war is over', 'heading');
    const text = await g.page.$eval('.menus', (m) => m.textContent);
    assert(text.includes('18.78'), 'the ending does not close on Gita 18.78');
    await g.shot('desktop-ending');
    await g.click('Return to the title');
    equal((await g.snap()).screen, 'title', 'screen');
    g.noProblems();
  });

  await check('desktop: progress survives a reload', async () => {
    await g.page.reload({ waitUntil: 'load' });
    await g.page.waitForFunction(() => Boolean(window.__gandiva), null, { timeout: 60_000 });
    await g.page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
    const s = await g.snap();
    equal([s.unlocked, s.finished], [4, true], 'unlocked and finished');
    const saved = await g.page.evaluate(() => JSON.parse(localStorage.getItem('gandiva.save.v1')));
    equal(saved.v, 1, 'save version');
    equal(Object.keys(saved.records).sort(), ['0', '1', '2', '3', '4'], 'chapter records');
    equal((await g.buttons())[0], 'Fight the war again', 'first button of the title menu');
    g.noProblems();
  });

  await g.context.close();
}

async function phone(browser, base) {
  // A phone held sideways: a finger for a pointer, and no keyboard.
  const g = await open(browser, base, { width: 844, height: 390, touch: true, scale: 2, query: '' });

  await check('phone: the title fits the screen and nothing overflows', async () => {
    equal((await g.snap()).screen, 'title', 'screen');
    const boxes = await g.page.$$eval('.menus button', (list) =>
      list.map((b) => {
        const r = b.getBoundingClientRect();
        return { label: b.textContent.trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, h: r.height };
      }),
    );
    assert(boxes.length === 5, `expected five buttons, found ${boxes.length}`);
    for (const b of boxes) {
      assert(b.left >= 0 && b.right <= 844, `"${b.label}" runs off the side of the screen`);
      assert(b.h >= 36, `"${b.label}" is only ${Math.round(b.h)}px tall: too small for a thumb`);
    }
    const overflow = await g.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert(!overflow, 'the page is wider than the screen');
    await g.shot('phone-title');
    g.noProblems();
  });

  await check('phone: a tap starts the game and the touch controls appear', async () => {
    await g.page.locator('.menus button', { hasText: 'Begin' }).first().tap();
    const s = await g.snap();
    equal([s.state, s.chapter], ['play', 0], 'after tapping Begin');
    await g.manual(true);
    await g.auto(true);
    // Play on into the first stage until the hero has the field to himself.
    for (let i = 0; i < 60; i++) {
      await g.step(1);
      const now = await g.snap();
      if (!now.frozen && !now.hold) break;
    }
    await g.auto(false);
    await g.step(0.2, true);
    assert(await g.page.locator('.touch').isVisible(), 'the touch controls are not shown');
    const pads = await g.page.$$eval('.touch .t-pad > *', (l) => l.filter((n) => !n.classList.contains('hidden')).length);
    assert(pads >= 1, 'no touch buttons are visible');
    await g.shot('phone-play');
    g.noProblems();
  });

  await check('phone: the first chapter plays through on a touch screen', async () => {
    const seconds = await playChapter(g, 0);
    const s = await g.snap();
    equal([s.state, s.screen], ['over', 'chapterDone'], `state and screen after ${seconds}s of play`);
    await g.shot('phone-chapter-1-done');
    g.noProblems();
  });

  await check('phone: held upright, a hint asks for it to be turned, and play waits', async () => {
    const hint = g.page.locator('#rotate');
    assert(!(await hint.isVisible()), 'the hint shows on a phone held sideways');
    await g.auto(true);
    await g.start(0, 0);
    await g.step(1);
    equal((await g.snap()).state, 'play', 'state before the phone is turned');
    await g.page.setViewportSize({ width: 390, height: 844 });
    await hint.waitFor({ state: 'visible', timeout: 5000 });
    await g.page.waitForFunction(() => window.__gandiva.snapshot().state === 'paused', null, { timeout: 5000 });
    await g.shot('phone-upright');
    await g.page.locator('#rotate-skip').tap();
    assert(!(await hint.isVisible()), 'the hint did not go away when asked to');
    await g.page.setViewportSize({ width: 844, height: 390 });
    await g.auto(false);
    g.noProblems();
  });

  await g.context.close();
}

// --- run ----------------------------------------------------------------------------------------

const server = process.env.BASE_URL ? null : await serveDist({ delay: Number(process.env.SLOW_MS) || 0 });
const base = new URL('play/', process.env.BASE_URL ?? server.url).href;
console.log(`Testing ${base}`);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  await desktop(browser, base);
  await phone(browser, base);
} finally {
  await browser.close();
  await server?.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
