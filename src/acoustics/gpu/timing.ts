/** Host-clock phases, not GPU timer queries. Driver stalls may occur during
 * submission; completion includes GPU work, transfer and browser scheduling. */
export interface AcousticBatchTiming {
  submissionMs: number;
  completionWaitMs: number;
  sensorDecodeMs: number;
}
