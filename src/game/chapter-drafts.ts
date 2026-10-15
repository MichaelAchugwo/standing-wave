import chapter7 from '../content/chapters/chapter-7-draft.json';
import { parseChapter } from './campaign';

/** Authored work in progress, isolated from campaign progression and Continue. */
export function loadChapterDraft(number: number) {
  if (number !== 7) throw Error('This chapter draft is not available.');
  return parseChapter(chapter7);
}
