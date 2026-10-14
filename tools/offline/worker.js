/* global self, caches, fetch, URL, crypto */
/* BUILD_MANIFEST */
/* global build */
// One complete release per scope. Do not activate an update over a running game.
const base = new URL('./', self.location.href);
const prefix = 'standing-wave-offline:' + base.href + ':';
const name = prefix + build.version;
const paths = [...build.assets.map((asset) => asset.path), 'build-info.json'];
const urlFor = (path) => new URL(path, base).href;
const digest = async (response) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())), (n) => n.toString(16).padStart(2, '0')).join('');

async function saveRelease() {
  const manifest = await fetch(urlFor('build-info.json'), { cache: 'no-store', redirect: 'error' });
  if (!manifest.ok) throw Error('Missing build record');
  const info = await manifest.clone().json();
  if (info.source.fingerprint !== build.fingerprint || !Array.isArray(info.assets)) throw Error('Mixed build record');
  const listed = info.assets.filter((asset) => asset.path !== 'sw.js').map(({ path, sha256 }) => ({ path, sha256 })).sort((a, b) => a.path.localeCompare(b.path));
  if (JSON.stringify(listed) !== JSON.stringify(build.assets)) throw Error('Mixed build assets');
  const cache = await caches.open(name);
  // Installation cannot become ready until every response matches this build.
  for (const asset of build.assets) {
    const response = await fetch(urlFor(asset.path), { cache: 'no-store', redirect: 'error' });
    if (!response.ok || await digest(response) !== asset.sha256) throw Error('Incomplete build');
    await cache.put(urlFor(asset.path), response);
  }
  await cache.put(urlFor('build-info.json'), manifest);
}
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      await saveRelease();
    } catch (error) {
      try { await caches.delete(name); } catch { /* Storage can be denied. */ }
      throw error;
    }
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Other applications and other installations of this game own their caches.
    try { for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== name) await caches.delete(key); } catch { /* Online play still works. */ }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  let path = url.pathname.slice(base.pathname.length);
  if (path === '') path = 'index.html';
  if (!paths.includes(path) || (url.search && !path.endsWith('.html'))) return;
  event.respondWith((async () => {
    try { const stored = await (await caches.open(name)).match(urlFor(path)); if (stored) return stored; } catch { /* Fall back to network if storage is unavailable. */ }
    return fetch(event.request);
  })());
});
self.addEventListener('message', (event) => {
  if (event.data !== 'offline-status' || !event.ports[0]) return;
  event.waitUntil((async () => {
    let ready = false;
    try {
      const cache = await caches.open(name);
      ready = (await Promise.all(paths.map((path) => cache.match(urlFor(path))))).every(Boolean);
      // A browser may evict retained files without removing the registration.
      // Refill only the same verified release; a newer build must wait normally.
      if (!ready) { await saveRelease(); ready = true; }
    } catch { /* Never advertise a missing cache. Retain any surviving entries. */ }
    event.ports[0].postMessage({ ready });
  })());
});
