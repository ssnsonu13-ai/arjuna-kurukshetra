/**
 * Serves the build in dist/ for the browser tests, under the same sub-path GitHub Pages uses,
 * so that a path which only works from the root of a domain is caught here.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = resolve(ROOT, 'dist');
export const MOUNT = '/arjuna-kurukshetra/';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
};

/** Text is sent compressed to a browser that takes it so, as GitHub Pages sends it: what a test weighs is then what a visitor fetches. */
const SQUEEZED = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.xml', '.webmanifest']);
const squeezed = new Map();

/**
 * Serve dist/ under MOUNT on a free port.
 *
 * `delay` is how many milliseconds each request waits for its answer. A server on the same machine answers
 * at once, which no real one does: a test that reads something before it has had time to arrive passes here
 * and fails against the published site. With a delay, it fails here first.
 */
export async function serveDist({ delay = 0 } = {}) {
  await readFile(resolve(DIST, 'index.html')).catch(() => {
    throw new Error('dist/index.html not found: run "npm run build" first.');
  });
  const server = createServer(async (req, res) => {
    if (delay > 0) await new Promise((done) => setTimeout(done, delay));
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    if (!path.startsWith(MOUNT)) {
      res.writeHead(404).end('not found');
      return;
    }
    let rel = path.slice(MOUNT.length);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = resolve(DIST, rel);
    if (file !== DIST && !file.startsWith(DIST + sep)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    let body;
    try {
      body = await readFile(file);
    } catch {
      res.writeHead(404).end('not found');
      return;
    }
    const head = { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
    // A browser asks for video a piece at a time, and GitHub Pages answers such requests. So does this.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && (range[1] !== '' || range[2] !== '')) {
      const start = range[1] === '' ? Math.max(0, body.length - Number(range[2])) : Number(range[1]);
      const end = range[1] === '' || range[2] === '' ? body.length - 1 : Math.min(Number(range[2]), body.length - 1);
      if (start > end || start >= body.length) {
        res.writeHead(416, { 'content-range': `bytes */${body.length}` }).end();
        return;
      }
      res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1 });
      res.end(body.subarray(start, end + 1));
      return;
    }
    if (SQUEEZED.has(extname(file)) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
      if (!squeezed.has(file)) squeezed.set(file, gzipSync(body));
      body = squeezed.get(file);
      Object.assign(head, { 'content-encoding': 'gzip', vary: 'accept-encoding' });
    }
    res.writeHead(200, { ...head, 'content-length': body.length });
    res.end(body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return { url: `http://127.0.0.1:${port}${MOUNT}`, close: () => new Promise((done) => server.close(done)) };
}
