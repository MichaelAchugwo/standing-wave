import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

/** The source a gameplay run depends on: the commit, whether the tree was
 * dirty, and a fingerprint of every tracked or untracked file under src/ and
 * tools/gameplay/ plus the package manifests. Runners record it before they
 * start and compare it again while they run. */
export const git = (...command: string[]) => execFileSync('git', command, { encoding: 'utf8', windowsHide: true }).trim();

export async function sourceFingerprint() {
  const files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(p)).sort(), hash = createHash('sha256');
  for (const path of files) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}

export async function sourceState() {
  return { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain', '--untracked-files=normal'), fingerprint: await sourceFingerprint() };
}

/** Throws when the source or commit no longer match the recorded state. */
export async function assertSourceUnchanged(source: { commit: string; fingerprint: string }, message: string) {
  if (await sourceFingerprint() !== source.fingerprint || git('rev-parse', 'HEAD') !== source.commit) throw new Error(message);
}
