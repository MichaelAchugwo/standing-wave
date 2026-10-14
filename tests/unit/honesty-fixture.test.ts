import { expect, it } from 'vitest';
import { honestyBoundaryCases, honestyCounterfactual } from '../../tools/perception/honesty-fixture';

it('rejects privileged payload channels before access and owns accepted ear/pose data', () => {
  const result = honestyBoundaryCases();
  expect(result.rejected).toHaveLength(15); expect(result.accessorReads).toBe(0); expect(result.copiedSamplesAndPose).toBe(true);
});
it('keeps the production adapter brain invariant under changed ownership and other sensors, with a reacting-ear control', () => {
  const result = honestyCounterfactual(7);
  expect(result.ticks).toBe(650); expect(result.positiveDifferences).toBeGreaterThan(0);
  expect(result.receiptDifferences).toBeGreaterThan(0); expect(result.attacks).toBeGreaterThan(0);
  const own = honestyCounterfactual(7, 'own-second-burst');
  expect(own.attacks).toBe(0); expect(own.ownSoundTicks).toBe(8);
});
