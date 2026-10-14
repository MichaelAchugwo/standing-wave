import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import process from 'node:process';

export interface FileDigest { path: string; bytes: number; sha256: string }
export interface SourceProvenance {
  kind?: 'acoustic-lab' | 'room-prototype';
  commit: string;
  dirty: boolean;
  nodeVersion: string;
  files: FileDigest[];
  fingerprint: string;
}
export interface BuildInfo {
  schemaVersion: 1;
  builtAt: string;
  source: SourceProvenance;
  assets: FileDigest[];
  assetFingerprint: string;
}

export const hashBytes = (value: Uint8Array | string): string => createHash('sha256').update(value).digest('hex');
const digest = (path: string, bytes: Uint8Array): FileDigest => ({ path, bytes: bytes.byteLength, sha256: hashBytes(bytes) });
const fingerprint = (files: FileDigest[]): string => hashBytes(JSON.stringify(files));

async function listFiles(root: string, directory = root): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const groups = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(root, path);
    if (!entry.isFile()) throw new Error(`Unexpected non-file in benchmark provenance: ${path}`);
    return [relative(root, path).replaceAll('\\', '/')];
  }));
  return groups.flat().sort();
}

export async function sourceProvenance(repositoryRoot: string, kind?: 'acoustic-lab' | 'room-prototype'): Promise<SourceProvenance> {
  if (kind !== undefined && kind !== 'acoustic-lab' && kind !== 'room-prototype') throw new Error('Unknown benchmark source scope.');
  const directories = kind ? ['tools/perf-preflight', 'tools/acoustic-lab', 'tools/offline', 'src'] : ['tools/perf-preflight'];
  const benchmarkPaths = (await Promise.all(directories.map(async (directory) => (await listFiles(join(repositoryRoot, directory))).map((path) => `${directory}/${path}`)))).flat();
  const paths = [
      'package.json', 'package-lock.json', 'tsconfig.json', 'tools/build.mjs', 'tools/windows-realpath.mjs',
    ...(kind ? ['index.html', 'bench.html', 'room.html', 'vite.config.ts', 'tools/gameplay/hand-bell-fixture.ts'] : []),
    ...benchmarkPaths,
  ].sort();
  const files = await Promise.all(paths.map(async (path) => digest(path, await readFile(join(repositoryRoot, path)))));
  const git = (args: string[]) => execFileSync('git', args, { cwd: repositoryRoot, encoding: 'utf8' }).trim();
  return {
    ...(kind ? { kind } : {}),
    commit: git(['rev-parse', 'HEAD']), dirty: git(['status', '--porcelain']).length > 0,
    nodeVersion: process.version, files, fingerprint: fingerprint(files),
  };
}

export async function emitBuildInfo(repositoryRoot: string, dist: string, source: SourceProvenance): Promise<void> {
  const after = await sourceProvenance(repositoryRoot, source.kind);
  if (source.commit !== after.commit || source.fingerprint !== after.fingerprint) {
    throw new Error('Benchmark source changed during the build; rebuild before testing.');
  }
  const paths = (await listFiles(dist)).filter((path) => path !== 'build-info.json');
  const assets = await Promise.all(paths.map(async (path) => digest(path, await readFile(join(dist, path)))));
  const info: BuildInfo = {
    schemaVersion: 1, builtAt: new Date().toISOString(), source, assets, assetFingerprint: fingerprint(assets),
  };
  await writeFile(join(dist, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
}

/** Validate disk provenance, then freeze the exact verified response bytes for this run. */
export async function verifiedBuild(repositoryRoot: string, dist: string): Promise<{
  info: BuildInfo;
  bytes: Map<string, Uint8Array>;
  fileDigests: Map<string, FileDigest>;
}> {
  const infoBytes = await readFile(join(dist, 'build-info.json'));
  const info = JSON.parse(infoBytes.toString('utf8')) as BuildInfo;
  if (info.schemaVersion !== 1 || !Array.isArray(info.assets) || !info.source?.fingerprint) {
    throw new Error('Missing or invalid benchmark build provenance; run npm run bench:build.');
  }
  const current = await sourceProvenance(repositoryRoot, info.source.kind);
  if (info.source.commit !== current.commit || info.source.fingerprint !== current.fingerprint) {
    throw new Error('Stale benchmark build: Git HEAD or benchmark source differs; run npm run bench:build.');
  }
  const paths = (await listFiles(dist)).filter((path) => path !== 'build-info.json');
  const bytes = new Map<string, Uint8Array>();
  const assets = await Promise.all(paths.map(async (path) => {
    const content = await readFile(join(dist, path));
    bytes.set(path, content);
    return digest(path, content);
  }));
  if (fingerprint(assets) !== info.assetFingerprint || JSON.stringify(assets) !== JSON.stringify(info.assets)) {
    throw new Error('Benchmark output assets changed after the build; run npm run bench:build.');
  }
  bytes.set('build-info.json', infoBytes);
  const fileDigests = new Map(assets.map((asset) => [asset.path, asset]));
  fileDigests.set('build-info.json', digest('build-info.json', infoBytes));
  return { info, bytes, fileDigests };
}
