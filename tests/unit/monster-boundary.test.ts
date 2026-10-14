import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auditMonsterBoundary } from '../../tools/perception/boundary-audit';

const sources = () => {
  const paths = [...readdirSync('src/monster').filter((file) => file.endsWith('.ts')).map((file) => `src/monster/${file}`), 'src/core/validation.ts', 'src/core/rng.ts', 'src/acoustics/config.ts'];
  return new Map(paths.map((file) => [file, readFileSync(file, 'utf8')]));
};

describe('monster dependency regression boundary', () => {
  it('traverses every brain module and only its allowed pure dependencies', () => {
    const result = auditMonsterBoundary(sources());
    expect(result.failures).toEqual([]);
    expect(result.visited).toContain('src/core/validation.ts');
    expect(result.visited).toContain('src/monster/behavior.ts');
  });
  it('rejects hidden imports, ambient clocks/worlds and reflective loading in any dependency', () => {
    for (const extra of ["import '../world/capture';", "export * from '../world/capture';", "void import('../world/capture');", "const hidden = globalThis['player'];", 'const time = Date.now();', 'const random = Math.random;', "const random = Math['random'];", "const f = (() => 0).constructor('return this');", "void fetch('/player');", "import fs from 'node:fs';", "type Player = import('../world/player').Player;"]) {
      const modified = sources(); modified.set('src/core/rng.ts', `${modified.get('src/core/rng.ts')}\n${extra}`);
      expect(auditMonsterBoundary(modified).failures, extra).not.toEqual([]);
    }
  });
});
