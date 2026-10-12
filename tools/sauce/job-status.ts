/** RDC may populate end_time while status is still "in progress". Both fields
 * must establish termination; a timestamp alone is not cleanup evidence. */
export function endedRdcJob(job: { status?: unknown; end_time?: unknown }): boolean {
  return ['complete', 'passed', 'failed', 'error', 'stopped', 'finished'].includes(String(job.status))
    && typeof job.end_time === 'number' && Number.isFinite(job.end_time) && job.end_time > 0;
}
