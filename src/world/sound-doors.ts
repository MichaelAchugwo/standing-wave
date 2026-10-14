import { arrayAt, CONTENT_ID, integerAt, literalAt, numberAt, objectAt, stringAt } from '../core/validation';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import type { SensorBlock } from '../acoustics/sensors';
import { openedMaterials } from '../acoustics/geometry';

export interface SoundDoorDefinition { id: string; cells: number[]; sensorCell: number; thresholdRms: number; averagingSteps: number; requiredSteps: number }
interface DoorState { energy: number; aboveSteps: number; openedAt: number | null }
export interface SoundDoorSnapshot { version: 1; definitions: SoundDoorDefinition[]; expected: number; doors: DoorState[] }
export interface DoorOpening { id: string; cells: number[]; triggerStep: number; commitStep: number }
interface BarrierBackend { readonly stepIndex: number; openCells(cells: readonly number[]): Promise<void> }

/** A local total-pressure sensor releases each latched door. Only pressure
 * drives release: no input verb, source pitch, attribution or actor identity. */
export class SoundDoors {
  private readonly definitions: SoundDoorDefinition[];
  private readonly base: MaterialMap;
  private expected = 1;
  private doors: DoorState[];
  private pending = false;
  private failed = false;
  constructor(value: unknown, map: MaterialMap, halo: number) {
    this.base = parseMaterialMap(map);
    map = this.base;
    integerAt(halo, 'door.halo', 0, Math.floor((Math.min(map.width, map.height) - 1) / 2));
    const entries = arrayAt(value, 'door'), ids = new Set<string>(), occupied = new Set<number>();
    if (entries.length > 8) throw new Error('Too many door doors.');
    this.definitions = entries.map((value, index) => {
      const path = `door[${index}]`, data = objectAt(value, path, ['id', 'cells', 'sensorCell', 'thresholdRms', 'averagingSteps', 'requiredSteps']);
      const id = stringAt(data.id, `${path}.id`, CONTENT_ID);
      if (ids.has(id)) throw new Error('Duplicate door id.'); ids.add(id);
      const cells = arrayAt(data.cells, `${path}.cells`).map((v) => integerAt(v, `${path}.cell`, 0, map.width * map.height - 1));
      if (!cells.length || cells.length > 64) throw new Error('Invalid door door size.');
      for (const cell of cells) {
        const x = cell % map.width, y = Math.floor(cell / map.width);
        if (occupied.has(cell) || x < halo || x >= map.width - halo || y < halo || y >= map.height - halo
          || map.materials[cell] !== 1 || map.walkable[cell]) throw new Error('Doors must occupy distinct blocked stone outside the halo.');
        occupied.add(cell);
      }
      // A door is one connected piece, not a remote group of unrelated cells.
      const connected = new Set([cells[0]!]);
      for (let changed = true; changed;) {
        changed = false;
        for (const cell of cells) if (!connected.has(cell) && cells.some((other) => connected.has(other) && (Math.abs(other - cell) === map.width || (Math.abs(other - cell) === 1 && Math.floor(other / map.width) === Math.floor(cell / map.width))))) { connected.add(cell); changed = true; }
      }
      if (connected.size !== cells.length) throw new Error('Door cells must be connected.');
      const sensorCell = integerAt(data.sensorCell, `${path}.sensorCell`, 0, map.width * map.height - 1);
      const sx = sensorCell % map.width, sy = Math.floor(sensorCell / map.width);
      if (sx < halo || sx >= map.width - halo || sy < halo || sy >= map.height - halo || map.materials[sensorCell] === 1) throw new Error('Door sensor must sample a nonrigid cell outside the halo.');
      return { id, cells, sensorCell, thresholdRms: numberAt(data.thresholdRms, `${path}.thresholdRms`, 1e-9, 1),
        averagingSteps: integerAt(data.averagingSteps, `${path}.averagingSteps`, 1, 8400), requiredSteps: integerAt(data.requiredSteps, `${path}.requiredSteps`, 1, 8400) };
    });
    this.doors = this.definitions.map(() => ({ energy: 0, aboveSteps: 0, openedAt: null }));
  }
  get openedCells() { const state = this.snapshot(); return this.definitions.flatMap((d, i) => state.doors[i]!.openedAt === null ? [] : [...d.cells]); }
  get sensors() { return this.definitions.map((door) => ({ x: door.sensorCell % this.base.width, y: Math.floor(door.sensorCell / this.base.width) })); }
  snapshot(): SoundDoorSnapshot {
    if (this.pending || this.failed) throw new Error('Sound door transition is incomplete or failed.');
    return { version: 1, definitions: this.definitions.map((d) => ({ ...d, cells: [...d.cells] })), expected: this.expected, doors: this.doors.map((p) => ({ ...p })) };
  }
  collisionMap(): MaterialMap {
    const snapshot = this.snapshot(), cells = this.definitions.flatMap((d, i) => snapshot.doors[i]!.openedAt === null ? [] : d.cells);
    const materials = openedMaterials(Uint8Array.from(this.base.materials), cells), walkable = [...this.base.walkable];
    for (const cell of cells) walkable[cell] = true;
    return parseMaterialMap({ ...this.base, materials: [...materials], walkable });
  }
  async advance(block: SensorBlock, firstSensor: number, backend: BarrierBackend): Promise<DoorOpening[]> {
    if (this.pending || this.failed) throw new Error('Sound door transition is incomplete or failed.');
    integerAt(block.sensorCount, 'door.sensorCount', 1, 16);
    if (!(block.pressure instanceof Float32Array) || !Number.isSafeInteger(this.expected + 14)) throw new Error('Invalid door sample interval.');
    if (block.firstStep !== this.expected || block.count !== 14 || block.pressure.length !== 14 * block.sensorCount || backend.stepIndex !== block.firstStep + 13) throw new Error('Sound door and field clocks disagree.');
    integerAt(firstSensor, 'door.firstSensor', 0, block.sensorCount - this.doors.length);
    for (let k = 0; k < 14; k++) for (let i = 0; i < this.doors.length; i++) if (!Number.isFinite(block.pressure[k * block.sensorCount + firstSensor + i])) throw new Error('Nonfinite door pressure.');
    const next = this.doors.map((p) => ({ ...p })), openings: DoorOpening[] = [];
    for (let i = 0; i < next.length; i++) {
      const state = next[i]!, definition = this.definitions[i]!, decay = Math.exp(-1 / definition.averagingSteps);
      for (let k = 0; k < 14; k++) {
        const pressure = block.pressure[k * block.sensorCount + firstSensor + i]!;
        state.energy = decay * state.energy + (1 - decay) * pressure * pressure;
        if (state.openedAt !== null) continue;
        state.aboveSteps = state.energy >= definition.thresholdRms ** 2 ? state.aboveSteps + 1 : 0;
        if (state.aboveSteps === definition.requiredSteps) {
          state.openedAt = block.firstStep + k;
          openings.push({ id: definition.id, cells: [...definition.cells], triggerStep: state.openedAt, commitStep: block.firstStep + 13 });
        }
      }
    }
    this.pending = true;
    try {
      if (openings.length) await backend.openCells(openings.flatMap((opening) => opening.cells));
      this.doors = next; this.expected += 14; return openings;
    } catch (error) { this.failed = true; throw error; }
    finally { this.pending = false; }
  }
  static restore(value: unknown, definitions: unknown, map: MaterialMap, halo: number, step: number) {
    integerAt(step, 'door.restoreStep', 0, Number.MAX_SAFE_INTEGER - 14);
    if (step % 14) throw new Error('Sound door restore must be at a tick boundary.');
    const result = new SoundDoors(definitions, map, halo), data = objectAt(value, 'door checkpoint', ['version', 'definitions', 'expected', 'doors']);
    literalAt(data.version, 'door.version', 1);
    // Reparse supplied definitions instead of trusting object key order.
    const stored = new SoundDoors(data.definitions, map, halo);
    if (JSON.stringify(stored.definitions) !== JSON.stringify(result.definitions)) throw new Error('Sound door definitions differ from checkpoint.');
    result.expected = integerAt(data.expected, 'door.expected', 1, Number.MAX_SAFE_INTEGER - 13);
    if (result.expected !== step + 1) throw new Error('Sound door checkpoint clock disagrees.');
    const doors = arrayAt(data.doors, 'door.doors');
    if (doors.length !== result.definitions.length) throw new Error('Sound door checkpoint door count differs.');
    result.doors = doors.map((value, i) => {
      const data = objectAt(value, 'door state', ['energy', 'aboveSteps', 'openedAt']), definition = result.definitions[i]!;
      const energy = numberAt(data.energy, 'door.energy', 0), aboveSteps = integerAt(data.aboveSteps, 'door.aboveSteps', 0, definition.requiredSteps);
      const openedAt = data.openedAt === null ? null : integerAt(data.openedAt, 'door.openedAt', definition.requiredSteps, step);
      if ((openedAt !== null) !== (aboveSteps === definition.requiredSteps) || aboveSteps > step || (openedAt === null && (aboveSteps > 0) !== (energy >= definition.thresholdRms ** 2))
        || (step === 0 && energy !== 0)) throw new Error('Inconsistent door checkpoint state.');
      return { energy, aboveSteps, openedAt };
    });
    return result;
  }
}
