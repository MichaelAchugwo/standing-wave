import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export interface OfflineAsset { path: string; sha256: string }
export const offlineVersion = (assets: OfflineAsset[], fingerprint: string): string => createHash('sha256').update(JSON.stringify({ fingerprint, assets })).digest('hex');
export async function offlineWorker(assets: OfflineAsset[], fingerprint: string): Promise<string> {
  const template = await readFile(new URL('./worker.js', import.meta.url), 'utf8');
  return template.replace('/* BUILD_MANIFEST */', `const build = ${JSON.stringify({ fingerprint, assets, version: offlineVersion(assets, fingerprint) })};`);
}
export async function emitOfflineWorker(directory: string, fingerprint: string): Promise<void> {
  const assets: OfflineAsset[] = [];
  async function visit(prefix: string) {
    for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
      const path = prefix + entry.name;
      if (entry.isDirectory()) await visit(path + '/');
      else if (entry.isFile() && path !== 'sw.js' && path !== 'build-info.json') {
        assets.push({ path, sha256: createHash('sha256').update(await readFile(join(directory, path))).digest('hex') });
      }
    }
  }
  await visit(''); assets.sort((a, b) => a.path.localeCompare(b.path));
  await writeFile(join(directory, 'sw.js'), await offlineWorker(assets, fingerprint));
}
