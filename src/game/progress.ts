import { arrayAt, integerAt, literalAt, objectAt } from '../core/validation';
import { campaignChapters, plannedChapterCount } from './campaign-index';

export const PROGRESS_KEY = 'standing-wave.progress';
export interface CampaignProgress { version: 1; checkpointChapter: number; completedChapters: number[] }
type ProgressStorage = Pick<Storage, 'getItem' | 'setItem'>;
type StorageProvider = () => ProgressStorage;
const browserStorage: StorageProvider = () => window.localStorage;

export function parseProgress(value: unknown): CampaignProgress {
  const data = objectAt(value, 'progress', ['version', 'checkpointChapter', 'completedChapters']);
  const version = literalAt(data.version, 'progress.version', 1);
  const checkpointChapter = integerAt(data.checkpointChapter, 'progress.checkpointChapter', 1, plannedChapterCount);
  const completedChapters = arrayAt(data.completedChapters, 'progress.completedChapters').map((chapter) => integerAt(chapter, 'progress.completedChapters[]', 1, plannedChapterCount));
  if (new Set(completedChapters).size !== completedChapters.length || completedChapters.some((chapter) => chapter > checkpointChapter)) throw new Error('Inconsistent campaign progress');
  return { version, checkpointChapter, completedChapters: completedChapters.sort((a, b) => a - b) };
}

export function readProgress(storage: StorageProvider = browserStorage): { status: 'empty' | 'ready' | 'unavailable' | 'invalid' | 'newer'; progress?: CampaignProgress } {
  let text: string | null;
  try { text = storage().getItem(PROGRESS_KEY); } catch { return { status: 'unavailable' }; }
  if (text === null) return { status: 'empty' };
  try {
    const value: unknown = JSON.parse(text);
    if (value !== null && typeof value === 'object' && 'version' in value && typeof value.version === 'number' && value.version > 1) return { status: 'newer' };
    return { status: 'ready', progress: parseProgress(value) };
  } catch { return { status: 'invalid' }; }
}

/** Called only after successful chapter initialization or ordinary completion.
 * Retain the highest entrance reached; replaying earlier halls cannot erase it.
 * Re-read for each write so a sequential update from another tab is retained. */
export function saveChapterProgress(chapter: number, completed: boolean, storage: StorageProvider = browserStorage): boolean {
  integerAt(chapter, 'chapter', 1, campaignChapters.at(-1)!);
  const current = readProgress(storage);
  if (current.status === 'unavailable' || current.status === 'newer') return false;
  const completedChapters = new Set(current.progress?.completedChapters ?? []);
  if (completed) completedChapters.add(chapter);
  const checkpointChapter = Math.max(current.progress?.checkpointChapter ?? 1, Math.min(plannedChapterCount, chapter + Number(completed)));
  const progress = parseProgress({ version: 1, checkpointChapter, completedChapters: [...completedChapters] });
  try { storage().setItem(PROGRESS_KEY, JSON.stringify(progress)); return true; } catch { return false; }
}

/** New content can expose an already saved next entrance; old builds clamp it. */
export function continueChapter(progress: CampaignProgress): number {
  return Math.min(progress.checkpointChapter, campaignChapters.at(-1)!);
}

/** The Listening Room sandbox unlocks through ordinary play: finishing the
 * first hall, where clapping is learned. Derived from the existing save. */
export function listeningRoomUnlocked(progress: CampaignProgress | undefined): boolean {
  return !!progress?.completedChapters.includes(1);
}

/** Halls the title page may offer for replay: every completed hall plus the
 * furthest reached entrance, limited to halls this build actually contains. */
export function replayableChapters(progress: CampaignProgress | undefined): number[] {
  if (!progress) return [];
  const reached = new Set([...progress.completedChapters, continueChapter(progress)]);
  return campaignChapters.filter((chapter) => reached.has(chapter));
}
