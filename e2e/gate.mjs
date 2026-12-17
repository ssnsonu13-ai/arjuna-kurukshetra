// Checks the sign-in screen of the game page, when sign-in is on.
// Prints login=on or login=off to $GITHUB_OUTPUT, so the workflow knows whether to play the game through.
//   BASE_URL  the address of the home page of a running site (else dist/ is served)
import { appendFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serveDist } from './serve.mjs';

const server = process.env.BASE_URL ? null : await serveDist({ delay: 0 });
const url = new URL('play/', process.env.BASE_URL ?? server.url).href;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
let login = 'off';
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.login, null, { timeout: 30000 });
  login = await page.evaluate(() => document.documentElement.dataset.login);
  console.log(`sign-in is ${login} at ${url}`);
  if (login === 'on') {
    await page.locator('#gate form').waitFor({ state: 'visible', timeout: 30000 });
    for (const sel of ['input[name=email]', 'input[name=password]', 'button[name=signin]', 'button[name=signup]']) {
      if (!(await page.locator(`#gate ${sel}`).isVisible())) throw new Error(`the sign-in screen has no ${sel}`);
    }
    // the loading screen leaves only when the game has started: behind the sign-in screen it must still be there
    const started = await page.evaluate(() => {
      const boot = document.getElementById('boot');
      return !boot || boot.classList.contains('gone');
    });
    if (started) throw new Error('the game started before anyone signed in');
    const privacy = await page.locator('#gate a').getAttribute('href');
    const res = await page.request.get(new URL(privacy, url).href);
    if (res.status() !== 200) throw new Error(`the privacy page answered ${res.status()}`);
    if (errors.length) throw new Error(`errors on the sign-in screen: ${errors.join(' | ')}`);
    console.log('ok    the sign-in screen shows, the game waits behind it, the privacy page opens');
  }
} finally {
  await browser.close();
  server?.close();
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `login=${login}\n`);
}
