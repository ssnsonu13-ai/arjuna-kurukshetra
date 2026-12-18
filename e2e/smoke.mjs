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

/** A line printed under the check that is running, where a number is worth seeing. */
function note(text) {
  console.log(`        (${text})`);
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
  page.on('requestfailed', (r) => {
    // A picture the page itself stopped fetching, because the face or card it was for had already changed,
    // is not a fault: a missing file shows as an HTTP error below.
    if (r.failure()?.errorText === 'net::ERR_ABORTED' && r.resourceType() === 'image') return;
    // Nor is the 3D model cut off by a reload or by leaving the page before it arrived: a missing one is an HTTP error.
    if (r.failure()?.errorText === 'net::ERR_ABORTED' && /\/models\/[\w-]+\.glb$/.test(r.url())) return;
    problems.push(`request failed: ${r.url()} (${r.failure()?.errorText ?? '?'})`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  const url = query ? `${base}?${query}` : base;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__gandiva), null, { timeout: 120_000 });
  // A second copy of the game opened while the first still runs shares the machine with it: on a small test
  // machine drawing in software that has taken fifteen seconds. This wait is for the game to be there, not a
  // measure of how fast it starts.
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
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

/** Play chapter IV's lake stage, clicking through its words, until Krishna's question is on the screen. */
async function toLakeChoice(game) {
  await game.manual(true);
  // Begun at the lake, the chapter skips the vow that clears the last road taken; clear it here.
  await game.page.evaluate(() => window.__gandiva.game.setChoice('lake', null));
  await game.start(3, 1);
  for (let t = 0; t < 60; t += 0.2) {
    const s = await game.snap();
    if (s.choosing) return t;
    await game.page.evaluate(() => {
      const d = window.__gandiva;
      if (d.game.hold) d.game.input.press('confirm');
      d.step(0.2, 1, false);
    });
  }
  throw new Error('Krishna never asked about the lake');
}

/** What the card at the lake shows, and whether it fits the screen. */
function choiceCard(game) {
  return game.page.evaluate(() => {
    const c = document.querySelector('.choice');
    const r = c.getBoundingClientRect();
    return {
      shown: !c.classList.contains('hidden'),
      roads: [...c.querySelectorAll('.choice-road .road-title')].map((n) => n.textContent.trim()),
      fits: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && c.scrollHeight <= c.clientHeight + 1,
      focus: document.activeElement?.dataset?.road ?? null,
    };
  });
}

/** Seconds of daylight the gauge shows, read from its "m:ss to sunset". */
function sunSeconds(game) {
  return game.page.evaluate(() => {
    const m = /(\d+):(\d\d)/.exec(document.querySelector('.sun-text')?.textContent ?? '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  });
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

/**
 * The paintings. Each is checked where the game shows it: behind the loading screen, in the list of
 * chapters, in the Codex, on the card that opens a chapter, and beside the words of whoever speaks.
 */
async function paintings(browser, base) {
  for (const [name, width, height, cut, other] of [
    ['wide', 1280, 720, 'hero-wide', 'hero-tall'],
    ['upright', 390, 844, 'hero-tall', 'hero-wide'],
  ]) {
    await check(`${name}: the loading screen stands on the opening painting, and only its own cut is fetched`, async () => {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: name === 'upright', isMobile: name === 'upright' });
      const page = await context.newPage();
      const asked = [];
      page.on('request', (r) => asked.push(r.url().split('/').pop()));
      await page.goto(`${base}?quality=low`, { waitUntil: 'commit' });
      // the painting is asked for in the head, so it is here long before the game is
      await page.waitForFunction(() => {
        const img = document.querySelector('#opening img');
        return img && img.complete && img.naturalWidth > 0;
      }, null, { timeout: 30_000 });
      const seen = await page.evaluate(() => {
        const img = document.querySelector('#opening img');
        const box = img.getBoundingClientRect();
        const veil = getComputedStyle(document.getElementById('boot')).backgroundImage;
        return { src: img.currentSrc.split('/').pop(), shape: [img.naturalWidth, img.naturalHeight], box: [Math.round(box.width), Math.round(box.height)], fit: getComputedStyle(img).objectFit, veil: /rgba\(/.test(veil) };
      });
      assert(seen.src.startsWith(cut), `this screen was given ${seen.src}, not a cut of ${cut}`);
      assert(seen.shape[0] > seen.shape[1] === (cut === 'hero-wide'), `${cut} came as ${seen.shape.join('x')}`);
      equal(seen.fit, 'cover', 'the painting fills the screen');
      assert(seen.box[0] === width && seen.box[1] === height, `the painting is ${seen.box.join('x')} on a screen of ${width}x${height}`);
      assert(seen.veil, 'the loading screen is a wall, not a veil: the painting cannot be seen behind it');
      // Two veils one on top of the other would hide the painting and set the words of one
      // screen across the words of the other, so only one of them is ever up.
      const both = await page.evaluate(() => {
        const hint = document.getElementById('rotate');
        const loading = document.getElementById('boot');
        const up = (n) => Boolean(n) && getComputedStyle(n).display !== 'none' && getComputedStyle(n).opacity !== '0';
        return { hint: up(hint), loading: up(loading) };
      });
      assert(!(both.hint && both.loading), 'the hint to turn the phone and the loading screen are both up at once');
      const strays = asked.filter((f) => f.startsWith(other));
      assert(strays.length === 0, `the other opening painting was fetched as well: ${strays.join(', ')}`);
      await context.close();
    });
  }

  const g = await open(browser, base, { width: 1280, height: 720 });

  await check('desktop: the list of chapters carries the five paintings, in order', async () => {
    await g.click('Chapters');
    equal((await g.snap()).screen, 'chapters', 'screen');
    // the paintings of the cards further down arrive as the list is scrolled, so the list is scrolled
    await g.page.evaluate(() => {
      const panel = document.querySelector('.menus .panel');
      if (panel) panel.scrollTop = panel.scrollHeight;
    });
    await g.page.waitForFunction(() => [...document.querySelectorAll('.chapter .ch-art')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20_000 });
    const cards = await g.page.$$eval('.menus .chapter', (list) =>
      list.map((card) => {
        const img = card.querySelector('.ch-art');
        const box = img.getBoundingClientRect();
        return { numeral: card.querySelector('.ch-num').textContent.trim(), title: card.querySelector('.ch-title').textContent.trim(), src: img.currentSrc.split('/').pop(), wide: Math.round(box.width), alt: img.alt, lazy: img.loading };
      }),
    );
    equal(cards.length, 5, 'chapters');
    cards.forEach((c, i) => {
      assert(c.src.startsWith(`ch${i + 1}-`), `chapter ${c.numeral} (${c.title}) shows ${c.src}`);
      // the thumbnail cut, unless the whole painting was already fetched for the chapter about to be played
      assert(/^ch\d-(384|1152|1536)-/.test(c.src), `the list fetched ${c.src}; the thumbnail cut was expected`);
      assert(c.wide >= 100 && c.wide <= 190, `the thumbnail is ${c.wide} wide`);
      equal(c.alt, '', `the thumbnail beside "${c.title}" repeats what the card already says`);
    });
    equal(cards.map((c) => c.numeral).join(' '), 'I II III IV V', 'the order of the chapters');
    const thumbs = cards.filter((c) => /-384-/.test(c.src)).length;
    assert(thumbs >= 4, `only ${thumbs} of the five chapters are shown from the thumbnail cut`);
    await g.shot('desktop-chapters-art');
    await g.click('Back');
    g.noProblems();
  });

  await check('desktop: the Codex shows the seven warriors as they are painted, Drona beside the astras he taught', async () => {
    await g.click('Codex');
    const want = { Arjuna: ['Arjuna'], Krishna: ['Krishna'], 'The Astras': ['Drona'], 'Those He Faces': ['Bhishma', 'Bhagadatta', 'Jayadratha', 'Karna'] };
    for (const [entry, names] of Object.entries(want)) {
      await g.page.locator('.menus .codex-list button', { hasText: entry }).first().click();
      await g.page.waitForFunction(() => [...document.querySelectorAll('.codex-art img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20_000 });
      const shown = await g.page.$$eval('.menus .codex-art', (list) =>
        list.map((f) => {
          const img = f.querySelector('img');
          // The file's own width is written in its name. The browser divides a chosen file by the density
          // it stands for, so the picture's natural width is not it.
          return { name: f.querySelector('figcaption').textContent.trim(), src: img.currentSrc.split('/').pop(), alt: img.alt, wide: Math.round(img.getBoundingClientRect().width), file: Number(/-(\d+)(-[A-Za-z0-9_-]+)?\.webp$/.exec(img.currentSrc)?.[1] ?? 0) };
        }),
      );
      equal(shown.map((x) => x.name).join(', '), names.join(', '), `the warriors painted into "${entry}"`);
      for (const x of shown) {
        assert(x.src.startsWith(`${x.name.toLowerCase()}-`), `${x.name} is shown as ${x.src}`);
        assert(x.alt.length > 20 && x.alt.endsWith('.'), `${x.name}: the painting is described as ${JSON.stringify(x.alt)}`);
        assert(x.file >= x.wide * 2, `${x.name}: a painting ${x.file} pixels wide is shown ${x.wide} wide, which a fine screen would not fill`);
      }
    }
    await g.shot('desktop-codex-art');
    await g.click('Back');
    g.noProblems();
  });

  await check('desktop: the card that opens a chapter carries that chapter’s painting, and its words stay clear of it', async () => {
    // The game's own clock is stopped and the test steps it, so the card stays up while the painting arrives.
    await g.manual(true);
    await g.start(1, 0);
    for (let i = 0; i < 60; i++) {
      await g.step(0.1);
      if (await g.page.evaluate(() => Boolean(document.querySelector('.chapter-card:not(.hidden)')))) break;
    }
    await g.page.waitForFunction(() => {
      const art = document.querySelector('.chapter-card:not(.hidden) .cc-art');
      return art && art.complete && art.naturalWidth > 0 && art.closest('.chapter-card').classList.contains('lit');
    }, null, { timeout: 25_000 });
    const card = await g.page.evaluate(() => {
      const box = document.querySelector('.chapter-card');
      const art = box.querySelector('.cc-art');
      const title = box.querySelector('.cc-title');
      const t = title.getBoundingClientRect();
      const a = art.getBoundingClientRect();
      // What the words are drawn on: the painting, dimmed as the card dims it, over the card's own dark ground.
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 24;
      const ctx = cv.getContext('2d');
      // the part of the painting the title lies over, taken as the picture covers the screen
      const scale = Math.max(a.width / art.naturalWidth, a.height / art.naturalHeight);
      ctx.drawImage(art, (t.left - a.left) / scale, (t.top - a.top) / scale, t.width / scale, t.height / scale, 0, 0, 64, 24);
      const px = ctx.getImageData(0, 0, 64, 24).data;
      const o = Number(getComputedStyle(art).opacity);
      let worst = 0;
      for (let i = 0; i < px.length; i += 4) {
        // the painting at that strength over the card's ground, which is near black
        const lum = (c) => {
          const v = ((px[i + c] / 255) * o + 0.03 * (1 - o));
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        };
        worst = Math.max(worst, 0.2126 * lum(0) + 0.7152 * lum(1) + 0.0722 * lum(2));
      }
      return { src: art.currentSrc.split('/').pop(), alt: art.alt, dim: o, title: title.textContent.trim(), shadow: getComputedStyle(title.parentElement).textShadow, worst };
    });
    assert(card.src.startsWith('ch2-'), `chapter II opened on ${card.src}`);
    equal(card.alt, '', 'the painting behind the words of the card describes itself again');
    equal(card.title, 'The Bed of Arrows', 'the chapter the card names');
    assert(card.dim <= 0.66, `the painting is shown at ${card.dim} of its strength behind the words`);
    assert(/rgba?\(/.test(card.shadow), 'the words on the card have nothing to lift them off the painting');
    // #f3ead6, the colour of the words, against the brightest the painting gets behind them
    const bone = 0.826;
    const contrast = (bone + 0.05) / (card.worst + 0.05);
    assert(contrast >= 4.5, `the words stand at a contrast of ${contrast.toFixed(2)} on the brightest part of the painting behind them`);
    note(`the words stand at ${contrast.toFixed(1)} to 1 where the painting is brightest`);
    await g.shot('desktop-title-card');
    await g.manual(false);
    g.noProblems();
  });

  await check('desktop: the face of whoever speaks is the face in his painting', async () => {
    await g.auto(true);
    await g.start(0, 0);
    const seen = new Map();
    for (let t = 0; t < 420; t += 2) {
      await g.step(2);
      // A face just put up may still be on its way, on a slow server: wait for it before it is judged.
      await g.page
        .waitForFunction(() => {
          const img = document.querySelector('.say:not(.hidden) .say-face');
          return !img || img.classList.contains('hidden') || (img.complete && img.naturalWidth > 0);
        }, null, { timeout: 10_000 })
        .catch(() => {});
      const said = await g.page.evaluate(() => {
        const box = document.querySelector('.say:not(.hidden)');
        if (!box) return null;
        const who = box.querySelector('.say-who').textContent.trim();
        const img = box.querySelector('.say-face');
        const file = (img.currentSrc || img.getAttribute('src') || '').split('/').pop();
        return { who, face: img.classList.contains('hidden') ? '' : file, here: img.complete && img.naturalWidth > 0 };
      });
      if (said && said.who) seen.set(said.who, said);
      if (seen.size >= 3 && [...seen.keys()].some((w) => w === 'Krishna' || w === 'Arjuna')) break;
    }
    await g.auto(false);
    assert(seen.size > 0, 'nobody spoke in the first chapter');
    const painted = ['Arjuna', 'Krishna', 'Bhishma', 'Drona', 'Bhagadatta', 'Jayadratha', 'Karna'];
    for (const [who, said] of seen) {
      if (painted.includes(who)) {
        assert(said.face.startsWith(`${who.toLowerCase()}-face-`), `${who} speaks beside ${said.face || 'no face at all'}`);
        assert(said.here, `${who}: his face did not arrive`);
      } else {
        equal(said.face, '', `${who} is not painted, and should speak without a face`);
      }
    }
    note(`heard: ${[...seen.keys()].join(', ')}`);
    g.noProblems();
  });

  await g.context.close();
}

// --- the scenarios ---------------------------------------------------------------------------

async function desktop(browser, base) {
  const g = await open(browser, base, { width: 1280, height: 720 });

  await check('desktop: the page loads and shows the title menu', async () => {
    equal(await g.page.title(), TITLE, 'document title');
    const s = await g.snap();
    equal([s.state, s.screen], ['title', 'title'], 'state and screen');
    equal(await g.heading(), 'Gandiva', 'title heading');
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

  await check('desktop: the cheat opens every chapter and wins the one in play, and sets no record', async () => {
    // the first copy stands still while the second starts and runs: two games drawn in software at once
    // have taken more than a minute to start on a small test machine
    await g.page.evaluate(() => window.__gandiva.manual(true));
    let c;
    try {
      c = await open(browser, base, { width: 1280, height: 720, query: 'quality=low&cheat' });
      let s = await c.snap();
      equal(s.unlocked, 4, '?cheat opens every chapter');
      await c.click('Chapters');
      equal(await c.page.locator('.menus .chapter.locked').count(), 0, 'chapters still locked');
      await c.page.locator('.menus .chapter', { hasText: 'The Wheel' }).first().click();
      s = await c.snap();
      equal([s.state, s.chapter], ['play', 4], 'chapter V started from the list');
      await c.page.keyboard.press('Escape');
      await c.page.waitForFunction(() => window.__gandiva.snapshot().state === 'paused', null, { timeout: 5_000 });
      await c.click('Win this chapter (cheat)');
      equal(await c.heading(), 'The Wheel', 'the chapter-complete screen');
      s = await c.snap();
      assert(s.finished, 'winning the last chapter finishes the war');
      const records = await c.page.evaluate(() => Object.keys(window.__gandiva.game.save.records).length);
      equal(records, 0, 'records set by the cheat');
      await c.click('Continue');
      equal(await c.heading(), 'The war is over', 'the ending');
      // typed on the keyboard: "jaya" in play wins the chapter
      await c.page.evaluate(() => window.__gandiva.game.startChapter(1, 0));
      await c.page.keyboard.type('jaya');
      equal(await c.heading(), 'The Bed of Arrows', 'the chapter won by typing');
      c.noProblems();
    } finally {
      await c?.context.close();
      await g.page.evaluate(() => window.__gandiva.manual(false));
    }
    // and without the cheat, the word does nothing
    await g.page.evaluate(() => window.__gandiva.game.startChapter(0, 0));
    await g.page.keyboard.type('jaya');
    equal((await g.snap()).state, 'play', 'without the cheat, "jaya" won the chapter');
    await g.page.evaluate(() => window.__gandiva.game.toTitle());
  });

  await check('desktop: a player who clicks through the opening has Arjuna in hand within 6 seconds', async () => {
    await g.manual(true);
    await g.start(0, 0);
    // Click every 0.7 s, as an impatient new player does, and see how long the opening holds them.
    // In hand means: no scene, no card, and the first objective ("Walk to the practice ground") showing.
    const inHand = () =>
      g.page.evaluate(() => {
        const d = window.__gandiva;
        const objective = document.querySelector('.objective');
        const shown = objective && !objective.classList.contains('hidden') && /Walk/.test(objective.textContent);
        return !d.game.player.frozen && !d.game.hold && Boolean(shown);
      });
    assert(!(await inHand()), 'the player had the controls before the opening began');
    let t = 0;
    for (; t < 40 && !(await inHand()); t += 0.1) {
      if (Math.round(t * 10) % 7 === 0) await g.page.evaluate(() => window.__gandiva.game.input.press('confirm'));
      await g.step(0.1);
    }
    note(`Arjuna answered to the controls after ${t.toFixed(1)} s of game time`);
    assert(await inHand(), 'the opening never handed over to the player');
    assert(t <= 6, `the opening held a clicking player for ${t.toFixed(1)} s`);
    // the objective leaves the field after three seconds, so the pause menu keeps it to hand
    await g.page.evaluate(() => window.__gandiva.game.pause());
    const kept = await g.page.locator('.pause-obj-text').textContent({ timeout: 5000 }).catch(() => '');
    assert(/Walk/.test(kept), `the pause menu shows the objective as ${JSON.stringify(kept)}`);
    await g.page.evaluate(() => window.__gandiva.game.resume());
    await g.manual(false);
    await g.page.evaluate(() => window.__gandiva.game.toTitle());
    g.noProblems();
  });

  await check('desktop: a tip, a line of speech and an objective show, then fade and are gone after three seconds', async () => {
    // on the title screen nothing else talks, so the HUD is put up alone and given one of each
    const shown = (sel) => g.page.locator(sel).isVisible();
    await g.page.evaluate(() => {
      const hud = window.__gandiva.game.hud;
      hud.show(true);
      hud.setHint('A tip for the test.');
      hud.say('Krishna', 'A line for the test.');
      hud.setObjective('An objective for the test.');
    });
    for (const sel of ['.hint', '.say', '.objective']) assert(await shown(sel), `${sel} did not show`);
    await g.page.waitForTimeout(3700);
    for (const sel of ['.hint', '.say', '.objective']) assert(!(await shown(sel)), `${sel} is still on the screen after three seconds`);
    await g.page.evaluate(() => {
      const hud = window.__gandiva.game.hud;
      hud.reset();
      hud.show(false);
    });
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
    await g.page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60_000 });
    const s = await g.snap();
    equal([s.unlocked, s.finished], [4, true], 'unlocked and finished');
    const saved = await g.page.evaluate(() => JSON.parse(localStorage.getItem('gandiva.save.v1')));
    equal(saved.v, 1, 'save version');
    equal(Object.keys(saved.records).sort(), ['0', '1', '2', '3', '4'], 'chapter records');
    equal((await g.buttons())[0], 'Fight the war again', 'first button of the title menu');
    g.noProblems();
  });

  await check('desktop: with the card up, the pause menu keeps its keys, and leaving for the title puts the question away', async () => {
    await toLakeChoice(g);
    await g.page.keyboard.press('Escape');
    await g.step(0.1);
    await g.page.waitForFunction(() => window.__gandiva.snapshot().state === 'paused', null, { timeout: 5_000 });
    equal(await g.heading(), 'Paused', 'pause heading');
    // Enter presses the menu's Resume: it must not take a road from the card under the menu
    await g.page.keyboard.press('Enter');
    await g.step(0.1);
    let s = await g.snap();
    equal([s.state, s.choosing, s.choices.lake ?? null], ['play', true, null], 'after Enter on the pause menu');
    assert((await choiceCard(g)).shown, 'the card went away without a choice');
    await g.page.keyboard.press('Escape');
    await g.step(0.1);
    await g.page.waitForFunction(() => window.__gandiva.snapshot().state === 'paused', null, { timeout: 5_000 });
    await g.click('Leave for the title');
    s = await g.snap();
    equal([s.state, s.choosing, s.choices.lake ?? null], ['title', false, null], 'after leaving for the title');
    assert(!(await choiceCard(g)).shown, 'the card is still up on the title screen');
    g.noProblems();
  });

  await check('desktop: at the lake Krishna asks, and the 2 key presses on with spent horses and the daylight kept', async () => {
    const t = await toLakeChoice(g);
    note(`the question came ${t.toFixed(1)} s into the stage`);
    const card = await choiceCard(g);
    equal(card.roads, ['Make the lake', 'Press on'], 'the two roads');
    assert(card.fits, 'the card at the lake does not fit the screen');
    equal(card.focus, '0', 'the road that has the keyboard first');
    await g.shot('desktop-lake-choice');
    await g.page.keyboard.press('Digit2');
    await g.step(0.2);
    let s = await g.snap();
    equal([s.choosing, s.choices.lake], [false, 1], 'after pressing 2');
    assert(!(await choiceCard(g)).shown, 'the card stayed up after the choice');
    equal(await g.page.evaluate(() => window.__gandiva.game.input.slot), -1, 'astra slot after pressing 2 (the key must not also pick an astra)');
    for (let i = 0; i < 150 && s.stage === 1; i++) {
      await g.page.evaluate(() => {
        const d = window.__gandiva;
        if (d.game.hold) d.game.input.press('confirm');
        d.step(0.2, 1, false);
      });
      s = await g.snap();
    }
    equal(s.stage, 2, 'stage after pressing on');
    await g.step(0.5);
    equal(await g.page.evaluate(() => window.__gandiva.game.car?.pace ?? null), 0.6, 'pace of the spent horses');
    equal(await g.page.evaluate(() => window.__gandiva.game.car?.exposed ?? null), 1.4, 'how much harder blows land on a car with spent horses');
    const left = await sunSeconds(g);
    note(`the sun shows ${left} s of daylight at the start of the drive`);
    assert(left !== null && left > 300, `pressing on should keep the lake's daylight, but the gauge shows ${left} s`);
    g.noProblems();
  });

  await check('desktop: a fall on the pressed-on road offers the lake again, and a click there makes the lake', async () => {
    // No blow lands while a scene is being told, so let the drive's opening play itself out first.
    await g.auto(true);
    let s = await g.snap();
    for (let i = 0; i < 240 && (s.frozen || s.hold); i++) {
      await g.step(0.5);
      s = await g.snap();
    }
    await g.auto(false);
    assert(!s.frozen && !s.hold, 'the drive never handed over to the player');
    await g.page.evaluate(() => {
      const d = window.__gandiva;
      d.game.player.onStrike(50000, 0, 0, d.game, false);
    });
    s = await g.snap();
    for (let i = 0; i < 10 && s.state === 'play'; i++) {
      await g.step(1);
      s = await g.snap();
    }
    equal([s.state, s.screen], ['over', 'fallen'], 'state and screen after the fall');
    equal(await g.buttons(), ['Arise', 'Go back to the lake, and choose again', 'Leave the field'], 'fallen menu on the pressed-on road');
    await g.click('Go back to the lake');
    await g.step(0.2);
    s = await g.snap();
    equal([s.state, s.chapter, s.stage], ['play', 3, 1], 'after going back');
    for (let t = 0; t < 60 && !s.choosing; t += 0.2) {
      await g.page.evaluate(() => {
        const d = window.__gandiva;
        if (d.game.hold) d.game.input.press('confirm');
        d.step(0.2, 1, false);
      });
      s = await g.snap();
    }
    assert(s.choosing, 'Krishna did not ask again at the lake');
    // the click on the fallen screen took the mouse for play; the card lets it go as the game runs on
    await g.step(0.3);
    await g.page.locator('.choice-road[data-road="0"]').click();
    await g.step(0.2);
    s = await g.snap();
    equal([s.choosing, s.choices.lake, s.stage, s.state], [false, 0, 1, 'play'], 'after clicking Make the lake');
    await g.manual(false);
    await g.page.evaluate(() => window.__gandiva.game.toTitle());
    g.noProblems();
  });

  await check('desktop: chapter 4 played on the pressed-on road ends, and its summary names the road taken', async () => {
    await g.manual(true);
    await g.page.evaluate(() => window.__gandiva.pick(1));
    const seconds = await playChapter(g, 3);
    await g.page.evaluate(() => window.__gandiva.pick(-1));
    const s = await g.snap();
    note(`self-play finished it in ${seconds} s of game time`);
    equal([s.state, s.screen, s.choices.lake], ['over', 'chapterDone', 1], 'state, screen and road');
    const text = await g.page.$eval('.done-note', (n) => n.textContent);
    assert(/pressed on/.test(text) && /Mahabharata/.test(text), `the summary's note reads: ${text}`);
    await g.shot('desktop-chapter-4-pressed-on');
    await g.click('Return to the title');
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

  await check('phone: a tip shows for a moment and is gone after three seconds', async () => {
    const tip = async () => ({
      raw: await g.page.$eval('.hint', (n) => n.dataset.raw ?? ''),
      hidden: !(await g.page.locator('.hint').isVisible()),
    });
    await g.page.waitForTimeout(3700);
    const after = await tip();
    assert(after.raw !== '', 'no tip was given at the start of play');
    assert(after.hidden, `the tip "${after.raw.slice(0, 40)}" is still on the screen after three seconds`);
    g.noProblems();
  });

  await check('phone: the first chapter plays through on a touch screen', async () => {
    const seconds = await playChapter(g, 0);
    const s = await g.snap();
    equal([s.state, s.screen], ['over', 'chapterDone'], `state and screen after ${seconds}s of play`);
    await g.shot('phone-chapter-1-done');
    g.noProblems();
  });

  await check('phone: the card at the lake fits a phone held sideways, and a tap chooses', async () => {
    await toLakeChoice(g);
    const card = await choiceCard(g);
    equal(card.roads, ['Make the lake', 'Press on'], 'the two roads');
    assert(card.fits, 'the card at the lake does not fit the phone');
    await g.shot('phone-lake-choice');
    await g.page.locator('.choice-road[data-road="1"]').tap();
    await g.step(0.2);
    const s = await g.snap();
    equal([s.choosing, s.choices.lake], [false, 1], 'after the tap');
    await g.manual(false);
    await g.page.evaluate(() => window.__gandiva.game.toTitle());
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
  await paintings(browser, base);
} finally {
  await browser.close();
  await server?.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
