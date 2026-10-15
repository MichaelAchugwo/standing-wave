import chapter7 from '../content/chapters/chapter-7-draft.json';
import chapter4 from '../content/chapters/chapter-4-filter-draft.json';
import chapter5 from '../content/chapters/chapter-5-echo-draft.json';
import { parseChapter } from './campaign';

/** Authored work in progress, isolated from campaign progression and Continue. */
export function loadChapterDraft(number: number) {
  if (number === 4) return parseChapter(chapter4);
  if (number === 5) return parseChapter(chapter5);
  if (number !== 7) throw Error('This chapter draft is not available.');
  return parseChapter(chapter7);
}
