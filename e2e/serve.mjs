/**
 * Serves the build in dist/ for the browser tests, under the same sub-path GitHub Pages uses,
 * so that a path which only works from the root of a domain is caught here.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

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

/** Serve dist/ under MOUNT on a free port. */
export async function serveDist() {
  await readFile(resolve(DIST, 'index.html')).catch(() => {
    throw new Error('dist/index.html not found: run "npm run build" first.');
  });
  const server = createServer(async (req, res) => {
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
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return { url: `http://127.0.0.1:${port}${MOUNT}`, close: () => new Promise((done) => server.close(done)) };
}
