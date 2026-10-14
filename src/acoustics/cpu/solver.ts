import { ACOUSTICS, COURANT, validateConfig } from '../config';
import type { AcousticConfig } from '../config';
import { coefficients } from '../materials';
import { openedMaterials } from '../geometry';

export interface AcousticState { p: Float32Array; vx: Float32Array; vy: Float32Array; px: Float32Array; py: Float32Array }
export interface SourceIncrement { cell: number; component: number; value: number }
export interface AcousticSnapshot { version: 1; config: AcousticConfig; step: number; materials: Uint8Array; state: AcousticState }
const f = Math.fround;
/** Readable two-pass Float32 oracle. Each component is a full row-major plane. */
export class CpuAcoustics {
  readonly config: AcousticConfig;
  readonly state: AcousticState;
  readonly cellCount: number;
  private ids: Uint8Array;
  private table: ReturnType<typeof coefficients>;
  private completed = 0;
  constructor(config: AcousticConfig, materials: Uint8Array = new Uint8Array(config.width * config.height)) {
    validateConfig(config); this.config = Object.freeze({ ...config });
    this.cellCount = config.width * config.height; this.ids = materials.slice();
    this.table = coefficients(config, this.ids);
    const values = () => new Float32Array(this.cellCount * config.components);
    this.state = { p: values(), vx: values(), vy: values(), px: values(), py: values() };
  }
  get stepIndex() { return this.completed; }
  get materials() { return this.ids.slice(); }
  openCells(cells: readonly number[]) { this.setMaterials(openedMaterials(this.ids, cells)); }
  /** Replacing geometry is an explicit integer-boundary operation shared by every source colour. */
  setMaterials(materials: Uint8Array) {
    const next = coefficients(this.config, materials);
    this.ids = materials.slice(); this.table = next;
    for (let c = 0; c < this.config.components; c++) for (let i = 0; i < this.cellCount; i++) {
      const j = c * this.cellCount + i;
      if (next.solid[i]) { this.state.p[j] = 0; this.state.px[j] = 0; this.state.py[j] = 0; }
      if (next.bx[i] === 0) this.state.vx[j] = 0;
      if (next.by[i] === 0) this.state.vy[j] = 0;
    }
  }
  /** Use this when initializing nonzero halo pressure; otherwise split state is inconsistent. */
  initializePressure(values: Float32Array) {
    if (values.length !== this.state.p.length || values.some((x) => !Number.isFinite(x))) throw new Error('Invalid initial pressure.');
    this.state.p.set(values);
    for (let j = 0; j < values.length; j++) { this.state.px[j] = f(values[j]! / 2); this.state.py[j] = f(values[j]! - this.state.px[j]!); }
    this.setMaterials(this.ids);
  }
  advance(sources: readonly SourceIncrement[] = []): void {
    if (!Number.isSafeInteger(this.completed + 1)) throw new Error('Acoustic step overflow.');
    const n = this.cellCount, t = this.table, s = this.state;
    for (const source of sources) if (!Number.isInteger(source.cell) || source.cell < 0 || source.cell >= n
      || !Number.isInteger(source.component) || source.component < 0 || source.component >= this.config.components
      || !Number.isFinite(f(source.value)) || t.solid[source.cell]) throw new Error('Invalid pressure source.');
    if (this.config.debug !== false) this.assertFinite();
    for (let c = 0; c < this.config.components; c++) {
      const base = c * n;
      for (let i = 0; i < n; i++) {
        const j = base + i, r = t.right[i]!, d = t.down[i]!;
        s.vx[j] = t.bx[i] === 0 ? 0 : f(f(t.ax[i]! * s.vx[j]!) - f(t.bx[i]! * f(s.p[base + r]! - s.p[j]!)));
        s.vy[j] = t.by[i] === 0 ? 0 : f(f(t.ay[i]! * s.vy[j]!) - f(t.by[i]! * f(s.p[base + d]! - s.p[j]!)));
      }
      for (let i = 0; i < n; i++) {
        if (t.solid[i]) continue;
        const j = base + i, l = t.left[i]!, u = t.up[i]!;
        const dx = f(s.vx[j]! - (l < 0 ? 0 : s.vx[base + l]!));
        const dy = f(s.vy[j]! - (u < 0 ? 0 : s.vy[base + u]!));
        if (t.split[i]) {
          s.px[j] = f(f(t.apx[i]! * s.px[j]!) - f(t.bpx[i]! * dx));
          s.py[j] = f(f(t.apy[i]! * s.py[j]!) - f(t.bpy[i]! * dy));
          s.p[j] = f(s.px[j]! + s.py[j]!);
        } else s.p[j] = f(f(t.ap[i]! * s.p[j]!) - f(t.bp[i]! * f(dx + dy)));
      }
    }
    for (const source of sources) {
      const j = source.component * n + source.cell;
      if (t.split[source.cell]) {
        const half = f(f(source.value) * 0.5);
        s.px[j] = f(s.px[j]! + half); s.py[j] = f(s.py[j]! + half); s.p[j] = f(s.px[j]! + s.py[j]!);
      } else s.p[j] = f(s.p[j]! + f(source.value));
    }
    this.completed++;
    if (this.config.debug !== false) this.assertFinite();
  }
  /** Pressure points in cell-centre coordinates, with deterministic bilinear interpolation. */
  sample(x: number, y: number, component?: number): number {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > this.config.width - 1 || y > this.config.height - 1) throw new Error('Sensor outside field.');
    if (component !== undefined && (!Number.isInteger(component) || component < 0 || component >= this.config.components)) throw new Error('Invalid sensor component.');
    const ix = Math.floor(x), iy = Math.floor(y), xx = Math.min(ix + 1, this.config.width - 1), yy = Math.min(iy + 1, this.config.height - 1);
    const total = (cell: number) => { let value = 0; for (let c = component ?? 0; c < (component === undefined ? this.config.components : component + 1); c++) value = f(value + this.state.p[c * this.cellCount + cell]!); return value; };
    const a = total(iy * this.config.width + ix), b = total(iy * this.config.width + xx);
    const d = total(yy * this.config.width + ix), e = total(yy * this.config.width + xx);
    const top = f(a + f(f(x - ix) * f(b - a))), bottom = f(d + f(f(x - ix) * f(e - d)));
    return f(top + f(f(y - iy) * f(bottom - top)));
  }
  snapshot(): AcousticSnapshot {
    const state = Object.fromEntries(Object.entries(this.state).map(([key, value]) => [key, value.slice()])) as unknown as AcousticState;
    return { version: 1, config: { ...this.config }, step: this.completed, materials: this.ids.slice(), state };
  }
  static restore(snapshot: AcousticSnapshot): CpuAcoustics {
    if (snapshot.version !== 1 || !Number.isSafeInteger(snapshot.step) || snapshot.step < 0) throw new Error('Invalid acoustic snapshot.');
    const solver = new CpuAcoustics(snapshot.config, snapshot.materials);
    for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) {
      const values = snapshot.state[key];
      if (!(values instanceof Float32Array) || values.length !== solver.state[key].length || values.some((v) => !Number.isFinite(v))) throw new Error('Invalid acoustic snapshot field.');
      solver.state[key].set(values);
    }
    solver.completed = snapshot.step;
    return solver;
  }
  assertFinite() { for (const [name, values] of Object.entries(this.state)) for (const value of values) if (!Number.isFinite(value)) throw new Error(`Nonfinite acoustic ${name} at step ${this.completed}.`); }
  /** Applies only to a closed, lossless state; throws for lossy materials or PML. */
  energy() {
    const t = this.table, s = this.state; let invariant = 0, synchronized = 0;
    if (t.split.some(Boolean) || t.ap.some((a, i) => !t.solid[i] && a !== 1)) throw new Error('Conserved energy is defined only for lossless closed fixtures.');
    for (let c = 0; c < this.config.components; c++) for (let i = 0; i < this.cellCount; i++) {
      if (t.solid[i]) continue;
      const j = c * this.cellCount + i, p = s.p[j]!;
      invariant += p * p / t.bulk[i]! / 2; synchronized += p * p / t.bulk[i]! / 2;
      for (const [velocity, density, neighbor] of [[s.vx, t.rhoX, t.right], [s.vy, t.rhoY, t.down]] as const) {
        if (density[i]! <= 0) continue;
        const q = velocity[j]!, next = q - COURANT / density[i]! * (s.p[c * this.cellCount + neighbor[i]!]! - p);
        invariant += density[i]! * q * next / 2;
        synchronized += density[i]! * ((q + next) / 2) ** 2 / 2;
      }
    }
    return { invariant: invariant * ACOUSTICS.cellSize ** 2, synchronized: synchronized * ACOUSTICS.cellSize ** 2 };
  }
}
