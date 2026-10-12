import { runFullSolver } from './main';
import './page.css';

const backend = document.querySelector<HTMLSelectElement>('#backend')!;
const kernel = document.querySelector<HTMLSelectElement>('#kernel')!;
const quality = document.querySelector<HTMLSelectElement>('#quality')!;
const quick = document.querySelector<HTMLInputElement>('#quick')!;
const start = document.querySelector<HTMLButtonElement>('#start')!;
const download = document.querySelector<HTMLButtonElement>('#export')!;
const output = document.querySelector<HTMLPreElement>('#results')!;
let report: Awaited<ReturnType<typeof runFullSolver>> | undefined;
function kernels() {
  const options = backend.value === 'webgpu' ? ['fused', 'narrow', 'rows2', 'packed'] : ['fused', 'temporal', 'partitioned', 'regions', 'regions-single', 'scalar', 'scalar-single', 'compact-regions', 'sparse-regions', 'lean', 'lean-sweep', 'vector', 'vector-temporal'];
  kernel.replaceChildren(...options.map((value) => new Option(value === 'fused' ? 'Baseline full solver' : `${value} (experimental)`, value)));
}
kernels(); backend.addEventListener('change', kernels);
quality.value = innerWidth < 900 ? 'phone' : 'desktop';
document.querySelector<HTMLFormElement>('#benchmark-form')!.addEventListener('submit', (event) => {
  event.preventDefault();
  start.disabled = true; download.disabled = true; output.textContent = ''; report = undefined;
  const options = { backends: [backend.value as 'webgpu' | 'webgl2'], components: [3], kernel: kernel.value,
    quality: quality.value as 'desktop' | 'phone', warmupSeconds: quick.checked ? 1 : 10, measuredSeconds: quick.checked ? 2 : 60, runs: quick.checked ? 1 : 3 };
  void runFullSolver(options).then((result) => {
    report = result; download.disabled = false;
    output.textContent = JSON.stringify({ scope: result.workload, cases: result.cases.map((entry) => ({ ...entry, trials: entry.trials.map(({ samples, hostPhases, ...trial }) => ({ ...trial, completedBatches: samples.length, phaseSamples: hostPhases.length })) })) }, null, 2);
    document.querySelector('main')!.textContent = result.cases.every((entry) => entry.status === 'measured' && entry.trials.every((trial) => trial.solverBudgetMet))
      ? 'Recorded trials met the solver budget. Check scope and duration before drawing conclusions.' : 'Finished with failures or an unmet budget. See results.';
  }).catch((error: unknown) => { output.textContent = String(error); }).finally(() => { start.disabled = false; });
});
download.addEventListener('click', () => {
  if (!report) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'standing-wave-full-solver.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
