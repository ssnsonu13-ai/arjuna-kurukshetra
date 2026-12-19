import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

/**
 * Two things are done to the home page once the build knows its files.
 *
 * The three faces of the typeface it is set in are written into the page itself. A font that
 * arrives after the text has been drawn makes the lines break differently and everything below
 * them jump; a font that is part of the page cannot arrive late.
 *
 * And the page asks the browser to fetch the game's files when it has nothing else to do, so that
 * "Play now" opens the game without a wait. Their names carry a hash and are only known here.
 */
function homePage(): Plugin[] {
  const fontUrl = /url\((["']?)\/fonts\/(tiro-[a-z-]+\.woff2)\1\)/g;
  return [
    {
      name: 'gandiva:home-fonts',
      apply: 'build',
      transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
          if (ctx.path !== '/index.html') return html;
          let faces = 0;
          const out = html.replace(fontUrl, (_all, _quote, name: string) => {
            faces++;
            return `url(data:font/woff2;base64,${readFileSync(resolve(ROOT, 'public/fonts', name)).toString('base64')})`;
          });
          if (faces !== 3) throw new Error(`expected to write 3 font faces into the home page, found ${faces}`);
          return out;
        },
      },
    },
    {
      name: 'gandiva:home-prefetch',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          if (!ctx.bundle || ctx.path !== '/index.html') return html;
          const chunks = Object.keys(ctx.bundle).filter((f) => /^assets\/(play|Game|three)-[^/]+\.(js|css)$/.test(f));
          const ahead = [
            ...chunks.sort().map((f) => ({ rel: 'prefetch', href: `./${f}`, as: f.endsWith('.css') ? 'style' : 'script' })),
            // the game's own copies of the typeface (its Devanagari face is the whole one)
            ...['tiro-latin', 'tiro-latin-ext', 'tiro-devanagari'].map((f) => ({ rel: 'prefetch', href: `./fonts/${f}.woff2`, as: 'font', type: 'font/woff2', crossorigin: '' })),
          ];
          return ahead.map((attrs) => ({ tag: 'link', attrs, injectTo: 'head' as const }));
        },
      },
    },
  ];
}

// Relative base so the same build runs from GitHub Pages (/<repo>/), a custom
// domain, or any static file server without rebuilding.
export default defineConfig({
  base: './',
  plugins: [homePage()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    // Small pictures stay files of their own. Written into the page, they would be fetched by everyone
    // who opens it, including the many who never scroll as far as the pictures.
    assetsInlineLimit: 0,
    rolldownOptions: {
      // Three pages: the home page at the root, the game itself under play/, and the Unity edition under unity/.
      input: { home: 'index.html', play: 'play/index.html', unity: 'unity/index.html' },
      output: {
        // three.js changes far less often than the game: give it a chunk (and a cache entry) of its own.
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
  // the Unity project's own working folders hold many thousands of files the site never uses
  server: { host: true, watch: { ignored: ['**/unity/Library/**', '**/unity/Temp/**', '**/unity/Logs/**'] } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
