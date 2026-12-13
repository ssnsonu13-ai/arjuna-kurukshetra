/**
 * Browser test of the home page (the site around the game).
 *
 *   npm run build && npm run e2e:site
 *
 * The build in dist/ is served from a sub-path and compressed, as GitHub Pages serves it. On a phone, a
 * small phone, a phone on its side, a tablet and two desktop sizes, each at the pixel density such a screen
 * has, the page must:
 *   - load with no console errors and no failed requests;
 *   - fill the first screen with its picture, and show the heading and both ways in on it;
 *   - fit the screen, with nothing wider than it, and with each list that lies on its side on a phone
 *     able to be swept to its last card;
 *   - load every picture, each sharp at the density of such a screen, and each with its place kept for it so
 *     that nothing jumps;
 *   - use the bundled typeface, for Latin and for Devanagari;
 *   - set its numbers in lining figures;
 *   - keep everything that is tapped large enough for a thumb;
 *   - be dark whichever scheme the device asks for, with its words clear of their ground.
 * And once:
 *   - nothing may move once the page has first been laid out;
 *   - the first screen must be light enough for a slow phone connection, and the moving picture behind
 *     the heading must wait until the page has loaded;
 *   - that moving picture must be the right file for the screen, stop and start at its button, remember
 *     the choice, and rest while it is out of sight; and it must be done without for a reader who has
 *     asked for stillness, on a connection that is slow or being spared, and when it cannot be played;
 *   - the trailer must play in the page, in the cut that suits the screen, and go back to being a plain
 *     link when it cannot;
 *   - a list that lies on its side must have all its pictures by the time it is in view, before it is swept;
 *   - someone who has played before must be offered the way back in;
 *   - the parts of the page that rise into view must all arrive;
 *   - the bar at the top must stay in reach, and its links must land clear of it;
 *   - the address must be passed on whole;
 *   - every link, and everything the page names in its head, must lead somewhere;
 *   - the page must read the same with scripts turned off;
 *   - "Play now" must open the game.
 *
 * Environment:
 *   BROWSER=chromium|firefox|webkit   which engine to test in (default chromium)
 *   BASE_URL                          test a site that is already running instead of dist/
 *   SLOW_MS=150                       make the server here take this long over each answer, as a real one does
 *   E2E_SHOTS=dir                     also save screenshots into this directory
 */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as playwright from 'playwright';
import { serveDist } from './serve.mjs';

const ENGINE = process.env.BROWSER || 'chromium';
const CHROMIUM = ENGINE === 'chromium';
const SHOTS = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : '';
const GAME_TITLE = 'GANDIVA: Arjuna at Kurukshetra';
/** The address the page gives as its own, and passes on. */
const HOME = 'https://ssnsonu13-ai.github.io/arjuna-kurukshetra/';

/** `dense` is how many of the screen's own pixels there are to one of the page's: it decides which size of each picture is fetched. */
const SCREENS = [
  { name: 'phone', width: 390, height: 844, touch: true, dense: 3 },
  { name: 'small phone', width: 360, height: 640, touch: true, dense: 2 },
  { name: 'phone on its side', width: 844, height: 390, touch: true, dense: 3 },
  { name: 'tablet', width: 820, height: 1180, touch: true, dense: 2 },
  { name: 'laptop', width: 1440, height: 900, touch: false, dense: 1 },
  { name: 'desktop', width: 1920, height: 1080, touch: false, dense: 1 },
];
const PHONE = SCREENS[0];
const SIDEWAYS = SCREENS[2];
const LAPTOP = SCREENS[4];
const DESKTOP = SCREENS[5];

/** The films: the picture that moves behind the heading, and the trailer. */
const FILM = /\/media\/[^/?#]+\.mp4$/;
/** The most each may weigh, in bytes. The first three are fetched by every visitor who can play them. */
const FILM_BUDGET = {
  'hero-p.mp4': 700_000,
  'hero-l.mp4': 800_000,
  'hero-l-1080.mp4': 1_700_000,
  'trailer-l.mp4': 7_000_000,
  'trailer-p.mp4': 5_500_000,
};
const H264 = 'video/mp4; codecs="avc1.640028"';
const H264_AAC = 'video/mp4; codecs="avc1.640028, mp4a.40.2"';

/** Words whose colour is judged against the ground they stand on. Each of these has a solid ground. */
const WORDS = [
  'body',
  '.counts b',
  '.counts .label',
  '.head .label',
  'h2',
  '.lead',
  '.note',
  'figcaption',
  '.trio h3',
  '.trio p',
  '.astras li > [lang="sa-Latn"]',
  '.astras .dv',
  '.astras .gloss',
  '.astras .does',
  '.astras .label',
  '.cast .label',
  '.cast h3',
  '.cast h3 [lang="sa"]',
  '.cast [data-told]',
  '.cast .quote',
  '.cite',
  '.days .on',
  '.when .no',
  '.when .label',
  '.chapters h3',
  '.sa [lang="sa"]',
  '.sa [lang="sa-Latn"]',
  '.blurb',
  '.from',
  '.verse .step',
  '.verse .label',
  '.verse .sk',
  '.verse .tr',
  '.verse .en',
  '.text p',
  'thead th',
  'tbody th',
  'td',
  'kbd',
  '.ledger dt',
  '.ledger dd b',
  '.ledger dd span',
  '.big',
  '.last small',
  '.share .label',
  '.share a',
  '.last a.btn',
  '#play-now',
  'footer p',
];

// --- a very small test harness -------------------------------------------------------------

const results = [];

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function note(text) {
  console.log(`        (${text})`);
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

/** Messages a software-rendered headless browser prints that say nothing about the page. */
const NOISE = /GPU stall due to ReadPixels|Automatic fallback to software WebGL|swiftshader|GroupMarkerNotSet|Layout was forced before the page was fully loaded/i;
/**
 * What Firefox and WebKit print when the machine they run on has no decoder for a film. That is a fact
 * about a test machine, and the page is written to do without the film there; Chromium, which always has
 * one, is held to silence.
 */
const NO_DECODER = /\.mp4|media|decod/i;

/** Open a page in a fresh browser context and collect everything that goes wrong on it. */
async function open(browser, url, { width, height, touch = false, dense = 1, scheme = 'light', motion = 'no-preference', scripts = true, before, quiet = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dense,
    hasTouch: touch,
    // Firefox has no "mobile" mode in Playwright; the touch screen and the size are what matter here.
    ...(ENGINE === 'firefox' ? {} : { isMobile: touch }),
    colorScheme: scheme,
    reducedMotion: motion,
    javaScriptEnabled: scripts,
  });
  const page = await context.newPage();
  const problems = [];
  const requests = [];
  const asked = [];
  let loaded = false;
  page.on('load', () => {
    loaded = true;
  });
  page.on('request', (r) => asked.push({ url: r.url(), early: !loaded }));
  page.on('console', (m) => {
    if (quiet || (m.type() !== 'error' && m.type() !== 'warning')) return;
    const text = m.text();
    if (NOISE.test(text) || (!CHROMIUM && NO_DECODER.test(text))) return;
    problems.push(`console ${m.type()}: ${text}`);
  });
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText ?? '?';
    // A film still arriving when the page is left, or when another is chosen in its place, is let go of.
    if (FILM.test(r.url()) && (!CHROMIUM || /abort|cancel/i.test(why))) return;
    problems.push(`request failed: ${r.url()} (${why})`);
  });
  page.on('response', (r) => {
    requests.push(r.url());
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  if (before) await before(page, context);
  if (url) await page.goto(url, { waitUntil: 'load' });
  return {
    page,
    context,
    requests,
    asked,
    /** The films this page has asked for. */
    films: () => asked.filter((a) => FILM.test(a.url)),
    noProblems: () => assert(problems.length === 0, `the page reported problems:\n${problems.join('\n')}`),
    shot: async (name) => {
      if (!SHOTS) return;
      await mkdir(SHOTS, { recursive: true });
      await page.screenshot({ path: resolve(SHOTS, `site-${ENGINE}-${name}.png`) });
    },
  };
}

/**
 * Scroll through the whole page, and sweep each list that lies on its side, so that pictures which wait
 * to be near the screen are fetched.
 */
async function readToTheEnd(page) {
  await page.evaluate(async () => {
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    // A picture that is fetched only as the reader nears it is noticed when the browser next draws the page, and
    // not before. A slow machine may draw only a few times a second, so after each move wait until the page has
    // been drawn where it now stands, and do not count on a fixed pause being long enough.
    const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const settle = async () => {
      await Promise.race([drawn(), pause(1500)]);
      await pause(40);
    };
    const go = (y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    const arrived = (img, ms) =>
      img.complete
        ? null
        : Promise.race([
            new Promise((r) => {
              img.addEventListener('load', r, { once: true });
              img.addEventListener('error', r, { once: true });
            }),
            pause(ms),
          ]);
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    const swept = new Set();
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      go(y);
      await settle();
      for (const strip of document.querySelectorAll('.strip')) {
        const r = strip.getBoundingClientRect();
        if (swept.has(strip) || strip.scrollWidth <= strip.clientWidth + 1 || r.bottom < 0 || r.top > window.innerHeight) continue;
        swept.add(strip);
        for (let x = 0; x <= strip.scrollWidth; x += Math.max(120, Math.floor(strip.clientWidth * 0.8))) {
          strip.scrollTo({ left: x, behavior: 'instant' });
          await settle();
        }
        strip.scrollTo({ left: 0, behavior: 'instant' });
      }
    }
    go(document.documentElement.scrollHeight);
    await settle();
    await Promise.all([...document.images].map((img) => arrived(img, 6000)));
    // Whatever has still not come is brought to the middle of the screen, one picture at a time.
    for (const img of document.images) {
      if (img.complete && img.naturalWidth > 0) continue;
      img.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      await settle();
      await arrived(img, 8000);
    }
    for (const strip of document.querySelectorAll('.strip')) strip.scrollTo({ left: 0, behavior: 'instant' });
    go(0);
    await settle();
  });
}

/** WCAG contrast ratio of two "rgb(r, g, b)" colours. */
function contrast(a, b) {
  const lum = (css) => {
    const [r, g, bl] = css.match(/[\d.]+/g).slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Whether this browser, on this machine, says it can play what the page offers. */
const canPlay = (page, type) => page.evaluate((t) => !!document.createElement('video').canPlayType(t), type);

/** A file that arrives under a film's name and is no film. */
const notAFilm = (pattern) => (page) => page.route(pattern, (route) => route.fulfill({ status: 200, contentType: 'video/mp4', body: 'this is not a film' }));

/**
 * The trailer's poster picture, once it has arrived. It is fetched as the reader nears it, and the page does not
 * hold its "load" for it: from a server on this machine it is there at once, from a real one a moment later.
 */
const posterArrives = (page) =>
  page
    .waitForFunction(() => {
      const img = document.querySelector('#reel-play img');
      return !!img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 15000 })
    .then(() => true, () => false);

// --- the checks, for one screen size ------------------------------------------------------------

async function screen(browser, base, s) {
  const label = `${s.name} (${s.width}x${s.height})`;
  const g = await open(browser, base, s);
  const { page } = g;

  await check(`${label}: loads with no errors, and the first screen offers the game and the trailer`, async () => {
    await page.evaluate(() => document.fonts.ready);
    const first = await page.evaluate(() => {
      const onScreen = (el) => {
        const b = el?.getBoundingClientRect();
        return !!b && b.width > 0 && b.top >= 0 && b.bottom <= window.innerHeight && b.left >= 0 && b.right <= window.innerWidth;
      };
      const art = document.querySelector('.hero .art img');
      return {
        heading: document.querySelector('h1')?.textContent,
        h1: onScreen(document.querySelector('h1')),
        play: onScreen(document.getElementById('play-now')),
        playText: document.getElementById('play-now')?.textContent.trim(),
        trailer: onScreen(document.querySelector('.hero a[href="#trailer"]')),
        bar: onScreen(document.querySelector('.top .go')),
        hero: document.getElementById('top').getBoundingClientRect().height,
        art: art.complete && art.naturalWidth > 0,
        screen: window.innerHeight,
      };
    });
    assert(first.heading === 'Gandiva', `the heading reads ${JSON.stringify(first.heading)}`);
    assert(first.h1, 'the heading is not wholly on the first screen');
    assert(first.play && first.playText === 'Play now', `"Play now" is not wholly on the first screen (it reads ${JSON.stringify(first.playText)})`);
    assert(first.trailer, 'the way to the trailer is not wholly on the first screen');
    assert(first.bar, 'the way to the game in the bar at the top is not on the first screen');
    assert(first.art, 'the picture behind the heading has not arrived');
    assert(first.hero >= first.screen - 1, `the picture is ${Math.round(first.hero)}px tall on a screen of ${first.screen}px`);
    await g.shot(`${s.name.replaceAll(' ', '-')}-top`);
    g.noProblems();
  });

  await check(`${label}: nothing is wider than the screen`, async () => {
    const wide = await page.evaluate(async () => {
      const w = document.documentElement.clientWidth;
      const out = [];
      if (document.documentElement.scrollWidth > w) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth} > ${w}`);
      // A list that lies on its side holds more than the screen on purpose. It must itself fit the screen.
      const sideways = [...document.querySelectorAll('body *')].filter((el) => {
        const o = getComputedStyle(el).overflowX;
        return (o === 'auto' || o === 'scroll') && el.scrollWidth > el.clientWidth + 1;
      });
      for (const el of document.querySelectorAll('body *')) {
        if (sideways.some((list) => list !== el && list.contains(el))) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right < 0 || r.bottom < 0) continue; // parked off-screen on purpose (skip link, table head)
        if (r.right > w + 0.5 || r.left < -0.5) out.push(`<${el.tagName.toLowerCase()} class="${el.className}"> spans ${Math.round(r.left)}..${Math.round(r.right)} of ${w}`);
      }
      // On a phone three lists lie on their side; on anything wider, none does.
      const strips = [...document.querySelectorAll('.strip')];
      if (strips.length !== 3) out.push(`${strips.length} lists are marked to lie on their side; three were expected`);
      for (const strip of strips) {
        const name = strip.className.replace(' strip', '');
        const lies = sideways.includes(strip);
        if (lies !== window.innerWidth < 768) {
          out.push(`the list of ${name} ${lies ? 'lies on its side on a wide screen' : 'does not lie on its side on a phone'}`);
          continue;
        }
        if (!lies) continue;
        const cards = [...strip.children];
        strip.scrollTo({ left: 0, behavior: 'instant' });
        const [a, b] = [cards[0].getBoundingClientRect(), cards[1].getBoundingClientRect()];
        if (a.left < -0.5 || a.right > w + 0.5) out.push(`${name}: the first card is cut off (${Math.round(a.left)}..${Math.round(a.right)} of ${w})`);
        if (b.left > w - 12) out.push(`${name}: nothing shows that a second card follows`);
        strip.scrollTo({ left: strip.scrollWidth, behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 150));
        const z = cards[cards.length - 1].getBoundingClientRect();
        if (z.left < -0.5 || z.right > w + 0.5) out.push(`${name}: the last card cannot be brought wholly onto the screen (${Math.round(z.left)}..${Math.round(z.right)} of ${w})`);
        strip.scrollTo({ left: 0, behavior: 'instant' });
      }
      return out.slice(0, 8);
    });
    assert(wide.length === 0, wide.join('\n'));
  });

  await check(`${label}: every picture loads, sharp, with its place kept for it`, async () => {
    await readToTheEnd(page);
    const seen = await page.evaluate(() => {
      const bad = [];
      for (const img of document.images) {
        const name = img.currentSrc.split('/').pop() || img.getAttribute('src');
        if (!img.complete || img.naturalWidth === 0) {
          const at = img.getBoundingClientRect();
          bad.push(`${name}: did not load (asked for ${img.loading || 'at once'}, ${img.complete ? 'finished without a picture' : 'never finished'}, ${Math.round(at.top + window.scrollY)} down the page${img.closest('.strip') ? ', in a list that lies on its side' : ''})`);
          continue;
        }
        // An upright screen may be given a picture of another shape. The size that counts is the one
        // written beside the file that was chosen.
        let from = img;
        let chosen = null;
        if (img.parentElement?.localName === 'picture') {
          for (const source of img.parentElement.querySelectorAll('source')) {
            const files = (source.getAttribute('srcset') || '').split(',').map((c) => new URL(c.trim().split(/\s+/)[0], document.baseURI).href);
            if (!files.includes(img.currentSrc)) continue;
            chosen = source;
            if (source.hasAttribute('width')) from = source;
            break;
          }
        }
        const w = Number(from.getAttribute('width'));
        const h = Number(from.getAttribute('height'));
        if (!w || !h) bad.push(`${name}: no width and height, so the page jumps when it arrives`);
        // The natural size is given in whole pixels of the page, after the browser has divided the file's own size
        // by the density it chose: allow for a pixel lost to rounding in the width and another in the height.
        else if (Math.abs(img.naturalHeight - (img.naturalWidth * h) / w) > 1 + h / w) bad.push(`${name}: says ${w}x${h}, is ${img.naturalWidth}x${img.naturalHeight}`);
        if (!img.alt.trim()) bad.push(`${name}: no description`);
        // Is it sharp? Count how many of its own pixels the picture has to one of the page's. Its natural size is
        // no guide, because the browser divides that by the density it chose: the file's own width is the one
        // written beside its name in the list it was chosen from.
        let own = img.naturalWidth;
        for (const el of [chosen, img]) {
          for (const c of (el?.getAttribute('srcset') || '').split(',')) {
            const [file, wide] = c.trim().split(/\s+/);
            if (file && /^\d+w$/.test(wide || '') && new URL(file, document.baseURI).href === img.currentSrc) own = Number(wide.slice(0, -1));
          }
        }
        const box = img.getBoundingClientRect();
        // a picture that covers its box is enlarged until both of the box's sides are filled
        const enlarged = getComputedStyle(img).objectFit === 'cover' ? Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight) * (img.naturalWidth / own) : box.width / own;
        const has = 1 / enlarged;
        // A screen finer than two pixels to one shows no more for it, and three quarters of what a screen could
        // show is not told from the whole of it. The picture behind the heading and the trailer's poster stand
        // for films and are as large as those are: they need only never be enlarged past their own pixels.
        const needs = img.closest('.art, .reel') ? 1 : Math.min(window.devicePixelRatio, 2) * 0.75;
        if (has < needs - 0.02) bad.push(`${name}: ${own} pixels wide and shown ${Math.round(box.width)} wide, which is ${has.toFixed(2)} of its pixels to one of the page's; on this screen ${needs} are wanted`);
      }
      return { bad, count: document.images.length };
    });
    assert(seen.count >= 20, `only ${seen.count} pictures were found on the page`);
    assert(seen.bad.length === 0, seen.bad.join('\n'));
    g.noProblems();
  });

  await check(`${label}: the bundled typeface is used, for Latin and for Devanagari`, async () => {
    const ok = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        latin: document.fonts.check('20px Tiro', 'Gandiva'),
        marks: document.fonts.check('20px Tiro', 'gāṇḍīva Śara-śayyā'),
        deva: document.fonts.check('20px Tiro', 'गाण्डीव'),
        body: getComputedStyle(document.body).fontFamily,
      };
    });
    assert(ok.latin && ok.marks && ok.deva, `not every face loaded: ${JSON.stringify(ok)}`);
    assert(/^["']?Tiro/.test(ok.body), `the body is set in ${ok.body}`);
  });

  // Tiro's own figures are old-style, and its 1 is then the size and shape of a small capital I.
  await check(`${label}: numbers are set in lining figures, so that 11 is not read as II`, async () => {
    const r = await page.evaluate(async () => {
      await document.fonts.ready;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const wrong = [];
      let seen = 0;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!/\d/.test(n.nodeValue)) continue;
        const el = n.parentElement;
        if (!el || el.closest('script, style, noscript')) continue;
        seen += 1;
        const asked = getComputedStyle(el).fontVariantNumeric;
        if (!asked.includes('lining-nums')) wrong.push(`"${n.nodeValue.trim().slice(0, 30)}" in <${el.localName}> asks for ${asked}`);
      }
      // and the browser draws them: the same digits are wider as lining figures than as old-style ones
      const width = (how) => {
        const span = document.createElement('span');
        span.textContent = '1150';
        span.style.cssText = `position:absolute;left:-999px;top:0;white-space:nowrap;font-size:100px;${how}`;
        document.body.append(span);
        const w = span.getBoundingClientRect().width;
        span.remove();
        return w;
      };
      return {
        seen,
        wrong,
        asThePageSetsThem: width(''),
        lining: width('font-variant-numeric:lining-nums'),
        oldStyle: width('font-variant-numeric:oldstyle-nums'),
      };
    });
    assert(r.seen > 0, 'found no numbers on the page');
    assert(r.wrong.length === 0, r.wrong.join('\n'));
    assert(
      Math.abs(r.asThePageSetsThem - r.lining) < 0.05 && Math.abs(r.asThePageSetsThem - r.oldStyle) > 1,
      `"1150" at 100px is ${r.asThePageSetsThem}px wide on the page; lining figures make it ${r.lining}px, old-style ones ${r.oldStyle}px`,
    );
  });

  if (s.touch) {
    await check(`${label}: what is tapped is large enough for a thumb`, async () => {
      const seen = await page.evaluate(() => {
        const named = (el) => (el.textContent.trim() || el.getAttribute('aria-label') || el.id).replace(/\s+/g, ' ').slice(0, 32);
        // whatever is on this screen at all: the links in the bar are only shown on a wide one
        const tapped = [...document.querySelectorAll('header a, a.btn, .motion, .share a, .share button, #reel-play')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        const small = tapped.flatMap((el) => {
          const r = el.getBoundingClientRect();
          return r.height >= 43.5 && r.width >= 43.5 ? [] : [`"${named(el)}" is ${Math.round(r.width)}x${Math.round(r.height)}`];
        });
        // and no two of them overlap
        const boxes = tapped.map((el) => [named(el), el.getBoundingClientRect()]);
        const overlap = [];
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const [a, b] = [boxes[i][1], boxes[j][1]];
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap.push(`"${boxes[i][0]}" and "${boxes[j][0]}"`);
          }
        return { count: tapped.length, small, overlap };
      });
      assert(seen.count >= 8, `only ${seen.count} things to tap were found`);
      assert(seen.small.length === 0, seen.small.join('\n'));
      assert(seen.overlap.length === 0, `these overlap: ${seen.overlap.join(', ')}`);
    });
  }
  await g.context.close();

  // The page has one face, the game's own dark one. A device that asks for a light page gets the same.
  await check(`${label}: the page is dark whichever scheme the device asks for, and its words stand clear of their ground`, async () => {
    for (const scheme of ['light', 'dark']) {
      const d = await open(browser, base, { ...s, scheme, motion: 'reduce' });
      const seen = await d.page.evaluate((selectors) => {
        const parts = (c) => c.match(/[\d.]+/g).map(Number);
        // the nearest thing behind the words that is painted in one solid colour
        const ground = (el) => {
          for (let n = el; n; n = n.parentElement) {
            const c = parts(getComputedStyle(n).backgroundColor);
            if (c.length < 4 || c[3] === 1) return getComputedStyle(n).backgroundColor;
            if (c[3] !== 0) return null; // half-clear, over whatever lies behind it: not to be judged by numbers
          }
          return null;
        };
        const pairs = [];
        for (const sel of selectors) {
          const all = [...document.querySelectorAll(sel)];
          if (all.length === 0) pairs.push({ sel, missing: true });
          for (const el of all) pairs.push({ sel, color: getComputedStyle(el).color, ground: ground(el) });
        }
        return { paper: getComputedStyle(document.body).backgroundColor, root: getComputedStyle(document.documentElement).backgroundColor, pairs };
      }, WORDS);
      for (const where of [seen.paper, seen.root]) assert(contrast(where, 'rgb(255, 255, 255)') > 15, `${scheme}: the page is painted ${where}`);
      const faint = new Set();
      for (const p of seen.pairs) {
        if (p.missing) faint.add(`nothing on the page matches ${p.sel}`);
        else if (!p.ground) faint.add(`${p.sel} stands on no solid ground`);
        else if (contrast(p.color, p.ground) < 4.5) faint.add(`${p.sel} has a contrast of ${contrast(p.color, p.ground).toFixed(2)} (${p.color} on ${p.ground})`);
      }
      assert(faint.size === 0, `${scheme}:\n${[...faint].join('\n')}`);
      d.noProblems();
      await d.context.close();
    }
  });
}

// --- the checks that are made once ---------------------------------------------------------------

async function once(browser, base) {
  await check('what is first drawn stays where it is: the typeface is part of the page, the picture has its place', async () => {
    // Hold the first picture back for a second, and note where things stand in every frame from the
    // first one that is shown.
    const g = await open(browser, null, {
      ...PHONE,
      before: async (page) => {
        await page.route(/\/hero-[^/]+\.(webp|jpg)$/, async (route) => {
          await new Promise((r) => setTimeout(r, 1000));
          await route.continue();
        });
        await page.addInitScript(() => {
          // only Chromium measures layout shift; elsewhere the positions sampled below are the evidence
          window.__shift = null;
          if (window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).includes('layout-shift')) {
            window.__shift = 0;
            new PerformanceObserver((list) => {
              for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shift += e.value;
            }).observe({ type: 'layout-shift', buffered: true });
          }
          window.__seen = [];
          const watch = ['h1', '#play-now', '#terms', '.counts', '#trailer', '#game'];
          const frame = () => {
            const shown = document.body && getComputedStyle(document.body).visibility === 'visible';
            const boxes = watch.map((sel) => document.querySelector(sel));
            if (shown && boxes.every(Boolean)) {
              const now = boxes.map((el) => Math.round(el.getBoundingClientRect().top + window.scrollY)).join(' ');
              const face = document.fonts.check('20px Tiro', 'Gandiva gāṇḍīva') && document.fonts.check('20px Tiro', 'गाण्डीव');
              const last = window.__seen[window.__seen.length - 1];
              if (!last || last.where !== now) window.__seen.push({ where: now, face, at: Math.round(performance.now()) });
            }
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        });
      },
    });
    await g.page.goto(base, { waitUntil: 'load' });
    await g.page.evaluate(() => document.fonts.ready);
    // long enough for the picture behind the heading to begin to move, where it does
    await g.page.waitForTimeout(1200);
    const seen = await g.page.evaluate(() => window.__seen);
    assert(seen.length > 0, 'the page was never shown');
    assert(seen[0].face, `the page was first shown, after ${seen[0].at} ms, before its typeface was ready`);
    assert(seen.length === 1, `things moved after the page was first shown (tops of heading, button, the line under it, counts, trailer, game): ${seen.map((f) => `${f.where} at ${f.at} ms`).join('  ->  ')}`);
    const fontFiles = g.requests.filter((u) => /\.woff2$/.test(u) && !/\/fonts\/tiro-(latin|latin-ext|devanagari)\.woff2$/.test(u));
    assert(fontFiles.length === 0, `the home page fetched a font it should carry itself: ${fontFiles.join(', ')}`);
    const shift = await g.page.evaluate(() => window.__shift);
    if (shift !== null) assert(shift < 0.005, `the layout shifted by ${shift.toFixed(4)} while loading (0.1 is the limit for "good")`);
    g.noProblems();
    await g.context.close();
  });

  await check('the first screen is light: few requests, no script to wait for, and the film waits its turn', async () => {
    const g = await open(browser, base, PHONE);
    await g.page.waitForLoadState('networkidle');
    const seen = await g.page.evaluate(() => {
      const entries = [performance.getEntriesByType('navigation')[0], ...performance.getEntriesByType('resource')];
      const ahead = new Set([...document.querySelectorAll('link[rel="prefetch"]')].map((l) => l.href));
      return {
        scripts: [...document.scripts].filter((sc) => sc.src).length,
        sheets: document.querySelectorAll('link[rel="stylesheet"]').length,
        // What the page fetches ahead for the game once it is idle is not part of its own weight, and
        // neither is the film, which is asked for only when everything else has arrived.
        files: entries.filter((e) => !ahead.has(e.name) && !/\/media\//.test(e.name)).map((e) => [e.name.split('/').pop() || 'index.html', e.encodedBodySize || e.transferSize || 0]),
      };
    });
    assert(seen.scripts === 0, `the home page fetches ${seen.scripts} script(s); it should need none`);
    assert(seen.sheets === 0, 'the home page waits for a style sheet; its styles should be in the page');
    const bytes = seen.files.reduce((n, f) => n + f[1], 0);
    assert(seen.files.length <= 8, `the first screen asks for ${seen.files.length} files: ${seen.files.map((f) => f[0]).join(', ')}`);
    if (bytes > 0) assert(bytes < 300_000, `the first screen weighs ${Math.round(bytes / 1024)} kB: ${JSON.stringify(seen.files)}`);
    const early = g.films().filter((f) => f.early);
    assert(early.length === 0, `the film was asked for before the page had loaded: ${early.map((f) => f.url).join(', ')}`);
    const films = [...new Set(g.films().map((f) => f.url.split('/').pop()))];
    assert(films.length <= 1, `more than one film was asked for: ${films.join(', ')}`);
    if (CHROMIUM) assert(films[0] === 'hero-p.mp4', `an upright phone was given ${JSON.stringify(films)} to play behind the heading`);
    // Each film is within its weight, and is served a piece at a time, as a phone's browser asks for it.
    for (const [file, most] of Object.entries(FILM_BUDGET)) {
      const r = await g.context.request.get(new URL(`media/${file}`, base).href, { headers: { range: 'bytes=0-1' } });
      assert(r.status() === 206, `${file}: asked for its first two bytes, the answer was HTTP ${r.status()}`);
      assert(/^video\/mp4/.test(r.headers()['content-type'] ?? ''), `${file} is served as ${r.headers()['content-type']}`);
      const whole = Number((r.headers()['content-range'] ?? '').split('/')[1]);
      assert(whole > 10_000 && whole <= most, `${file} weighs ${whole} bytes; ${most} is the most it may`);
    }
    g.noProblems();
    await g.context.close();
  });

  if (CHROMIUM) {
    await check('on a slow phone connection the first screen is drawn within 2.5 seconds', async () => {
      const g = await open(browser, null, {
        ...PHONE,
        before: async (page, context) => {
          const cdp = await context.newCDPSession(page);
          // "Slow 4G" as Lighthouse has it: 150 ms round trip, 1.6 Mbit/s down, 750 kbit/s up.
          await cdp.send('Network.enable');
          await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
          await page.addInitScript(() => {
            window.__lcp = 0;
            new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
          });
        },
      });
      await g.page.goto(base, { waitUntil: 'load' });
      await g.page.waitForTimeout(1500);
      const lcp = await g.page.evaluate(() => window.__lcp);
      assert(lcp > 0, 'no paint was measured');
      assert(lcp < 2500, `the largest thing on the first screen was drawn after ${Math.round(lcp)} ms`);
      note(`drawn after ${Math.round(lcp)} ms`);
      g.noProblems();
      await g.context.close();
    });
  }

  // A phone on its side has a fine screen and little room: it is given the lighter of the two wide cuts.
  for (const [s, file] of [[PHONE, 'hero-p.mp4'], [SIDEWAYS, 'hero-l.mp4'], [LAPTOP, 'hero-l.mp4'], [DESKTOP, 'hero-l-1080.mp4']]) {
    await check(`${s.name}: the picture behind the heading moves, and its button stops and starts it`, async () => {
      const g = await open(browser, base, s);
      const { page } = g;
      const can = await canPlay(page, H264);
      if (CHROMIUM) assert(can, 'this browser says it cannot play H.264, which every current phone and computer can');
      const began = can
        ? await page
            .waitForFunction(() => {
              const hero = document.getElementById('top');
              const film = hero.querySelector('.film');
              return hero.classList.contains('filming') && !film.paused && film.currentTime > 0.2 && getComputedStyle(film).opacity === '1';
            }, null, { timeout: 20000 })
            .then(() => true, () => false)
        : false;
      if (!began) {
        assert(!CHROMIUM, 'the picture behind the heading never began to move');
        // Without a decoder the page must simply stand still: no button, the picture in its place.
        await page.waitForTimeout(can ? 0 : 1200);
        const still = await page.evaluate(() => {
          const art = document.querySelector('.hero .art img');
          return { art: art.complete && art.naturalWidth > 0, filming: document.getElementById('top').classList.contains('filming') };
        });
        assert(still.art && !still.filming, `the picture does not stand in its place: ${JSON.stringify(still)}`);
        if (!can) assert(g.films().length === 0, 'a film was asked for by a browser that says it cannot play one');
        note(can ? 'this browser did not play the film on this machine; the picture stands still in its place' : 'this browser has no decoder for the film on this machine; the picture stands still');
        g.noProblems();
        await g.context.close();
        return;
      }
      const state = () =>
        page.evaluate(() => {
          const hero = document.getElementById('top');
          const film = hero.querySelector('.film');
          const button = document.getElementById('motion');
          const box = (el) => {
            const r = el.getBoundingClientRect();
            return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
          };
          return {
            src: film.currentSrc,
            attr: film.getAttribute('src'),
            paused: film.paused,
            muted: film.muted,
            loop: film.loop,
            inline: film.hasAttribute('playsinline'),
            shape: [film.videoWidth, film.videoHeight],
            filming: hero.classList.contains('filming'),
            label: button.getAttribute('aria-label'),
            shown: !button.hidden && button.getBoundingClientRect().width > 0,
            button: box(button),
            // What is tapped is measured by its box. Words are measured by where they are drawn: a paragraph's box
            // runs the full width of its column however short its line is.
            others: [
              ...[...hero.querySelectorAll('.act a'), document.querySelector('.top .go'), document.querySelector('.top .mark')].filter((el) => el.getBoundingClientRect().width > 0).map((el) => [el, box(el)]),
              ...[...hero.querySelectorAll('h1, .deva, .sub, .pitch, .terms')].flatMap((el) => {
                const range = document.createRange();
                range.selectNodeContents(el);
                return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0).map((r) => [el, { left: r.left, top: r.top, right: r.right, bottom: r.bottom }]);
              }),
            ].map(([el, at]) => [el.textContent.trim().replace(/\s+/g, ' ').slice(0, 24), at]),
            kept: (() => {
              try {
                return localStorage.getItem('gandiva.site.film');
              } catch {
                return 'refused';
              }
            })(),
            screen: [window.innerWidth, window.innerHeight],
          };
        });
      let now = await state();
      assert(now.src.endsWith(`/media/${file}`), `this screen was given ${now.src.split('/').pop()} to play, not ${file}`);
      assert(now.muted && now.loop && now.inline, `the film must be silent, go round, and stay in the page: ${JSON.stringify({ muted: now.muted, loop: now.loop, inline: now.inline })}`);
      assert(now.shape[0] > 0 && now.shape[0] > now.shape[1] === s.width > s.height, `the film is ${now.shape.join('x')} on a screen of ${s.width}x${s.height}`);
      assert(now.shown && now.label === 'Pause the moving picture', `the button to stop it: ${JSON.stringify({ shown: now.shown, label: now.label })}`);
      const b = now.button;
      assert(b.right - b.left >= 43.5 && b.bottom - b.top >= 43.5, `the button is ${Math.round(b.right - b.left)}x${Math.round(b.bottom - b.top)}`);
      assert(b.left >= 0 && b.top >= 0 && b.right <= now.screen[0] && b.bottom <= now.screen[1], 'the button is not wholly on the first screen');
      const under = now.others.filter(([, o]) => o.left < b.right && b.left < o.right && o.top < b.bottom && b.top < o.bottom).map(([name]) => name);
      assert(under.length === 0, `the button lies over: ${under.join(', ')}`);
      await g.shot(`${s.name.replaceAll(' ', '-')}-film`);

      // stop it
      await page.locator('#motion').click();
      await page.waitForFunction(() => document.querySelector('.film').paused);
      now = await state();
      assert(now.label === 'Play the moving picture' && now.kept === 'off', `after stopping it: ${JSON.stringify({ label: now.label, kept: now.kept })}`);

      // the choice is kept: on the next visit nothing is fetched, and the button offers it again
      g.asked.length = 0;
      await page.reload({ waitUntil: 'load' });
      await page.waitForTimeout(900);
      now = await state();
      assert(g.films().length === 0 && !now.attr && !now.filming, `a film was fetched for a reader who had stopped it: ${JSON.stringify({ asked: g.films().length, src: now.attr })}`);
      assert(now.shown && now.label === 'Play the moving picture', 'the button to start it again is not offered');

      // start it again
      await page.locator('#motion').click();
      await page.waitForFunction(() => document.getElementById('top').classList.contains('filming') && !document.querySelector('.film').paused && document.querySelector('.film').currentTime > 0.1, null, { timeout: 20000 });
      now = await state();
      assert(now.label === 'Pause the moving picture' && now.kept === 'on' && now.src.endsWith(`/media/${file}`), `after starting it again: ${JSON.stringify({ label: now.label, kept: now.kept, src: now.src })}`);

      // out of sight it rests, and it goes on when it is back
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.waitForFunction(() => document.querySelector('.film').paused);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForFunction(() => !document.querySelector('.film').paused);
      g.noProblems();
      await g.context.close();
    });
  }

  await check('the moving picture is done without: for stillness, on a spared or slow connection, and when it cannot be played', async () => {
    const still = async (who, options) => {
      const g = await open(browser, base, { ...PHONE, ...options });
      await g.page.waitForTimeout(1200);
      const seen = await g.page.evaluate(() => {
        const art = document.querySelector('.hero .art img');
        return {
          src: document.querySelector('.film').getAttribute('src'),
          button: !document.getElementById('motion').hidden,
          filming: document.getElementById('top').classList.contains('filming'),
          art: art.complete && art.naturalWidth > 0,
        };
      });
      assert(g.films().length === 0, `${who}: the film was asked for all the same (${g.films().map((f) => f.url.split('/').pop()).join(', ')})`);
      assert(!seen.src && !seen.button && !seen.filming && seen.art, `${who}: ${JSON.stringify(seen)}`);
      g.noProblems();
      await g.context.close();
    };
    const line = (about) => (page) =>
      page.addInitScript((c) => {
        Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => c });
      }, about);
    await still('a reader who has asked for stillness', { motion: 'reduce' });
    await still('a connection that is being spared', { before: line({ saveData: true, effectiveType: '4g' }) });
    await still('a slow connection', { before: line({ saveData: false, effectiveType: '3g' }) });
    await still('a very slow connection', { before: line({ saveData: false, effectiveType: 'slow-2g' }) });

    // A file that arrives and is no film: the picture stays, and no button is left behind.
    const g = await open(browser, null, { ...PHONE, before: notAFilm(/\/media\/hero-[^/]+\.mp4$/) });
    await g.page.goto(base, { waitUntil: 'load' });
    if (await canPlay(g.page, H264)) {
      const gaveUp = await g.page.waitForFunction(() => document.querySelector('.film').error !== null, null, { timeout: 15000 }).then(() => true, () => false);
      if (CHROMIUM) assert(gaveUp, 'a file that is no film raised no error');
      const seen = await g.page.evaluate(() => ({ button: !document.getElementById('motion').hidden, filming: document.getElementById('top').classList.contains('filming') }));
      assert(!seen.button && !seen.filming, `after a film that cannot be played: ${JSON.stringify(seen)}`);
    }
    if (CHROMIUM) g.noProblems();
    await g.context.close();
  });

  for (const [s, file, shape] of [[PHONE, 'trailer-p.mp4', 'tall'], [LAPTOP, 'trailer-l.mp4', 'wide']]) {
    await check(`${s.name}: the trailer plays in the page, in the ${shape} cut`, async () => {
      const g = await open(browser, base, s);
      const { page } = g;
      const can = await canPlay(page, H264_AAC);
      if (CHROMIUM) assert(can, 'this browser says it cannot play H.264 with AAC sound, which every current phone and computer can');
      const poster = page.locator('#reel-play');
      await poster.scrollIntoViewIfNeeded();
      assert(await posterArrives(page), "the trailer's poster picture did not arrive");
      const before = await page.evaluate(() => {
        const reel = document.getElementById('reel').getBoundingClientRect();
        const a = document.getElementById('reel-play');
        const img = a.querySelector('img');
        return {
          wide: a.href,
          tall: new URL(a.dataset.tall, document.baseURI).href,
          box: [reel.width, reel.height],
          still: [img.naturalWidth, img.naturalHeight],
          says: a.querySelector('.len').textContent,
          screen: [window.innerWidth, window.innerHeight],
        };
      });
      assert(/\/media\/trailer-l\.mp4$/.test(before.wide) && /\/media\/trailer-p\.mp4$/.test(before.tall), `the poster links to ${before.wide} and ${before.tall}`);
      assert(before.box[0] <= before.screen[0] && before.box[1] <= before.screen[1], `the trailer is ${before.box.map(Math.round).join('x')} on a screen of ${before.screen.join('x')}`);
      assert(before.box[0] > before.box[1] === (shape === 'wide') && before.still[0] > before.still[1] === (shape === 'wide'), `the poster is ${before.box.map(Math.round).join('x')}, its picture ${before.still.join('x')}; the ${shape} cut was expected`);
      assert(/^Play the trailer · \d+ seconds$/.test(before.says), `the poster says ${JSON.stringify(before.says)}`);
      if (!can) {
        note('this browser has no decoder for the trailer on this machine; the poster stays a plain link to the file');
        g.noProblems();
        await g.context.close();
        return;
      }
      await poster.click();
      const got = await page
        .waitForFunction(() => {
          const v = document.querySelector('#reel video');
          if (!v) return document.getElementById('reel-play') ? 'poster' : false;
          return v.currentTime > 0.3 ? 'playing' : false;
        }, null, { timeout: 30000 })
        .then((h) => h.jsonValue(), () => 'nothing');
      if (got !== 'playing') {
        assert(!CHROMIUM, `the trailer did not play (${got})`);
        note(`this browser did not play the trailer on this machine (${got})`);
        await g.context.close();
        return;
      }
      const now = await page.evaluate(() => {
        const reel = document.getElementById('reel');
        const v = reel.querySelector('video');
        const r = reel.getBoundingClientRect();
        return {
          src: v.currentSrc,
          controls: v.controls,
          muted: v.muted,
          inline: v.hasAttribute('playsinline'),
          named: v.getAttribute('aria-label'),
          focused: document.activeElement === v,
          error: v.error ? v.error.code : 0,
          film: [v.videoWidth, v.videoHeight],
          length: v.duration,
          klass: reel.className,
          box: [r.width, r.height],
          behind: document.querySelector('.film').paused,
          screen: [window.innerWidth, window.innerHeight],
        };
      });
      assert(now.error === 0, `the player reports error ${now.error}`);
      assert(now.src.endsWith(`/media/${file}`), `this screen was given ${now.src.split('/').pop()}, not ${file}`);
      assert(now.controls && !now.muted && now.inline && now.named && now.focused, `the player: ${JSON.stringify({ controls: now.controls, muted: now.muted, inline: now.inline, named: now.named, focused: now.focused })}`);
      assert(now.klass === `reel ${shape}`, `the trailer's frame is marked ${JSON.stringify(now.klass)}`);
      assert(now.film[0] > now.film[1] === (shape === 'wide') && now.box[0] > now.box[1] === (shape === 'wide'), `the film is ${now.film.join('x')} in a frame of ${now.box.map(Math.round).join('x')}`);
      assert(now.box[0] <= now.screen[0] && now.box[1] <= now.screen[1], `playing, the trailer is ${now.box.map(Math.round).join('x')} on a screen of ${now.screen.join('x')}`);
      assert(Math.abs(now.box[1] - before.box[1]) < 1.5, `the frame changed height when the trailer began: ${before.box[1]} to ${now.box[1]}`);
      assert(String(Math.round(now.length)) === before.says.match(/\d+/)[0], `the trailer plays for ${now.length} seconds; the poster says ${before.says}`);
      assert(now.behind, 'the picture behind the heading goes on moving while the trailer plays');
      await g.shot(`${s.name.replaceAll(' ', '-')}-trailer`);
      await page.evaluate(() => document.querySelector('#reel video').pause());
      g.noProblems();
      await g.context.close();
    });
  }

  await check('a trailer that cannot be played after all gives the poster back, as the plain link it was', async () => {
    const g = await open(browser, null, { ...LAPTOP, motion: 'reduce', before: notAFilm(/\/media\/trailer-[^/]+\.mp4$/) });
    await g.page.goto(base, { waitUntil: 'load' });
    if (!(await canPlay(g.page, H264_AAC))) {
      note('this browser has no decoder for the trailer on this machine, so the poster is never taken away');
      await g.context.close();
      return;
    }
    await g.page.locator('#reel-play').click();
    const back = await g.page.waitForFunction(() => !document.querySelector('#reel video') && !!document.getElementById('reel-play'), null, { timeout: 15000 }).then(() => true, () => false);
    if (!back) {
      assert(!CHROMIUM, 'a player that cannot play was left standing in the page');
      note('this browser raised no error for a file that is no film');
      await g.context.close();
      return;
    }
    const after = await g.page.evaluate(() => {
      const reel = document.getElementById('reel');
      const a = document.getElementById('reel-play');
      let stopped = null;
      // the page's own listener runs first; this one sees what it decided, and keeps the test on this page
      a.addEventListener('click', (ev) => {
        stopped = ev.defaultPrevented;
        ev.preventDefault();
      });
      a.click();
      return { klass: reel.className, stopped, player: !!reel.querySelector('video') };
    });
    assert(after.klass === 'reel', `the frame is left as ${JSON.stringify(after)}`);
    // the poster may have been taken away while its picture was still on its way: it must have it all the same
    assert(await posterArrives(g.page), 'the poster came back without its picture');
    assert(after.stopped === false && !after.player, 'the poster no longer opens the file itself');
    if (CHROMIUM) g.noProblems();
    await g.context.close();
  });

  await check('a list that lies on its side has its pictures before a thumb reaches them', async () => {
    const g = await open(browser, base, PHONE);
    const { page } = g;
    const there = () =>
      page.evaluate(() => {
        const list = document.querySelector('.cast');
        const all = [...list.querySelectorAll('img')];
        const missing = all.filter((img) => !(img.complete && img.naturalWidth > 0)).map((img) => (img.currentSrc || img.getAttribute('src') || '').split('/').pop());
        return { all: all.length, missing, late: all.filter((img) => img.loading === 'lazy').length, swept: list.scrollLeft, onItsSide: list.scrollWidth > list.clientWidth + 1 };
      });
    // while the list is far below, none of it is fetched
    let now = await there();
    assert(now.onItsSide && now.all >= 6, `the warriors on a phone: ${JSON.stringify(now)}`);
    assert(now.missing.length === now.all, `${now.all - now.missing.length} of the warriors' pictures were fetched before the list was anywhere near`);
    // bring the list onto the screen, and leave it unswept
    await page.evaluate(async () => {
      document.querySelector('.cast').scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page
      .waitForFunction(() => [...document.querySelectorAll('.cast img')].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 })
      .catch(() => {});
    now = await there();
    assert(now.swept === 0, 'the list was swept');
    // Some browsers fetch the hidden cards' pictures of their own accord and some wait for each card to be swept
    // into view, so the page asks for them all itself: none may be left to be fetched late.
    assert(now.late === 0, `${now.late} of the list's pictures are still left to be fetched only when their cards are swept into view`);
    assert(now.missing.length === 0, `with the list in view and not yet swept, these had not come: ${now.missing.join(', ')}`);
    g.noProblems();
    await g.context.close();
  });

  await check('someone who has played before is offered the way back in, with their best times', async () => {
    // The wording is held to the game's own reading of a save in tests/site.test.ts. Here it is seen in a browser.
    const stored = (save) => (page) =>
      page.addInitScript((text) => {
        try {
          localStorage.setItem('gandiva.save.v1', text);
        } catch {
          // the blank page a tab starts on has no storage
        }
      }, typeof save === 'string' ? save : JSON.stringify(save));
    const read = (page) =>
      page.evaluate(() => {
        const button = document.getElementById('play-now').getBoundingClientRect();
        const line = document.getElementById('terms').getBoundingClientRect();
        return {
          button: document.querySelector('#play-now span').textContent,
          terms: document.getElementById('terms').textContent,
          best: [...document.querySelectorAll('.chapters .best')].map((p) => (p.hidden ? null : p.textContent)),
          last: document.querySelector('.last .btn span').textContent,
          onScreen: button.top >= 0 && line.bottom <= window.innerHeight && button.left >= 0 && button.right <= window.innerWidth && line.left >= 0 && line.right <= window.innerWidth,
        };
      });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    const midway = { v: 1, unlocked: 2, chapter: 2, stage: 1, finished: false, records: { 0: { seconds: 412.7, accuracy: 0.613 }, 1: { seconds: 655.2, accuracy: 0.48 } }, settings: {} };
    for (const s of [PHONE, SCREENS[1], LAPTOP]) {
      const g = await open(browser, base, { ...s, before: stored(midway) });
      const seen = await read(g.page);
      assert(seen.button === 'Continue' && seen.terms === 'Chapter III. Your progress is kept in this browser.', `${s.name}, midway: ${JSON.stringify(seen)}`);
      assert(same(seen.best, ['Your best: 6:52 · accuracy 61%', 'Your best: 10:55 · accuracy 48%', null, null, null]), `${s.name}, midway, the best times read ${JSON.stringify(seen.best)}`);
      assert(seen.onScreen, `${s.name}: "Continue" and the line under it are not wholly on the first screen`);
      assert(seen.last === 'Play now', `the button at the foot of the page reads ${JSON.stringify(seen.last)}`);
      const best = g.page.locator('.chapters .best').first();
      await best.scrollIntoViewIfNeeded();
      assert(await best.isVisible(), `${s.name}: the best time is not shown beside its chapter`);
      await g.shot(`${s.name.replaceAll(' ', '-')}-returning`);
      g.noProblems();
      await g.context.close();
    }

    const through = { ...midway, unlocked: 4, chapter: 4, stage: 0, finished: true };
    let g = await open(browser, base, { ...PHONE, before: stored(through) });
    let seen = await read(g.page);
    assert(seen.button === 'Play again' && seen.terms === 'The war is fought through. Your progress is kept in this browser.', `the war fought through: ${JSON.stringify(seen)}`);
    g.noProblems();
    await g.context.close();

    for (const damaged of ['{not json', '[]', JSON.stringify({ ...midway, v: 2 })]) {
      g = await open(browser, base, { ...PHONE, before: stored(damaged) });
      seen = await read(g.page);
      assert(seen.button === 'Play now' && seen.terms === 'Free. Nothing to install, no account.' && seen.best.every((b) => b === null), `a save that reads ${damaged.slice(0, 20)}: ${JSON.stringify(seen)}`);
      g.noProblems();
      await g.context.close();
    }
  });

  await check('the parts of the page that rise into view all arrive', async () => {
    for (const s of [PHONE, LAPTOP]) {
      const g = await open(browser, base, s);
      const r = await g.page.evaluate(async () => {
        const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))));
        const named = (el) => `<${el.localName} class="${el.className}">`;
        const rising = [...document.querySelectorAll('main *')].filter((el) => getComputedStyle(el).animationName === 'rise');
        const faint = [];
        for (const el of rising) {
          // a fifth of the way down the screen, or as far up as the page can bring it
          const top = el.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: Math.max(0, top - window.innerHeight * 0.2), behavior: 'instant' });
          await frames();
          const cs = getComputedStyle(el);
          const moved = cs.transform !== 'none' && cs.transform !== 'matrix(1, 0, 0, 1, 0, 0)';
          if (Number(cs.opacity) < 0.99 || moved) faint.push(`${named(el)} is at opacity ${cs.opacity}${moved ? `, moved by ${cs.transform}` : ''}`);
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        // and nothing else on the page is left faint or hidden by a style
        const hidden = [...document.querySelectorAll('main section, main section > .wrap > *, .last, .last .wrap > *')]
          .filter((el) => !rising.includes(el) && el.localName !== 'script' && Number(getComputedStyle(el).opacity) < 0.99)
          .map(named);
        return { able: !!(window.CSS && CSS.supports('animation-timeline: view()')), rising: rising.length, faint, hidden };
      });
      assert(r.faint.length === 0, `${s.name}: brought a fifth of the way down the screen, these have still not arrived:\n${r.faint.slice(0, 8).join('\n')}`);
      assert(r.hidden.length === 0, `${s.name}: these are faint though nothing is bringing them in: ${r.hidden.slice(0, 8).join(', ')}`);
      if (r.able) assert(r.rising >= 20, `${s.name}: only ${r.rising} parts of the page rise into view`);
      else {
        assert(r.rising === 0, `${s.name}: ${r.rising} parts are animated in a browser that cannot tie an animation to the scroll`);
        note(`${s.name}: this browser cannot tie an animation to the scroll, so everything is simply there`);
      }
      g.noProblems();
      await g.context.close();
    }
    // and for a reader who has asked for stillness nothing rises at all
    const g = await open(browser, base, { ...LAPTOP, motion: 'reduce' });
    const still = await g.page.evaluate(() => ({
      rising: [...document.querySelectorAll('main *')].filter((el) => getComputedStyle(el).animationName !== 'none').length,
      glide: getComputedStyle(document.documentElement).scrollBehavior,
    }));
    assert(still.rising === 0 && still.glide === 'auto', `for a reader who has asked for stillness: ${JSON.stringify(still)}`);
    await g.context.close();
  });

  await check('the bar at the top stays in reach, and its links land clear of it', async () => {
    const g = await open(browser, base, { ...LAPTOP, motion: 'reduce' });
    const { page } = g;
    const bar = () =>
      page.evaluate(() => {
        const top = document.querySelector('.top');
        const go = top.querySelector('.go').getBoundingClientRect();
        return {
          solid: top.classList.contains('solid'),
          position: getComputedStyle(top).position,
          links: [...top.querySelectorAll('nav a')].filter((a) => a.getBoundingClientRect().width > 0).map((a) => a.getAttribute('href')),
          go: go.width > 0 && go.top >= 0 && go.bottom <= window.innerHeight && go.right <= window.innerWidth,
        };
      });
    let now = await bar();
    assert(now.position === 'fixed' && !now.solid && now.go, `at the top of the page the bar is ${JSON.stringify(now)}`);
    assert(now.links.length === 6, `on a wide screen the bar shows ${now.links.length} links: ${now.links.join(' ')}`);
    // the keyboard's way past it
    await page.keyboard.press('Tab');
    const skip = await page.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      return { klass: el.className, href: el.getAttribute('href'), onScreen: r.left >= 0 && r.top >= 0 && r.width > 0 };
    });
    assert(skip.klass === 'skip' && skip.href === '#main' && skip.onScreen, `the first stop of the Tab key is ${JSON.stringify(skip)}`);
    for (const href of now.links) {
      await page.locator(`.top nav a[href="${href}"]`).click();
      await page.waitForFunction((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return r.top > -1 && r.top < window.innerHeight * 0.5;
      }, href.slice(1));
      const where = await page.evaluate((id) => {
        const section = document.getElementById(id);
        return {
          top: section.getBoundingClientRect().top,
          heading: section.querySelector('h2').getBoundingClientRect().top,
          bar: document.querySelector('.top').getBoundingClientRect().bottom,
          hash: location.hash,
        };
      }, href.slice(1));
      assert(where.hash === href, `${href}: the address ends ${where.hash}`);
      assert(where.top >= where.bar - 1 && where.heading > where.bar, `${href}: it lands at ${Math.round(where.top)}px, its heading at ${Math.round(where.heading)}px, under a bar ${Math.round(where.bar)}px deep`);
    }
    await page.waitForFunction(() => document.querySelector('.top').classList.contains('solid'));
    now = await bar();
    assert(now.position === 'fixed' && now.go, `far down the page the bar is ${JSON.stringify(now)}`);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForFunction(() => !document.querySelector('.top').classList.contains('solid'));
    g.noProblems();
    await g.context.close();
  });

  await check('the address can be passed on, whole', async () => {
    const g = await open(browser, base, {
      ...PHONE,
      motion: 'reduce',
      before: CHROMIUM ? (_page, context) => context.grantPermissions(['clipboard-read', 'clipboard-write']) : undefined,
    });
    const { page } = g;
    const seen = await page.evaluate(() => {
      const row = document.querySelector('.share');
      const shown = (el) => !!el && !el.hidden && el.getBoundingClientRect().width > 0;
      const wa = row.querySelector('a[href^="https://wa.me/"]');
      const x = row.querySelector('a[href^="https://x.com/intent/tweet"]');
      return {
        home: document.querySelector('link[rel="canonical"]').href,
        wa: wa && new URL(wa.href).searchParams.get('text'),
        x: x && [new URL(x.href).searchParams.get('text'), new URL(x.href).searchParams.get('url')],
        away: [...row.querySelectorAll('a')].map((a) => `${a.target} ${a.rel}`),
        any: [shown(document.getElementById('share-any')), typeof navigator.share === 'function'],
        copy: [shown(document.getElementById('share-copy')), !!(navigator.clipboard && navigator.clipboard.writeText)],
      };
    });
    assert(seen.home === HOME, `the page gives its own address as ${seen.home}`);
    assert(seen.wa && seen.wa.startsWith(`${GAME_TITLE}.`) && seen.wa.endsWith(` ${HOME}`), `the message for WhatsApp reads ${JSON.stringify(seen.wa)}`);
    assert(seen.x && seen.x[0].startsWith(`${GAME_TITLE}.`) && seen.x[1] === HOME, `the post for X reads ${JSON.stringify(seen.x)}`);
    assert(seen.away.length === 2 && seen.away.every((a) => a === '_blank noopener noreferrer'), `the links that leave the site open as ${JSON.stringify(seen.away)}`);
    // each button is offered exactly where the browser can do what it says
    assert(seen.any[0] === seen.any[1], `"Share" is ${seen.any[0] ? 'shown' : 'hidden'} in a browser that ${seen.any[1] ? 'can' : 'cannot'} share`);
    assert(seen.copy[0] === seen.copy[1], `"Copy the link" is ${seen.copy[0] ? 'shown' : 'hidden'} in a browser that ${seen.copy[1] ? 'can' : 'cannot'} copy`);
    if (CHROMIUM) {
      const copy = page.locator('#share-copy');
      await copy.scrollIntoViewIfNeeded();
      await copy.click();
      await page.waitForFunction(() => document.getElementById('share-copy').textContent === 'Link copied');
      const after = await page.evaluate(async () => ({ copied: await navigator.clipboard.readText(), said: document.getElementById('share-said').textContent }));
      assert(after.copied === HOME, `what was copied is ${JSON.stringify(after.copied)}`);
      assert(after.said === 'The link has been copied.', `a screen reader is told ${JSON.stringify(after.said)}`);
      await page.waitForFunction(() => document.getElementById('share-copy').textContent === 'Copy the link', null, { timeout: 5000 });
    }
    g.noProblems();
    await g.context.close();
  });

  await check('every link on the page, and everything it names in its head, leads somewhere', async () => {
    const g = await open(browser, base, { ...LAPTOP, motion: 'reduce' });
    const get = (href, options) => g.context.request.get(href, options);
    const links = await g.page.evaluate(() =>
      [...document.querySelectorAll('a[href]')].map((a) => ({ raw: a.getAttribute('href'), href: a.href, text: a.textContent.trim().slice(0, 40) })),
    );
    assert(links.length >= 15, `only ${links.length} links were found`);
    const bad = [];
    for (const l of links) {
      if (l.raw.startsWith('#')) {
        if (!(await g.page.evaluate((id) => !!document.getElementById(id), l.raw.slice(1)))) bad.push(`${l.raw}: nothing on the page has that name`);
      } else if (l.href.startsWith(base)) {
        // a film is asked for a piece at a time; anything else whole
        const r = await get(l.href, FILM.test(l.href) ? { headers: { range: 'bytes=0-1' } } : undefined);
        if (!r.ok()) bad.push(`${l.raw}: HTTP ${r.status()}`);
      } else if (/^https:\/\/(wa\.me\/\?text=|x\.com\/intent\/tweet\?)/.test(l.href)) {
        // the two ways of passing the address on; what they carry is checked above
      } else if (!/^https:\/\/github\.com\/ssnsonu13-ai(\/arjuna-kurukshetra(\/|$)|$)/.test(l.href)) {
        bad.push(`${l.raw}: leaves the site for somewhere unexpected`);
      }
    }
    assert(bad.length === 0, bad.join('\n'));

    // the things the page names in its head
    const head = await g.page.evaluate(() => {
      const all = (sel) => [...document.querySelectorAll(sel)];
      const sets = all('link[rel="preload"][imagesrcset]').flatMap((l) => l.getAttribute('imagesrcset').split(',').map((c) => new URL(c.trim().split(/\s+/)[0], document.baseURI).href));
      return {
        files: [...all('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"], link[rel="preload"], link[rel="prefetch"]').map((l) => l.href), ...sets],
        icon: document.querySelector('link[rel="apple-touch-icon"]')?.href,
        manifest: document.querySelector('link[rel="manifest"]')?.href,
        // each picture the page asks for early must be one the page then uses
        early: sets.filter((u) => !all('.hero .art source').some((s) => s.srcset.split(',').some((c) => new URL(c.trim().split(/\s+/)[0], document.baseURI).href === u))),
        card: document.querySelector('meta[property="og:image"]')?.content ?? '',
        told: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      };
    });
    assert(head.files.length >= 10, `only ${head.files.length} files are named in the head`);
    for (const href of new Set(head.files)) {
      const r = await get(href);
      assert(r.ok(), `${href}: HTTP ${r.status()}`);
    }
    assert(head.early.length === 0, `asked for early and then not used: ${head.early.join(', ')}`);

    /** The size a PNG says it is, from its first chunk. */
    const pngSize = async (href) => {
      const r = await get(href);
      assert(r.ok() && /image\/png/.test(r.headers()['content-type'] ?? ''), `${href} is not served as a PNG`);
      const body = await r.body();
      return `${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`;
    };
    assert(head.icon && (await pngSize(head.icon)) === '180x180', 'the icon for a phone\'s home screen is not 180 pixels square');
    assert(head.manifest, 'the page names no manifest');
    const manifest = await (await get(head.manifest)).json();
    assert(manifest.name === GAME_TITLE && manifest.short_name === 'GANDIVA', `the manifest names the game ${JSON.stringify([manifest.name, manifest.short_name])}`);
    const start = new URL(manifest.start_url, head.manifest).href;
    assert(start === new URL('play/', base).href, `installed, the game would open at ${start}`);
    assert(new URL(manifest.scope, head.manifest).href === base, `installed, it would keep to ${manifest.scope}`);
    assert((await get(start)).ok(), `${start} does not open`);
    assert(manifest.icons.length >= 3 && manifest.icons.some((i) => i.purpose === 'maskable'), `the manifest lists ${manifest.icons.length} icons`);
    for (const icon of manifest.icons) {
      const size = await pngSize(new URL(icon.src, head.manifest).href);
      assert(size === icon.sizes, `${icon.src} says it is ${icon.sizes} and is ${size}`);
    }

    assert(/\/og\.jpg$/.test(head.card), `the picture for link previews is ${JSON.stringify(head.card)}`);
    const card = await get(new URL('og.jpg', base).href);
    assert(card.ok() && /image\/jpeg/.test(card.headers()['content-type'] ?? ''), 'og.jpg is not served as a JPEG');
    // what search engines are told about the game and its trailer
    assert(head.told['@type'] === 'VideoGame' && head.told.name === GAME_TITLE && head.told.url === HOME, `search engines are told ${JSON.stringify([head.told['@type'], head.told.name, head.told.url])}`);
    assert(head.told.trailer.contentUrl === `${HOME}media/trailer-l.mp4`, `the trailer is said to be at ${head.told.trailer.contentUrl}`);
    g.noProblems();
    await g.context.close();
  });

  await check('the page reads the same with scripts turned off', async () => {
    const g = await open(browser, base, { ...PHONE, scripts: false });
    assert((await g.page.locator('h1').textContent()) === 'Gandiva', 'no heading');
    assert(await g.page.locator('#play-now').isVisible(), 'no way to the game');
    assert((await g.page.locator('#play-now').getAttribute('href')) === './play/', 'the way to the game is not a plain link');
    assert(/\/media\/trailer-l\.mp4$/.test(await g.page.locator('#reel-play').getAttribute('href')), 'the trailer is not a plain link to its file');
    assert(await g.page.locator('.hero .art img').isVisible(), 'the picture behind the heading is not shown');
    assert(await g.page.locator('#motion').isHidden(), 'a button that needs scripts is shown');
    assert(await g.page.locator('#share-copy').isHidden(), 'a button that needs scripts is shown');
    assert((await g.page.locator('#chapters h3').count()) === 5, 'the five chapters are not all there');
    assert((await g.page.locator('.astras > li').count()) === 5, 'the five astras are not all there');
    assert((await g.page.locator('.cast > li').count()) === 6, 'the six warriors are not all there');
    assert((await g.page.locator('.verse').count()) === 4, 'the four verses are not all there');
    assert(g.films().length === 0, 'a film was fetched with scripts turned off');
    g.noProblems();
    await g.context.close();
  });

  await check('"Play now" opens the game', async () => {
    // The game itself is tested in Chromium (e2e/smoke.mjs). In another engine only what is certain to be
    // a fault is counted here, an uncaught error or a file that does not arrive, and not what its WebGL
    // or sound may print to the console.
    const g = await open(browser, base, { ...LAPTOP, quiet: !CHROMIUM });
    await g.page.locator('#play-now').click();
    await g.page.waitForURL(/\/play\/$/);
    assert((await g.page.title()) === GAME_TITLE, `the page that opened is titled ${JSON.stringify(await g.page.title())}`);
    // The game draws with WebGL. A test browser that has none must be told so plainly; any other must reach the menu.
    await g.page.waitForFunction(
      () => document.querySelectorAll('nav.menu button').length > 0 || /needs WebGL/.test(document.body.innerText),
      null,
      { timeout: 90000 },
    );
    const menu = await g.page.evaluate(() => [...document.querySelectorAll('nav.menu button')].map((b) => b.textContent));
    const noGl = menu.length === 0;
    if (CHROMIUM) assert(!noGl, 'the game said it needs WebGL');
    if (!noGl) assert(menu[0] === 'Begin' && menu.includes('How to play'), `the title menu reads ${JSON.stringify(menu)}`);
    else note('this browser has no WebGL here; the game said so');
    await g.shot('game');
    if (!noGl) g.noProblems();
    await g.context.close();
  });

  await check('a wrong address gets a page that leads back', async () => {
    const g = await open(browser, null, PHONE);
    const r = await g.context.request.get(new URL('404.html', base).href);
    assert(r.ok(), `404.html: HTTP ${r.status()}`);
    const html = await r.text();
    assert(html.includes('href="/arjuna-kurukshetra/"') && html.includes('href="/arjuna-kurukshetra/play/"'), 'the page for wrong addresses does not link home and to the game');
    await g.context.close();
  });
}

// --- run ----------------------------------------------------------------------------------------

const engine = playwright[ENGINE];
if (!engine) {
  console.error(`BROWSER must be chromium, firefox or webkit, not "${ENGINE}".`);
  process.exit(2);
}
const server = process.env.BASE_URL ? null : await serveDist({ delay: Number(process.env.SLOW_MS) || 0 });
const base = process.env.BASE_URL ?? server.url;
console.log(`Testing ${base} in ${ENGINE}`);
const browser = await engine.launch(
  CHROMIUM
    ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
    : {},
);
try {
  for (const s of SCREENS) await screen(browser, base, s);
  await once(browser, base);
} finally {
  await browser.close();
  await server?.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
