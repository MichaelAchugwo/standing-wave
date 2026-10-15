import { expect, it } from 'vitest';
import { continueChapter, parseProgress, PROGRESS_KEY, readProgress, saveChapterProgress } from '../../src/game/progress';

function memory(initial: string | null = null) {
  let value = initial;
  const storage = { getItem: (key: string) => { expect(key).toBe(PROGRESS_KEY); return value; },
    setItem: (key: string, text: string) => { expect(key).toBe(PROGRESS_KEY); value = text; } };
  return { storage: () => storage, value: () => value };
}
it('saves only reached entrances and completion, preserves progress on replay, and clamps unavailable content', () => {
  const store = memory(); expect(readProgress(store.storage).status).toBe('empty');
  expect(saveChapterProgress(1, false, store.storage)).toBe(true);
  expect(readProgress(store.storage).progress).toEqual({ version: 1, checkpointChapter: 1, completedChapters: [] });
  saveChapterProgress(1, true, store.storage);
  expect(continueChapter(readProgress(store.storage).progress!)).toBe(2);
  saveChapterProgress(2, false, store.storage);
  expect(readProgress(store.storage).progress!.completedChapters).toEqual([1]);
  saveChapterProgress(2, true, store.storage); saveChapterProgress(3, true, store.storage);
  saveChapterProgress(1, false, store.storage); saveChapterProgress(1, true, store.storage);
  expect(readProgress(store.storage).progress).toEqual({ version: 1, checkpointChapter: 4, completedChapters: [1, 2, 3] });
  expect(continueChapter(readProgress(store.storage).progress!)).toBe(3);
});
it('rejects malformed, duplicate, inconsistent and out-of-range saves without trusting stored links', () => {
  const valid = { version: 1, checkpointChapter: 2, completedChapters: [1] };
  for (const invalid of [null, [], {}, { ...valid, version: 0 }, { ...valid, checkpointChapter: 0 }, { ...valid, checkpointChapter: 10 },
    { ...valid, checkpointChapter: 1.5 }, { ...valid, completedChapters: [1, 1] }, { ...valid, completedChapters: [3] },
    { ...valid, completedChapters: ['1'] }, { ...valid, href: 'https://example.com' }]) {
    expect(() => parseProgress(invalid)).toThrow();
    expect(readProgress(memory(JSON.stringify(invalid)).storage).status).toBe('invalid');
  }
  expect(readProgress(memory('{').storage).status).toBe('invalid');
});
it('contains getter, read and quota failures without reporting a save', () => {
  const denied = () => { throw new Error('Denied'); };
  expect(readProgress(denied).status).toBe('unavailable'); expect(saveChapterProgress(1, true, denied)).toBe(false);
  const readDenied = () => ({ getItem: denied, setItem: () => { throw new Error('Must not write'); } });
  expect(saveChapterProgress(1, false, readDenied)).toBe(false);
  const quota = () => ({ getItem: () => null, setItem: denied });
  expect(saveChapterProgress(1, true, quota)).toBe(false);
});
it('preserves future versions and recovers corrupt data only when saving an actual reached entrance', () => {
  const future = memory(JSON.stringify({ version: 2, checkpointChapter: 8 }));
  const before = future.value(); expect(readProgress(future.storage).status).toBe('newer');
  expect(saveChapterProgress(1, true, future.storage)).toBe(false); expect(future.value()).toBe(before);
  const corrupt = memory('{'); expect(readProgress(corrupt.storage).status).toBe('invalid'); expect(corrupt.value()).toBe('{');
  expect(saveChapterProgress(2, false, corrupt.storage)).toBe(true);
  expect(readProgress(corrupt.storage).progress).toEqual({ version: 1, checkpointChapter: 2, completedChapters: [] });
});
it('merges previously saved completion and owns parsed arrays', () => {
  const store = memory(); saveChapterProgress(2, true, store.storage);
  saveChapterProgress(1, true, store.storage);
  expect(readProgress(store.storage).progress).toEqual({ version: 1, checkpointChapter: 3, completedChapters: [1, 2] });
  const data = { version: 1, checkpointChapter: 3, completedChapters: [2, 1] };
  const parsed = parseProgress(data); parsed.completedChapters.push(3);
  expect(data.completedChapters).toEqual([2, 1]);
});
it('unlocks the Listening Room after the first hall and offers only reached halls for replay', async () => {
  const { listeningRoomUnlocked, replayableChapters } = await import('../../src/game/progress');
  expect(listeningRoomUnlocked(undefined)).toBe(false); expect(replayableChapters(undefined)).toEqual([]);
  const fresh = parseProgress({ version: 1, checkpointChapter: 1, completedChapters: [] });
  expect(listeningRoomUnlocked(fresh)).toBe(false); expect(replayableChapters(fresh)).toEqual([1]);
  const second = parseProgress({ version: 1, checkpointChapter: 2, completedChapters: [1] });
  expect(listeningRoomUnlocked(second)).toBe(true); expect(replayableChapters(second)).toEqual([1, 2]);
  // A save from a longer campaign never offers halls this build does not contain.
  const ahead = parseProgress({ version: 1, checkpointChapter: 7, completedChapters: [1, 2, 3, 4, 5, 6] });
  expect(replayableChapters(ahead)).toEqual([1, 2, 3]);
});
