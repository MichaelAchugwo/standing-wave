export interface IntensityPoint { degrees: number; power: number }
/** Fixed-window quadratic least squares; returns the measured stationary point, never the expected angle. */
export function fitIntensityPeak(curve: readonly IntensityPoint[], centerDegrees: number, halfWindowDegrees: number) {
  const points = curve.filter((p) => Math.abs(p.degrees - centerDegrees) <= halfWindowDegrees);
  if (points.length < 7 || points.some((p) => !Number.isFinite(p.power) || p.power < 0)) throw new Error('Insufficient finite peak data.');
  const matrix = Array.from({ length: 3 }, () => [0, 0, 0, 0]);
  for (const point of points) {
    const x = point.degrees - centerDegrees, basis = [1, x, x * x];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) matrix[row]![col] = matrix[row]![col]! + basis[row]! * basis[col]!;
      matrix[row]![3] = matrix[row]![3]! + basis[row]! * point.power;
    }
  }
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[pivot]![col]!)) pivot = row;
    [matrix[col], matrix[pivot]] = [matrix[pivot]!, matrix[col]!];
    const divisor = matrix[col]![col]!;
    if (Math.abs(divisor) < 1e-15) throw new Error('Singular peak fit.');
    for (let j = col; j < 4; j++) matrix[col]![j] = matrix[col]![j]! / divisor;
    for (let row = 0; row < 3; row++) if (row !== col) {
      const factor = matrix[row]![col]!;
      for (let j = col; j < 4; j++) matrix[row]![j] = matrix[row]![j]! - factor * matrix[col]![j]!;
    }
  }
  const [a, b, c] = matrix.map((row) => row[3]!) as [number, number, number];
  const offset = -b / (2 * c);
  if (!(c < 0) || !Number.isFinite(offset) || Math.abs(offset) >= halfWindowDegrees) throw new Error('Peak is unresolved or outside fitting window.');
  const rms = Math.sqrt(points.reduce((sum, p) => {
    const x = p.degrees - centerDegrees; return sum + (p.power - (a + b * x + c * x * x)) ** 2;
  }, 0) / points.length);
  return { measuredDegrees: centerDegrees + offset, rms, points: points.length, curvature: c, halfWindowDegrees };
}
