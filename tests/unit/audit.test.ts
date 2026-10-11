import { expect, it } from 'vitest';
import { auditPlayerText } from '../../tools/audit';
import { strings } from '../../src/ui/strings';

it('exempts only the exact title field and catches whole banned words and inflections', () => {
  expect(auditPlayerText(strings).bannedMatches).toBe(0);
  expect(auditPlayerText({ title: strings.title, tip: 'Try a wave at 20 Hz.' }).bannedMatches).toBe(2);
  expect(auditPlayerText({ title: 'Wave simulator', note: strings.title }).bannedMatches).toBe(2);
  expect(auditPlayerText({ note: 'Frequencies, waves, band-gaps and decibels.' }).bannedMatches).toBe(4);
  expect(auditPlayerText({ note: 'Keep quiet in the hallway.' }).stringFieldsAudited).toBe(1);
});
