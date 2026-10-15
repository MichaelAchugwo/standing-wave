import { readFile, writeFile } from 'node:fs/promises';
import { formatChapterJson, openingChapter } from './opening-layout';
import { parseChapter } from '../../src/game/campaign';
import { hashJson } from '../../src/core/hash';

// Usage: opening-layout-cli.ts --chapter=N            compare with the committed map
//        opening-layout-cli.ts --chapter=N --out=path write a new file (never overwrites)
const args = process.argv.slice(2), option = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const chapter = Number(option('chapter')), out = option('out');
if (![1, 2, 3].includes(chapter) || args.length !== (out === undefined ? 1 : 2)) throw Error('Usage: opening-layout-cli.ts --chapter=1|2|3 [--out=unused-path.json]');
const content = openingChapter(chapter as 1 | 2 | 3), text = formatChapterJson(content);
parseChapter(content);
if (out !== undefined) await writeFile(out, text, { flag: 'wx' });
const committed = await readFile(`src/content/chapters/chapter-${chapter}.json`, 'utf8');
const matches = committed === text;
console.log(JSON.stringify({ chapter, levelHash: await hashJson(content), committedHash: await hashJson(JSON.parse(committed)), matchesCommittedText: matches, ...(out ? { out } : {}) }));
if (out === undefined && !matches) process.exitCode = 1;
