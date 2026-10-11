export const ACOUSTICS = Object.freeze({ cellSize: 5 / 64, soundSpeed: 30, sampleRate: 840, substeps: 14, halo: 32 });
export interface AcousticConfig {
  width: number;
  height: number;
  components: 1 | 3;
  boundary?: 'rigid' | 'periodic';
  halo?: number;
  /** Maximum directional loss rate in inverse seconds. */
  haloLoss?: number;
  debug?: boolean;
}
export function validateConfig(config: AcousticConfig): void {
  const { width, height, components, halo = 0, haloLoss = 120 } = config;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
    || width * height > 16_777_216 || ![1, 3].includes(components)
    || !Number.isInteger(halo) || halo < 0 || (halo > 0 && 2 * halo >= Math.min(width, height))
    || !Number.isFinite(haloLoss) || haloLoss < 0 || (halo > 0 && config.boundary === 'periodic')
    || (config.boundary !== undefined && !['rigid', 'periodic'].includes(config.boundary))) {
    throw new Error('Invalid acoustic dimensions, components, boundary or halo.');
  }
}
export const COURANT = Math.fround(ACOUSTICS.soundSpeed / ACOUSTICS.sampleRate / ACOUSTICS.cellSize);
export function dispersion(wavelengthCells: number, angle: number) {
  if (!Number.isFinite(wavelengthCells) || wavelengthCells < 2 || !Number.isFinite(angle)) throw new Error('Invalid dispersion query.');
  const k = 2 * Math.PI / wavelengthCells;
  const x = k * Math.cos(angle); const y = k * Math.sin(angle);
  const sum = Math.sin(x / 2) ** 2 + Math.sin(y / 2) ** 2;
  const omega = 2 * Math.asin(COURANT * Math.sqrt(sum));
  const denominator = Math.sqrt(sum) * Math.sqrt(1 - COURANT ** 2 * sum);
  return { phaseRatio: omega / (COURANT * k),
    groupRatio: (Math.cos(angle) * Math.sin(x) + Math.sin(angle) * Math.sin(y)) / (2 * denominator),
    cflFraction: COURANT * Math.SQRT2 };
}
