/**
 * Browser test of the home page (the site around the game).
 *
 *   npm run build && npm run e2e:site
 *
 * The build in dist/ is served from a sub-path, as GitHub Pages serves it. On a phone, a small
 * phone, a tablet and two desktop sizes the page must:
 *   - load with no console errors and no failed requests;
 *   - fit the screen, with nothing wider than it;
 *   - show its heading and a way to play on the first screen;
 *   - load every picture, each with its size reserved so that nothing jumps;
 *   - use the bundled typeface, for Latin and for Devanagari;
 *   - set its numbers in lining figures;
 *   - keep everything that is tapped large enough for a thumb;
 *   - be readable in the dark scheme;
 *   - work with scripts turned off.
 * And once: nothing may move once the page has first been laid out, the first screen must be light
 * enough for a slow phone connection, every link on the page must lead somewhere, and "Play it" must
 * open the game.
 *
 * Environment:
 *   BROWSER=chromium|firefox|webkit   which engine to test in (default chromium)
 *   BASE_URL                          test a site that is already running instead of dist/
 *   E2E_SHOTS=dir                     also save screenshots into this directory
 */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as playwright from 'playwright';
import { serveDist } from './serve.mjs';

const ENGINE = process.env.BROWSER || 'chromium';
const SHOTS = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : '';
const GAME_TITLE = 'GANDIVA: Arjuna at Kurukshetra';

const SCREENS = [
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'small phone', width: 360, height: 640, touch: true },
  { name: 'tablet', width: 820, height: 1180, touch: true },
  { name: 'laptop', width: 1440, height: 900, touch: false },
  { name: 'desktop', width: 1920, height: 1080, touch: false },
];

// --- a very small test harness -------------------------------------------------------------

const results = [];

function assert(cond, message) {
  if (!cond) throw new Error(message);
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

/** Open a page in a fresh browser context and collect everything that goes wrong on it. */
async function open(browser, url, { width, height, touch = false, scheme = 'light', scripts = true, before, quiet = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    // Firefox has no "mobile" mode in Playwright; the touch screen and the size are what matter here.
    ...(ENGINE === 'firefox' ? {} : { isMobile: touch }),
    colorScheme: scheme,
    javaScriptEnabled: scripts,
  });
  const page = await context.newPage();
  const problems = [];
  const requests = [];
  page.on('console', (m) => {
    if (quiet || (m.type() !== 'error' && m.type() !== 'warning')) return;
    if (NOISE.test(m.text())) return;
    problems.push(`console ${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`request failed: ${r.url()} (${r.failure()?.errorText ?? '?'})`));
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
    noProblems: () => assert(problems.length === 0, `the page reported problems:\n${problems.join('\n')}`),
    shot: async (name) => {
      if (!SHOTS) return;
      await mkdir(SHOTS, { recursive: true });
      await page.screenshot({ path: resolve(SHOTS, `site-${ENGINE}-${name}.png`) });
    },
  };
}

/** Scroll through the whole page so that pictures which wait to be near the screen are fetched. */
async function readToTheEnd(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await Promise.all(
      [...document.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))),
    );
    window.scrollTo(0, 0);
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

// --- the checks, for one screen size ------------------------------------------------------------

async function screen(browser, base, s) {
  const label = `${s.name} (${s.width}x${s.height})`;
  const g = await open(browser, base, s);
  const { page } = g;

  await check(`${label}: loads with no errors, and the first screen offers the game`, async () => {
    await page.evaluate(() => document.fonts.ready);
    const first = await page.evaluate(() => {
      const box = (el) => el?.getBoundingClientRect();
      const h1 = box(document.querySelector('h1'));
      const plays = [...document.querySelectorAll('a[href$="play/"]')].map(box).filter((b) => b.width > 0);
      return {
        h1: h1 && h1.top >= 0 && h1.bottom <= window.innerHeight,
        play: plays.some((b) => b.top >= 0 && b.bottom <= window.innerHeight && b.left >= 0 && b.right <= window.innerWidth),
        heading: document.querySelector('h1')?.textContent,
      };
    });
    assert(first.heading === 'Gandiva', `the heading reads ${JSON.stringify(first.heading)}`);
    assert(first.h1, 'the heading is not wholly on the first screen');
    assert(first.play, 'no link to the game is on the first screen');
    await g.shot(`${s.name.replace(' ', '-')}-top`);
    g.noProblems();
  });

  await check(`${label}: nothing is wider than the screen`, async () => {
    const wide = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const out = [];
      if (document.documentElement.scrollWidth > w) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth} > ${w}`);
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right < 0 || r.bottom < 0) continue; // parked off-screen on purpose (skip link, table head)
        if (r.right > w + 0.5 || r.left < -0.5) out.push(`<${el.tagName.toLowerCase()} class="${el.className}"> spans ${Math.round(r.left)}..${Math.round(r.right)} of ${w}`);
      }
      return out.slice(0, 6);
    });
    assert(wide.length === 0, wide.join('\n'));
  });

  await check(`${label}: every picture loads, with its place kept for it`, async () => {
    await readToTheEnd(page);
    const bad = await page.evaluate(() =>
      [...document.images].flatMap((img) => {
        const name = img.currentSrc.split('/').pop() || img.getAttribute('src');
        const out = [];
        if (!img.complete || img.naturalWidth === 0) return [`${name}: did not load`];
        const w = Number(img.getAttribute('width'));
        const h = Number(img.getAttribute('height'));
        if (!w || !h) out.push(`${name}: no width and height, so the page jumps when it arrives`);
        // the natural size is reported in whole CSS pixels, so allow for one pixel of rounding
        else if (Math.abs(img.naturalHeight - (img.naturalWidth * h) / w) > 1) out.push(`${name}: says ${w}x${h}, is ${img.naturalWidth}x${img.naturalHeight}`);
        if (!img.alt.trim()) out.push(`${name}: no description`);
        const shown = img.getBoundingClientRect().width * window.devicePixelRatio;
        if (img.naturalWidth < shown * 0.66) out.push(`${name}: ${img.naturalWidth}px wide, shown at ${Math.round(shown)}px: blurred`);
        return out;
      }),
    );
    assert(bad.length === 0, bad.join('\n'));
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
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('header nav a, a.btn')].flatMap((a) => {
          const r = a.getBoundingClientRect();
          return r.height >= 44 && r.width >= 24 ? [] : [`"${a.textContent.trim()}" is ${Math.round(r.width)}x${Math.round(r.height)}`];
        }),
      );
      assert(small.length === 0, small.join('\n'));
      // and no two of them overlap
      const overlap = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('header a')].map((a) => [a.textContent.trim(), a.getBoundingClientRect()]);
        const out = [];
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const [a, b] = [boxes[i][1], boxes[j][1]];
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`"${boxes[i][0]}" and "${boxes[j][0]}"`);
          }
        return out;
      });
      assert(overlap.length === 0, `these overlap: ${overlap.join(', ')}`);
    });
  }
  await g.context.close();

  await check(`${label}: the dark scheme is readable`, async () => {
    for (const scheme of ['light', 'dark']) {
      const d = await open(browser, base, { ...s, scheme });
      const seen = await d.page.evaluate(() => {
        const paper = getComputedStyle(document.body).backgroundColor;
        const of = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const cs = getComputedStyle(el);
          const bg = cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? null : cs.backgroundColor;
          return { sel, color: cs.color, bg };
        };
        return { paper, pairs: ['body', '.label', '.deva', '.origin', 'figcaption', 'a.btn', '.verse .label', '.verse [lang="sa"]'].map(of).filter(Boolean) };
      });
      const card = await d.page.evaluate(() => {
        const v = document.querySelector('.verse');
        return v ? getComputedStyle(v).backgroundColor : null;
      });
      for (const p of seen.pairs) {
        const bg = p.bg ?? (p.sel.startsWith('.verse') && card ? card : seen.paper);
        const ratio = contrast(p.color, bg);
        assert(ratio >= 4.5, `${scheme}: ${p.sel} has a contrast of ${ratio.toFixed(2)} (${p.color} on ${bg})`);
      }
      const dark = contrast(seen.paper, 'rgb(255, 255, 255)') > 4;
      assert(dark === (scheme === 'dark'), `${scheme}: the page background is ${seen.paper}`);
      if (scheme === 'dark') await d.shot(`${s.name.replace(' ', '-')}-dark`);
      d.noProblems();
      await d.context.close();
    }
  });
}

// --- the checks that are made once ---------------------------------------------------------------

async function once(browser, base) {
  const phone = SCREENS[0];

  await check('what is first drawn stays where it is: the typeface is part of the page, the picture has its place', async () => {
    // Hold the first picture back for a second, and note where things stand in every frame from the
    // first one that is shown.
    const g = await open(browser, null, {
      ...phone,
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
          const watch = ['h1', 'a.btn', '.entry figure', '.counts', '#game'];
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
    await g.page.waitForTimeout(500);
    const seen = await g.page.evaluate(() => window.__seen);
    assert(seen.length > 0, 'the page was never shown');
    assert(seen[0].face, `the page was first shown, after ${seen[0].at} ms, before its typeface was ready`);
    assert(seen.length === 1, `things moved after the page was first shown (tops of heading, button, picture, counts, next section): ${seen.map((f) => `${f.where} at ${f.at} ms`).join('  ->  ')}`);
    const fontFiles = g.requests.filter((u) => /\.woff2$/.test(u) && !/\/fonts\/tiro-(latin|latin-ext|devanagari)\.woff2$/.test(u));
    assert(fontFiles.length === 0, `the home page fetched a font it should carry itself: ${fontFiles.join(', ')}`);
    const shift = await g.page.evaluate(() => window.__shift);
    if (shift !== null) assert(shift < 0.005, `the layout shifted by ${shift.toFixed(4)} while loading (0.1 is the limit for "good")`);
    g.noProblems();
    await g.context.close();
  });

  await check('the first screen is light: few requests, and no script to wait for', async () => {
    const g = await open(browser, base, phone);
    await g.page.waitForLoadState('networkidle');
    const seen = await g.page.evaluate(() => {
      const entries = [performance.getEntriesByType('navigation')[0], ...performance.getEntriesByType('resource')];
      const ahead = new Set([...document.querySelectorAll('link[rel="prefetch"]')].map((l) => l.href));
      return {
        scripts: [...document.scripts].filter((sc) => sc.src).length,
        sheets: document.querySelectorAll('link[rel="stylesheet"]').length,
        // what the page fetches ahead for the game, once it is idle, is not part of its own weight
        files: entries.filter((e) => !ahead.has(e.name)).map((e) => [e.name.split('/').pop() || 'index.html', e.encodedBodySize || e.transferSize || 0]),
      };
    });
    assert(seen.scripts === 0, `the home page fetches ${seen.scripts} script(s); it should need none`);
    assert(seen.sheets === 0, 'the home page waits for a style sheet; its styles should be in the page');
    const bytes = seen.files.reduce((n, f) => n + f[1], 0);
    assert(seen.files.length <= 8, `the first screen asks for ${seen.files.length} files: ${seen.files.map((f) => f[0]).join(', ')}`);
    if (bytes > 0) assert(bytes < 260_000, `the first screen weighs ${Math.round(bytes / 1024)} kB: ${JSON.stringify(seen.files)}`);
    g.noProblems();
    await g.context.close();
  });

  if (ENGINE === 'chromium') {
    await check('on a slow phone connection the first screen is drawn within 2.5 seconds', async () => {
      const g = await open(browser, null, {
        ...phone,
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
      console.log(`        (drawn after ${Math.round(lcp)} ms)`);
      g.noProblems();
      await g.context.close();
    });
  }

  await check('every link on the page leads somewhere', async () => {
    const g = await open(browser, base, SCREENS[3]);
    const links = await g.page.evaluate(() =>
      [...document.querySelectorAll('a[href]')].map((a) => ({ raw: a.getAttribute('href'), href: a.href, text: a.textContent.trim().slice(0, 40) })),
    );
    const bad = [];
    for (const l of links) {
      if (l.raw.startsWith('#')) {
        if (!(await g.page.evaluate((id) => !!document.getElementById(id), l.raw.slice(1)))) bad.push(`${l.raw}: nothing on the page has that name`);
      } else if (l.href.startsWith(base)) {
        const r = await g.context.request.get(l.href);
        if (!r.ok()) bad.push(`${l.raw}: HTTP ${r.status()}`);
      } else if (!/^https:\/\/github\.com\/ssnsonu13-ai(\/arjuna-kurukshetra(\/|$)|$)/.test(l.href)) {
        bad.push(`${l.raw}: leaves the site for somewhere unexpected`);
      }
    }
    assert(bad.length === 0, bad.join('\n'));
    // the things the page names in its head
    for (const sel of ['link[rel="icon"]', 'link[rel="preload"]', 'link[rel="prefetch"]']) {
      for (const href of await g.page.evaluate((q) => [...document.querySelectorAll(q)].map((l) => l.href), sel)) {
        const r = await g.context.request.get(href);
        assert(r.ok(), `${sel} ${href}: HTTP ${r.status()}`);
      }
    }
    const og = await g.page.evaluate(() => document.querySelector('meta[property="og:image"]')?.content ?? '');
    assert(/\/og\.jpg$/.test(og), `the picture for link previews is ${JSON.stringify(og)}`);
    const card = await g.context.request.get(new URL('og.jpg', base).href);
    assert(card.ok() && /image\/jpeg/.test(card.headers()['content-type'] ?? ''), 'og.jpg is not served as a JPEG');
    await g.context.close();
  });

  await check('the page reads the same with scripts turned off', async () => {
    const g = await open(browser, base, { ...phone, scripts: false });
    assert((await g.page.locator('h1').textContent()) === 'Gandiva', 'no heading');
    assert(await g.page.locator('a.btn').first().isVisible(), 'no way to the game');
    assert((await g.page.locator('#chapters h3').count()) === 5, 'the five chapters are not all there');
    g.noProblems();
    await g.context.close();
  });

  await check('"Play it" opens the game', async () => {
    // The game itself is tested in Chromium (e2e/smoke.mjs). In another engine only what is certain to be
    // a fault is counted here, an uncaught error or a file that does not arrive, and not what its WebGL
    // or sound may print to the console.
    const g = await open(browser, base, { ...SCREENS[3], quiet: ENGINE !== 'chromium' });
    await g.page.locator('a.btn').first().click();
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
    if (ENGINE === 'chromium') assert(!noGl, 'the game said it needs WebGL');
    if (!noGl) assert(menu[0] === 'Begin' && menu.includes('How to play'), `the title menu reads ${JSON.stringify(menu)}`);
    else console.log('        (this browser has no WebGL here; the game said so)');
    await g.shot('game');
    if (!noGl) g.noProblems();
    await g.context.close();
  });

  await check('a wrong address gets a page that leads back', async () => {
    const g = await open(browser, null, phone);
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
const server = process.env.BASE_URL ? null : await serveDist();
const base = process.env.BASE_URL ?? server.url;
console.log(`Testing ${base} in ${ENGINE}`);
const browser = await engine.launch(
  ENGINE === 'chromium'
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
