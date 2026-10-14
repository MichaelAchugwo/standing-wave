import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { offlineWorker, offlineVersion } from '../../tools/offline/build';

// Serve actual built assets. Synthetic releases differ only in a marker and build
// identity; corrupt/denied variants exercise installation failure in a real worker.
type Variant = 'a' | 'bad' | 'b' | 'denied';
let server: Server, origin: string, current: Variant = 'a';
const releases = new Map<Variant, Map<string, Buffer>>();
const versions = new Map<Variant, string>();
const hash = (body: Buffer | string) => createHash('sha256').update(body).digest('hex');
test.beforeAll(async () => {
  const info = JSON.parse(await readFile('dist/build-info.json', 'utf8')) as { source: { fingerprint: string }; assets: { path: string; bytes: number; sha256: string }[] };
  for (const variant of ['a', 'bad', 'b', 'denied'] as const) {
    const files = new Map<string, Buffer>();
    for (const asset of info.assets) if (asset.path !== 'sw.js') files.set(asset.path, await readFile('dist/' + asset.path));
    files.set('index.html', Buffer.from(files.get('index.html')!.toString().replace('</head>', `<meta name="offline-release" content="${variant}"></head>`)));
    const assets = [...files].map(([path, body]) => ({ path, sha256: hash(body) })).sort((a, b) => a.path.localeCompare(b.path));
    // Different emitted builds can share source inputs (e.g. a toolchain change).
    // They must still remain isolated while an update waits or fails.
    const fingerprint = hash('same-source-different-assets');
    versions.set(variant, offlineVersion(assets, fingerprint));
    let worker = await offlineWorker(assets, fingerprint);
    if (variant === 'denied') worker = "Object.defineProperty(self, 'caches', { get() { throw new Error('Synthetic cache denial'); } });\n" + worker;
    files.set('sw.js', Buffer.from(worker));
    const listed = [...files].map(([path, body]) => ({ path, sha256: hash(body), bytes: body.length })).sort((a, b) => a.path.localeCompare(b.path));
    files.set('build-info.json', Buffer.from(JSON.stringify({ ...info, source: { ...info.source, fingerprint }, assets: listed })));
    if (variant === 'bad') files.set('player-text.json', Buffer.from('{"corrupt":"incomplete deployment"}'));
    releases.set(variant, files);
  }
  server = createServer((request, response) => {
    const url = new URL(request.url!, 'http://localhost');
    if (url.pathname === '/observer') { response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Outside game scope</title>'); return; }
    const path = url.pathname.replace(/^\/(game|other)\//, '') || 'index.html', body = releases.get(current)!.get(path);
    if (!body) { response.writeHead(404).end(); return; }
    const mime = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : path.endsWith('.svg') ? 'image/svg+xml' : 'application/json';
    response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); if (!address || typeof address === 'string') throw Error('Missing fixture port');
  origin = `http://127.0.0.1:${address.port}`;
});
test.afterAll(async () => { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); });

test('failed updates preserve the release; complete updates wait for all tabs and preserve other scopes', async ({ page, context }) => {
  test.setTimeout(60000); current = 'a';
  const peer = await context.newPage(); await peer.goto(origin + '/other/?backend=webgl2');
  await expect(peer.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  await page.goto(origin + '/game/?backend=webgl2'); await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  await peer.goto(origin + '/game/?backend=webgl2'); await expect(peer.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  await page.evaluate(async () => { await (await caches.open('unrelated-application')).put('./unrelated', new Response('preserved')); });
  current = 'bad';
  await page.evaluate(async () => {
    const registration = (await navigator.serviceWorker.getRegistration())!; await registration.update();
    const worker = registration.installing;
    if (worker) await new Promise<void>((resolve) => { const check = () => { if (worker.state === 'redundant' || worker.state === 'installed') resolve(); }; worker.addEventListener('statechange', check); check(); });
  });
  expect(await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())!.waiting))).toBe(false);
  expect(await page.evaluate(() => caches.keys())).not.toContain('standing-wave-offline:' + origin + '/game/:' + versions.get('bad'));
  await page.reload(); await expect(page.locator('meta[name="offline-release"]')).toHaveAttribute('content', 'a');
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  current = 'b'; await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())!.waiting))).toBe(true);
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'update');
  await peer.reload(); await expect(peer.locator('meta[name="offline-release"]')).toHaveAttribute('content', 'a');
  await peer.close();
  const observer = await context.newPage(); await observer.goto(origin + '/observer');
  await page.goto('about:blank');
  await expect.poll(() => observer.evaluate(() => caches.keys())).not.toContain('standing-wave-offline:' + origin + '/game/:' + versions.get('a'));
  const keys = await observer.evaluate(() => caches.keys());
  expect(keys).toContain('standing-wave-offline:' + origin + '/game/:' + versions.get('b'));
  expect(keys).toContain('standing-wave-offline:' + origin + '/other/:' + versions.get('a')); expect(keys).toContain('unrelated-application');
  await context.setOffline(true); await page.goto(origin + '/game/?backend=webgl2');
  await expect(page.locator('meta[name="offline-release"]')).toHaveAttribute('content', 'b');
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
});

test('cache denial during first install preserves online room startup and reports unavailable', async ({ page }) => {
  current = 'denied'; const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(origin + '/game/?backend=webgl2');
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'unavailable');
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await page.locator('#begin').click(); await page.locator('#start').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean } } }).roomPrototype.snapshot().active)).toBe(true);
  expect(errors).toEqual([]);
});

test('an evicted cache is not advertised offline and is rebuilt when connected', async ({ page, context }) => {
  current = 'a'; await page.goto(origin + '/game/?backend=webgl2');
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  await page.evaluate(async () => {
    const key = (await caches.keys()).find((name) => name.includes('/game/:'))!;
    await (await caches.open(key)).delete(new URL('./player-text.json', location.href).href);
  });
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'unavailable');
  await context.setOffline(false); await page.reload();
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  expect(await page.evaluate(async () => Boolean(await caches.match(new URL('./player-text.json', location.href).href)))).toBe(true);
  await context.setOffline(true); await page.reload();
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
});
