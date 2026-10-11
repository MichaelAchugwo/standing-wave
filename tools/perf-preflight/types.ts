export type Kernel = 'baseline' | 'fused' | 'temporal' | 'temporal-packed' | 'packed';
export interface FieldConfig { width: number; height: number; components: 1 | 3; lambda: number; kernel?: Kernel }
export interface FieldState { p: Float32Array; vx: Float32Array; vy: Float32Array }
export interface FrameTiming { submitMs: number; completionMs: number; gpuMs: number | null }
export interface SolverBackend {
  name: string;
  metadata: Record<string, unknown>;
  stateBytes: number;
  logicalBytesPerCellStep: number;
  stepFrame(): Promise<FrameTiming>;
  readState(): Promise<FieldState>;
  dispose(): void;
}
export const FULL_CONFIG = { width: 704, height: 576, lambda: Math.fround(30 / 840 / 0.078125) } as const;
export const SUBSTEPS = 14;
