import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

const publicFiles = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'network.webp'];

export default defineConfig({
  base: './',
  plugins: [{
    // Both plain HTTP specimen pages and Vite builds use the same public plates.
    name: 'office-public-art',
    enforce: 'pre',
    transform(source, id) {
      if (id.endsWith('.css')) return source.replace(/(?:\.\.\/)+public\/(office\/|network\.webp)/g, '/$1');
    },
  }, {
    name: 'offline-game',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files = ['index.html', ...publicFiles];
      for (const file of publicFiles) {
        hash.update(readFileSync(new URL(`./public/${file}`, import.meta.url)));
      }
      for (const [path, entry] of Object.entries(bundle)) {
        files.push(path);
        hash.update(entry.type === 'asset' ? entry.source : entry.code);
      }

      for (const name of readdirSync(new URL('./public/office/', import.meta.url)).sort()) {
        hash.update(readFileSync(new URL('./public/office/' + name, import.meta.url)));
      }
      const version = hash.digest('hex').slice(0, 12);
      const precache = JSON.stringify([...new Set(files)]);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const scope = self.registration.scope;
const prefix = \`trucks-and-stuff:\${scope}:\`;
const cacheName = prefix + '${version}';
const urls = ${precache}.map((path) => new URL(path, scope).href);
const index = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});

// Artwork visible before the worker first took control is already in HTTP cache.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'visible-art') return;
  const art = new URL('office/', scope).href;
  const seen = event.data.urls.filter(url => typeof url === 'string' && url.startsWith(art));
  event.waitUntil(caches.open(cacheName).then(cache => Promise.all(seen.map(async url => {
    if (!await cache.match(url)) await cache.add(url);
  }))));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => await cache.match(index) || fetch(request))
    );
  } else if (request.url.startsWith(new URL('office/', scope).href)) {
    event.respondWith(caches.open(cacheName).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }));
  } else if (urls.includes(request.url)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => await cache.match(request.url) || fetch(request))
    );
  }
});
`,
      });
    },
  }],
});
