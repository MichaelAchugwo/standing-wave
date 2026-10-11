import { expect, test } from 'vitest';
import { manifestsMatch } from '../../tools/sauce/manifest-equality';

test('WebDriver key reordering preserves manifest identity, but changed hashes or array order do not', () => {
  const expected = { source: { commit: 'abc', dirty: false }, assets: [{ path: 'a', sha256: '123' }, { path: 'b', sha256: '456' }] };
  const reordered = { assets: [{ sha256: '123', path: 'a' }, { sha256: '456', path: 'b' }], source: { dirty: false, commit: 'abc' } };
  expect(manifestsMatch(reordered, expected)).toBe(true);
  expect(manifestsMatch({ ...reordered, assets: [...reordered.assets].reverse() }, expected)).toBe(false);
  expect(manifestsMatch({ ...reordered, source: { ...reordered.source, commit: 'different' } }, expected)).toBe(false);
  expect(manifestsMatch({ ...reordered, assets: [{ path: 'a', sha256: 'bad' }, reordered.assets[1]] }, expected)).toBe(false);
});
