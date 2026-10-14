import { ACOUSTICS } from './config';
import { CpuAcoustics, type AcousticSnapshot } from './cpu/solver';
import { coefficients } from './materials';

/** Insert stationary material into air at a completed gameplay boundary.
 * Pressure is continuous in new metal; face momentum rho*v is retained as mass
 * increases. Rigid cells/faces absorb their former field. This is a dissipative
 * instantaneous insertion model, not a simulation of the object's motion.
 * No removal, halo edit, material replacement or source injection is implied. */
export function insertAcousticMaterials(snapshot: AcousticSnapshot, materials: Uint8Array): AcousticSnapshot {
  const cpu = CpuAcoustics.restore(snapshot), { width, height, halo = 0 } = cpu.config;
  if (snapshot.step % ACOUSTICS.substeps) throw Error('Material insertion requires a completed tick.');
  const before = coefficients(cpu.config, snapshot.materials), after = coefficients(cpu.config, materials);
  for (let cell = 0; cell < materials.length; cell++) {
    if (materials[cell] === snapshot.materials[cell]) continue;
    const x = cell % width, y = Math.floor(cell / width);
    if (x < halo || y < halo || x >= width - halo || y >= height - halo
      || snapshot.materials[cell] !== 0 || (materials[cell] !== 1 && materials[cell] !== 2)) throw Error('Insertion only permits air to rigid or metal outside the halo.');
  }
  for (let c = 0; c < cpu.config.components; c++) for (let cell = 0; cell < cpu.cellCount; cell++) {
    const j = c * cpu.cellCount + cell;
    // Only affected faces change; preserve unrelated data bit for bit.
    if (before.rhoX[cell] !== after.rhoX[cell]) cpu.state.vx[j] = after.rhoX[cell]! > 0 ? Math.fround(cpu.state.vx[j]! * before.rhoX[cell]! / after.rhoX[cell]!) : 0;
    if (before.rhoY[cell] !== after.rhoY[cell]) cpu.state.vy[j] = after.rhoY[cell]! > 0 ? Math.fround(cpu.state.vy[j]! * before.rhoY[cell]! / after.rhoY[cell]!) : 0;
  }
  cpu.setMaterials(materials); cpu.assertFinite();
  return cpu.snapshot();
}
