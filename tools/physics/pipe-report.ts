import assert from 'node:assert/strict';
import { GATES } from '../gates';
import { PIPE } from './pipe-geometry';

interface PipeSpectrum {
  id: string;
  measured: Record<string, unknown>;
  details: {
    enclosure?: string;
    config: { width: number; height: number; halo: number };
    spacingCells: number; radiusCells: number; rows: number; columns: number; firstCenter: number[];
    curve: { frequency: number; ratio: number }[];
    dip: { frequency: number; ratio: number };
  };
}

/** Historical reports without enclosure describe only the original open map. */
export function measuredPipeDip(p3: PipeSpectrum, enclosure: 'open' | 'corridor'): number {
  assert.equal(p3?.id, 'P3');
  const details = p3.details;
  assert.equal(details.enclosure ?? 'open', enclosure, 'P3 and hearing layouts must match');
  assert.deepEqual(details.curve.map((p) => p.frequency), [9.6, 12, 12.5, 12.75, 13, 13.25, 13.5, 14, 15, 16, 17, 18, 19, 20], 'Complete frozen P3 sweep required');
  assert.ok(details.curve.every((p) => Number.isFinite(p.ratio) && p.ratio > 0));
  assert.deepEqual([details.config.width, details.config.height, details.config.halo, details.spacingCells, details.radiusCells, details.rows, details.columns, ...details.firstCenter],
    [PIPE.width, PIPE.height, PIPE.halo, PIPE.spacing, PIPE.radius, PIPE.rows, PIPE.columns, PIPE.firstX, PIPE.firstY]);
  for (const criterion of GATES.find((g) => g.id === 'P3')!.criteria) {
    const value = p3.measured[criterion.metric];
    let passed = value === criterion.value;
    if (criterion.operator !== 'eq') {
      assert.ok(typeof value === 'number' && Number.isFinite(value), `P3 ${criterion.metric}`);
      const bound = Number(criterion.value);
      passed = criterion.operator === 'gte' ? value >= bound : criterion.operator === 'lte' ? value <= bound
        : criterion.operator === 'gt' ? value > bound : value < bound;
    }
    assert.ok(passed, `P3 ${criterion.metric}`);
  }
  assert.deepEqual(details.curve.slice(1).reduce((a, b) => b.ratio < a.ratio ? b : a), details.dip);
  return details.dip.frequency;
}
