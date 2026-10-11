// Serve only the verified benchmark build on loopback; the Sauce tunnel supplies access.
import process from 'node:process';
import console from 'node:console';
import { createServer } from 'node:https';
import { createServer as createProxy } from 'node:http';
import { connect } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { URL } from 'node:url';
import { verifiedBuild } from '../perf-preflight/provenance.ts';

const privateDirectory = process.env.SW_SAUCE_PRIVATE_DIR;
if (!privateDirectory) throw new Error('SW_SAUCE_PRIVATE_DIR must point to the local certificate directory.');
const build = await verifiedBuild(resolve('.'), resolve('artifacts/perf-preflight/dist'));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer({
  key: await readFile(resolve(privateDirectory, 'benchmark.key')),
  cert: await readFile(resolve(privateDirectory, 'benchmark.pem')),
}, (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end();
  if (request.headers.host !== 'benchmark.standing-wave.test:8443') return response.writeHead(421).end();
  let path;
  try { path = new URL(request.url, 'https://benchmark.standing-wave.test:8443').pathname; }
  catch { return response.writeHead(400).end(); }
  const name = path === '/' ? 'index.html' : path.slice(1);
  const bytes = build.bytes.get(name);
  if (!bytes) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': mime[extname(name)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(request.method === 'HEAD' ? undefined : bytes);
});
server.listen(8443, '127.0.0.1', () => console.log(JSON.stringify({
  serving: 'https://benchmark.standing-wave.test:8443/',
  commit: build.info.source.commit, sourceFingerprint: build.info.source.fingerprint,
  assetFingerprint: build.info.assetFingerprint, files: [...build.bytes.keys()],
})));

// Domain filters alone would expose every loopback port through the hostname.
// This upstream proxy restricts the tunnel to this single HTTPS service.
const proxy = createProxy((_request, response) => response.writeHead(403).end());
proxy.on('connect', (request, client, head) => {
  if (request.url !== 'benchmark.standing-wave.test:8443') {
    client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  const upstream = connect(8443, '127.0.0.1', () => {
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) upstream.write(head);
    client.pipe(upstream); upstream.pipe(client);
  });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
  client.on('close', () => upstream.destroy());
  upstream.on('close', () => client.destroy());
});
proxy.listen(8033, '127.0.0.1', () => console.log('Port-restricted upstream proxy ready.'));
