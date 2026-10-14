import { arrayAt, CONTENT_ID, integerAt, literalAt, numberAt, objectAt, stringAt } from '../core/validation';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import type { SensorBlock } from '../acoustics/sensors';
import { openedMaterials } from '../acoustics/geometry';

export interface GlassDefinition { id: string; cells: number[]; sensorCell: number; thresholdRms: number; averagingSteps: number; requiredSteps: number }
interface PaneState { energy: number; aboveSteps: number; brokenAt: number | null }
export interface GlassSnapshot { version: 1; definitions: GlassDefinition[]; expected: number; panes: PaneState[] }
export interface GlassOpening { id: string; cells: number[]; triggerStep: number; commitStep: number }
interface BarrierBackend { readonly stepIndex: number; openCells(cells: readonly number[]): Promise<void> }

/** One representative pressure sensor per authored pane. Only total pressure
 * drives failure: no input verb, source pitch, attribution or actor identity. */
export class GlassMechanisms {
  private readonly definitions: GlassDefinition[];
  private readonly base: MaterialMap;
  private expected = 1;
  private panes: PaneState[];
  private pending = false;
  private failed = false;
  constructor(value: unknown, map: MaterialMap, halo: number) {
    this.base = parseMaterialMap(map);
    map = this.base;
    integerAt(halo, 'glass.halo', 0, Math.floor((Math.min(map.width, map.height) - 1) / 2));
    const entries = arrayAt(value, 'glass'), ids = new Set<string>(), occupied = new Set<number>();
    if (entries.length > 8) throw new Error('Too many glass panes.');
    this.definitions = entries.map((value, index) => {
      const path = `glass[${index}]`, data = objectAt(value, path, ['id', 'cells', 'sensorCell', 'thresholdRms', 'averagingSteps', 'requiredSteps']);
      const id = stringAt(data.id, `${path}.id`, CONTENT_ID);
      if (ids.has(id)) throw new Error('Duplicate glass id.'); ids.add(id);
      const cells = arrayAt(data.cells, `${path}.cells`).map((v) => integerAt(v, `${path}.cell`, 0, map.width * map.height - 1));
      if (!cells.length || cells.length > 64) throw new Error('Invalid glass pane size.');
      for (const cell of cells) {
        const x = cell % map.width, y = Math.floor(cell / map.width);
        if (occupied.has(cell) || x < halo || x >= map.width - halo || y < halo || y >= map.height - halo
          || map.materials[cell] !== 6 || map.walkable[cell]) throw new Error('Glass panes must occupy distinct blocked glass outside the halo.');
        occupied.add(cell);
      }
      // A pane is one connected piece, not a remote group of unrelated cells.
      const connected = new Set([cells[0]!]);
      for (let changed = true; changed;) {
        changed = false;
        for (const cell of cells) if (!connected.has(cell) && cells.some((other) => connected.has(other) && (Math.abs(other - cell) === map.width || (Math.abs(other - cell) === 1 && Math.floor(other / map.width) === Math.floor(cell / map.width))))) { connected.add(cell); changed = true; }
      }
      if (connected.size !== cells.length) throw new Error('Glass pane cells must be connected.');
      const sensorCell = integerAt(data.sensorCell, `${path}.sensorCell`, 0, map.width * map.height - 1);
      if (!cells.includes(sensorCell)) throw new Error('Glass sensor must be on its pane.');
      return { id, cells, sensorCell, thresholdRms: numberAt(data.thresholdRms, `${path}.thresholdRms`, 1e-9, 1),
        averagingSteps: integerAt(data.averagingSteps, `${path}.averagingSteps`, 1, 8400), requiredSteps: integerAt(data.requiredSteps, `${path}.requiredSteps`, 1, 8400) };
    });
    this.panes = this.definitions.map(() => ({ energy: 0, aboveSteps: 0, brokenAt: null }));
  }
  get sensors() { return this.definitions.map((pane) => ({ x: pane.sensorCell % this.base.width, y: Math.floor(pane.sensorCell / this.base.width) })); }
  snapshot(): GlassSnapshot {
    if (this.pending || this.failed) throw new Error('Glass transition is incomplete or failed.');
    return { version: 1, definitions: this.definitions.map((d) => ({ ...d, cells: [...d.cells] })), expected: this.expected, panes: this.panes.map((p) => ({ ...p })) };
  }
  collisionMap(): MaterialMap {
    const snapshot = this.snapshot(), cells = this.definitions.flatMap((d, i) => snapshot.panes[i]!.brokenAt === null ? [] : d.cells);
    const materials = openedMaterials(Uint8Array.from(this.base.materials), cells), walkable = [...this.base.walkable];
    for (const cell of cells) walkable[cell] = true;
    return parseMaterialMap({ ...this.base, materials: [...materials], walkable });
  }
  async advance(block: SensorBlock, firstSensor: number, backend: BarrierBackend): Promise<GlassOpening[]> {
    if (this.pending || this.failed) throw new Error('Glass transition is incomplete or failed.');
    integerAt(block.sensorCount, 'glass.sensorCount', 1, 16);
    if (!(block.pressure instanceof Float32Array) || !Number.isSafeInteger(this.expected + 14)) throw new Error('Invalid glass sample interval.');
    if (block.firstStep !== this.expected || block.count !== 14 || block.pressure.length !== 14 * block.sensorCount || backend.stepIndex !== block.firstStep + 13) throw new Error('Glass and field clocks disagree.');
    integerAt(firstSensor, 'glass.firstSensor', 0, block.sensorCount - this.panes.length);
    for (let k = 0; k < 14; k++) for (let i = 0; i < this.panes.length; i++) if (!Number.isFinite(block.pressure[k * block.sensorCount + firstSensor + i])) throw new Error('Nonfinite glass pressure.');
    const next = this.panes.map((p) => ({ ...p })), openings: GlassOpening[] = [];
    for (let i = 0; i < next.length; i++) {
      const state = next[i]!, definition = this.definitions[i]!, decay = Math.exp(-1 / definition.averagingSteps);
      for (let k = 0; k < 14 && state.brokenAt === null; k++) {
        const pressure = block.pressure[k * block.sensorCount + firstSensor + i]!;
        state.energy = decay * state.energy + (1 - decay) * pressure * pressure;
        state.aboveSteps = state.energy >= definition.thresholdRms ** 2 ? state.aboveSteps + 1 : 0;
        if (state.aboveSteps === definition.requiredSteps) {
          state.brokenAt = block.firstStep + k;
          openings.push({ id: definition.id, cells: [...definition.cells], triggerStep: state.brokenAt, commitStep: block.firstStep + 13 });
        }
      }
    }
    this.pending = true;
    try {
      if (openings.length) await backend.openCells(openings.flatMap((opening) => opening.cells));
      this.panes = next; this.expected += 14; return openings;
    } catch (error) { this.failed = true; throw error; }
    finally { this.pending = false; }
  }
  static restore(value: unknown, definitions: unknown, map: MaterialMap, halo: number, step: number) {
    integerAt(step, 'glass.restoreStep', 0, Number.MAX_SAFE_INTEGER - 14);
    if (step % 14) throw new Error('Glass restore must be at a tick boundary.');
    const result = new GlassMechanisms(definitions, map, halo), data = objectAt(value, 'glass checkpoint', ['version', 'definitions', 'expected', 'panes']);
    literalAt(data.version, 'glass.version', 1);
    // Reparse supplied definitions instead of trusting object key order.
    const stored = new GlassMechanisms(data.definitions, map, halo);
    if (JSON.stringify(stored.definitions) !== JSON.stringify(result.definitions)) throw new Error('Glass definitions differ from checkpoint.');
    result.expected = integerAt(data.expected, 'glass.expected', 1, Number.MAX_SAFE_INTEGER - 13);
    if (result.expected !== step + 1) throw new Error('Glass checkpoint clock disagrees.');
    const panes = arrayAt(data.panes, 'glass.panes');
    if (panes.length !== result.definitions.length) throw new Error('Glass checkpoint pane count differs.');
    result.panes = panes.map((value, i) => {
      const data = objectAt(value, 'glass pane', ['energy', 'aboveSteps', 'brokenAt']), definition = result.definitions[i]!;
      const energy = numberAt(data.energy, 'glass.energy', 0), aboveSteps = integerAt(data.aboveSteps, 'glass.aboveSteps', 0, definition.requiredSteps);
      const brokenAt = data.brokenAt === null ? null : integerAt(data.brokenAt, 'glass.brokenAt', definition.requiredSteps, step);
      if ((brokenAt !== null) !== (aboveSteps === definition.requiredSteps) || aboveSteps > step || ((aboveSteps > 0) !== (energy >= definition.thresholdRms ** 2))
        || (step === 0 && energy !== 0)) throw new Error('Inconsistent glass checkpoint state.');
      return { energy, aboveSteps, brokenAt };
    });
    return result;
  }
}
