import { arrayAt, booleanAt, CONTENT_ID, integerAt, literalAt, numberAt, objectAt, SchemaError, stringAt } from '../core/validation';

/** Stable on-disk material IDs. Physical coefficients belong to the solver, not authored JSON. */
export const MATERIAL_KINDS = ['air', 'stone', 'metal', 'moss', 'curtain', 'water', 'glass'] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

export interface MaterialMap {
  readonly width: number;
  readonly height: number;
  readonly cellSizeMeters: number;
  /** Row-major IDs indexing MATERIAL_KINDS. */
  readonly materials: readonly number[];
  /** Movement geometry is explicit; acoustic material alone does not define a floor or wall. */
  readonly walkable: readonly boolean[];
}

export interface LevelDefinition {
  readonly version: 1;
  readonly id: string;
  /** Key in the audited player string catalog, not unreviewed text in level data. */
  readonly titleKey: string;
  readonly chapter: number | 'listening-room';
  readonly map: MaterialMap;
  readonly spawn: GridPoint;
  readonly exit: GridPoint;
  readonly checkpoints: readonly { readonly id: string; readonly position: GridPoint }[];
}

export function parseMaterialMap(value: unknown, path = 'map'): MaterialMap {
  const record = objectAt(value, path, ['width', 'height', 'cellSizeMeters', 'materials', 'walkable']);
  const width = integerAt(record.width, `${path}.width`, 1);
  const height = integerAt(record.height, `${path}.height`, 1);
  const cellCount = width * height;
  if (!Number.isSafeInteger(cellCount)) throw new SchemaError(path, 'grid cell count exceeds safe integer range');
  const cellSizeMeters = numberAt(record.cellSizeMeters, `${path}.cellSizeMeters`, Number.MIN_VALUE);
  if (!Number.isFinite(width * cellSizeMeters) || !Number.isFinite(height * cellSizeMeters)) {
    throw new SchemaError(path, 'world dimensions must be finite');
  }
  const materials = arrayAt(record.materials, `${path}.materials`);
  const walkable = arrayAt(record.walkable, `${path}.walkable`);
  if (materials.length !== cellCount || walkable.length !== cellCount) {
    throw new SchemaError(path, `both cell maps must contain exactly ${cellCount} entries`);
  }
  return {
    width,
    height,
    cellSizeMeters,
    materials: materials.map((material, index) => integerAt(material, `${path}.materials[${index}]`, 0, MATERIAL_KINDS.length - 1)),
    walkable: walkable.map((cell, index) => booleanAt(cell, `${path}.walkable[${index}]`)),
  };
}

function parseWalkablePoint(value: unknown, path: string, map: MaterialMap): GridPoint {
  const record = objectAt(value, path, ['x', 'y']);
  const x = integerAt(record.x, `${path}.x`, 0, map.width - 1);
  const y = integerAt(record.y, `${path}.y`, 0, map.height - 1);
  if (!map.walkable[y * map.width + x]) throw new SchemaError(path, 'position must be walkable');
  return { x, y };
}

export function parseLevel(value: unknown): LevelDefinition {
  const record = objectAt(value, 'level', ['version', 'id', 'titleKey', 'chapter', 'map', 'spawn', 'exit', 'checkpoints']);
  const map = parseMaterialMap(record.map, 'level.map');
  const ids = new Set<string>();
  const checkpoints = arrayAt(record.checkpoints, 'level.checkpoints').map((value, index) => {
    const path = `level.checkpoints[${index}]`;
    const checkpoint = objectAt(value, path, ['id', 'position']);
    const id = stringAt(checkpoint.id, `${path}.id`, CONTENT_ID);
    if (ids.has(id)) throw new SchemaError(`${path}.id`, 'duplicate checkpoint ID');
    ids.add(id);
    return { id, position: parseWalkablePoint(checkpoint.position, `${path}.position`, map) };
  });
  return {
    version: literalAt(record.version, 'level.version', 1),
    id: stringAt(record.id, 'level.id', CONTENT_ID),
    titleKey: stringAt(record.titleKey, 'level.titleKey', /^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)*$/),
    chapter: record.chapter === 'listening-room' ? 'listening-room' : integerAt(record.chapter, 'level.chapter', 1, 9),
    map,
    spawn: parseWalkablePoint(record.spawn, 'level.spawn', map),
    exit: parseWalkablePoint(record.exit, 'level.exit', map),
    checkpoints,
  };
}
