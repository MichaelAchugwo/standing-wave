import process from 'node:process';
import console from 'node:console';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { arch, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';

const args = process.argv.slice(2);
if (args.length > 1 || args.some((arg) => !arg.startsWith('--out='))) throw new Error('Usage: npm run test:gpu -- [--out=path]');
const output = args[0]?.slice(6) ?? 'artifacts/acoustic-lab/verification.json';
await mkdir(dirname(output), { recursive: true });
const results = [];
for (const [index, backend] of ['webgpu', 'webgl2'].entries()) {
  const path = `${dirname(output)}/${backend}-parity.json`;
  const parameters = ['tools/acoustic-lab/run.mjs', path, backend, 'single', 'parity', ...(backend === 'webgpu' ? ['offscreen'] : [])];
  const started = performance.now();
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, parameters, { windowsHide: true, stdio: 'inherit' });
    child.on('error', () => resolve(1)); child.on('close', (value) => resolve(value ?? 1));
  });
  try {
    const report = JSON.parse(await readFile(path, 'utf8'));
    const expectedScenes = ['rigid', 'materials-halo', 'periodic'];
    const valid = code === 0 && report.passed === true && report.backend === backend && report.scenes?.length === 3
      && expectedScenes.every((name) => report.scenes.some((scene) => scene.variant === name && scene.steps === 1000 && scene.samples === 3000
        && scene.cpuReferencePeak === 1 && scene.passed && Number.isFinite(scene.maxRelativeError) && Number.isFinite(scene.sensorMaxRelativeError) && Number.isFinite(scene.attributionMaxRelativeError) && scene.attributionMaxRelativeError <= 0.001))
      && report.player?.passed === true && report.player.ticks === 56 && report.player.steps === 784 && report.player.samples === 2352
      && report.monster?.passed === true && report.monster.ticks === 96 && report.monster.steps === 1344 && report.monster.samples === 2688 && report.monster.attributionSamples === 8064
      && report.monster.decisionsAgree === true && report.monster.restoredAgree === true && report.monster.heardTicks > 0 && report.monster.captureTicks > 0
      && Number.isFinite(report.monster.sensorMaxError) && Number.isFinite(report.monster.attributionMaxError)
      && report.browserErrors?.length === 0 && report.errors?.length === 0 && report.gpuProcesses?.after === report.gpuProcesses?.before;
    if (!valid) throw new Error(`Numerical corpus or browser execution failed (exit ${code}).`);
    const adapter = JSON.stringify(report.adapter);
    const software = /swiftshader|software|basic render|llvmpipe/i.test(adapter);
    results.push({ id: `R${index + 1}`, status: 'passed', evidence: {
      fixtureHash: report.buildInfo.source.fingerprint, seedCorpusHash: 'not-applicable', machine: `${platform()} ${release()} ${arch()}`,
      browser: report.browser, backend, adapter, rendererKind: software ? 'software' : 'unknown', hardwareAccelerated: false,
      durationMs: performance.now() - started, measured: { steps: 1000, cpuReferencePeak: 1,
        maxRelativeError: Math.max(...report.scenes.flatMap((scene) => [scene.maxRelativeError, scene.sensorMaxRelativeError, scene.attributionMaxRelativeError])), backend },
      artifacts: [path],
    } });
  } catch (error) { results.push({ id: `R${index + 1}`, status: 'failed', reason: String(error) }); }
}
await writeFile(output, JSON.stringify({ results, limitation: 'Local numerical parity. WebGPU uses explicit offscreen drawing due to the retained Windows software canvas failure. Does not qualify hardware, phone presentation, gameplay or performance.' }, null, 2));
console.log(`GPU parity ledger: ${output}`);
if (results.some((result) => result.status !== 'passed')) process.exitCode = 1;
