import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { strings } from '../src/ui/strings';

const banned = /\b(waves?|frequenc(?:y|ies)|Hz|resonances?|diffraction|interference|band[ -]gaps?|decibels?)\b/gi;
export function auditPlayerText(catalog: Record<string, unknown>): { bannedMatches: number; stringFieldsAudited: number } {
  let bannedMatches = 0;
  let stringFieldsAudited = 0;
  for (const [key, value] of Object.entries(catalog)) {
    if (typeof value !== 'string') throw new Error(`Non-string catalog field: ${key}`);
    if (key === 'title' && value === strings.title) continue;
    stringFieldsAudited += 1;
    bannedMatches += [...value.matchAll(banned)].length;
  }
  return { bannedMatches, stringFieldsAudited };
}

export async function auditBuild(directory = 'dist') {
  const files: { path: string; bytes: number; sha256: string }[] = [];
  async function visit(path: string): Promise<void> {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) await visit(child);
      else {
        const data = await readFile(child);
        files.push({ path: relative(directory, child).replaceAll('\\', '/'), bytes: data.byteLength, sha256: createHash('sha256').update(data).digest('hex') });
      }
    }
  }
  await visit(directory);
  files.sort((a, b) => a.path.localeCompare(b.path));
  const catalog = JSON.parse(await readFile(join(directory, 'player-text.json'), 'utf8')) as Record<string, unknown>;
  if (JSON.stringify(catalog) !== JSON.stringify(strings)) throw new Error('Built catalog does not match the source used by the UI');
  const text = auditPlayerText(catalog);
  return { ...text, bundleBytes: files.reduce((sum, file) => sum + file.bytes, 0), files };
}
