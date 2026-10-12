import { expect, it } from 'vitest';
import { endedRdcJob } from '../../tools/sauce/job-status';

it('requires terminal RDC status as well as an end timestamp', () => {
  expect(endedRdcJob({ status: 'in progress', end_time: 1791796853801 })).toBe(false);
  expect(endedRdcJob({ status: 'queued', end_time: 1791796853801 })).toBe(false);
  expect(endedRdcJob({ status: 'complete', end_time: null })).toBe(false);
  expect(endedRdcJob({ status: 'complete', end_time: 1791796853801 })).toBe(true);
  expect(endedRdcJob({ status: 'error', end_time: 1791796853801 })).toBe(true);
});
