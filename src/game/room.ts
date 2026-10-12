import { ACOUSTICS } from '../acoustics/config';
import { CpuAcoustics } from '../acoustics/cpu/solver';
import { WebGlAcoustics } from '../acoustics/gpu/webgl';
import { WebGpuAcoustics } from '../acoustics/gpu/webgpu';
import { AcousticTicks } from '../acoustics/tick';
import { normalizeMovement } from '../core/commands';
import { PlayerSimulation, PLAYER } from './player';
import type { PlayerCommand } from './player';
import './room.css';

const width = 96, height = 64, halo = 8, cells = width * height;
const materials = new Uint8Array(cells), floors = new Uint8Array(cells), walkable = Array<boolean>(cells).fill(false);
for (let y = halo; y < height - halo; y++) for (let x = halo; x < width - halo; x++) {
  const i = y * width + x, wall = x === halo || x === width - halo - 1 || y === halo || y === height - halo - 1 || (x >= 53 && x <= 55 && (y < 25 || y > 36));
  materials[i] = wall ? 1 : 0; walkable[i] = !wall; floors[i] = x < 35 ? 2 : x > 67 ? 5 : 0;
}
const player = new PlayerSimulation({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array.from(materials), walkable }, { x: 1.5, y: 2.5 }, floors);
const status = document.querySelector<HTMLParagraphElement>('#status')!, start = document.querySelector<HTMLButtonElement>('#start')!, pause = document.querySelector<HTMLButtonElement>('#pause')!;
const selector = document.querySelector<HTMLSelectElement>('#backend')!, pitch = document.querySelector<HTMLInputElement>('#pitch')!;
let field = document.querySelector<HTMLCanvasElement>('#field')!;
const actors = document.querySelector<HTMLCanvasElement>('#actors')!; actors.width = 960; actors.height = 640;
const context = actors.getContext('2d')!;
let solver: WebGlAcoustics | WebGpuAcoustics | undefined, device: GPUDevice | undefined, ticks: AcousticTicks | undefined;
let active = false, inFlight = false, failure: string | undefined, selected = '', frameId = 0;
let commands: PlayerCommand[] = [], measuredPeak = 0;
let buildInfo: unknown;
const inputEvents: { type: string; trusted: boolean; pointerType?: string; action: string }[] = [];
function record(event: Event, action: string) { inputEvents.push({ type: event.type, trusted: event.isTrusted, ...(event instanceof PointerEvent ? { pointerType: event.pointerType } : {}), action }); if (inputEvents.length > 64) inputEvents.shift(); }
const pointers = new Map<number, string>(), keys = new Set<string>();
const keyActions: Record<string, string> = { KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyS: 'down', ArrowDown: 'down', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sneak', ShiftRight: 'sneak', Space: 'run', KeyH: 'hum' };
function controls() {
  const held = new Set([...pointers.values(), ...[...keys].map((code) => keyActions[code])]);
  commands.push(normalizeMovement(Number(held.has('right')) - Number(held.has('left')), Number(held.has('down')) - Number(held.has('up'))),
    { kind: 'run', held: held.has('run') }, { kind: 'sneak', held: held.has('sneak') }, { kind: 'hum', held: held.has('hum'), pitch: Number(pitch.value) });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-held]')) button.setAttribute('aria-pressed', String(held.has(button.dataset.held!)));
}
function release() { pointers.clear(); keys.clear(); commands = []; controls(); }
function draw() {
  context.clearRect(0, 0, 960, 640);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (materials[y * width + x] === 1) { context.fillStyle = '#29414b'; context.fillRect(x * 10, y * 10, 10, 10); }
  const state = player.snapshot(); context.fillStyle = '#f2f0cf'; context.beginPath(); context.arc(state.x / ACOUSTICS.cellSize * 10, state.y / ACOUSTICS.cellSize * 10, PLAYER.radius / ACOUSTICS.cellSize * 10, 0, 2 * Math.PI); context.fill();
  document.querySelector('#diagnostics')!.textContent = `${selected || 'Not started'} · tick ${state.step / 14} · completed sensor peak ${measuredPeak.toExponential(3)}\n96 × 64 authored cells at the common cell size; 840 acoustic updates/second of simulation time. No real-time performance claim.`;
}
function suspend() {
  active = false; release(); ticks?.pause(); cancelAnimationFrame(frameId); pause.textContent = 'Resume'; status.textContent = failure ?? 'Paused. Held controls released.';
}
async function frame() {
  if (!active || inFlight || !ticks) return;
  inFlight = true; const input = commands; commands = [];
  try {
    const samples = await player.advance(ticks, input);
    for (const value of samples.pressure) measuredPeak = Math.max(measuredPeak, Math.abs(value));
    draw();
  } catch (error) { failure = String(error); suspend(); pause.disabled = true; }
  finally { inFlight = false; if (active) frameId = requestAnimationFrame(() => { void frame(); }); }
}
start.addEventListener('click', (event) => { record(event, 'start'); void (async () => {
  start.disabled = true; selector.disabled = true; status.textContent = 'Preparing room…';
  try {
    const manifest = await fetch('./build-info.json'); if (!manifest.ok) throw new Error('Build the prototype before starting.'); buildInfo = await manifest.json();
    // Replacing the canvas allows a failed initialization to retry a different API.
    const fresh = field.cloneNode(false) as HTMLCanvasElement; field.replaceWith(fresh); field = fresh;
    const initial = new CpuAcoustics({ width, height, components: 3, halo }, materials);
    const sensors = [{ x: 20.25, y: 31.5 }, { x: 23.25, y: 31.5 }];
    const adapter = selector.value !== 'webgl2' ? await navigator.gpu?.requestAdapter() : null;
    if (adapter) { device = await adapter.requestDevice(); solver = await WebGpuAcoustics.create(device, initial.snapshot(), sensors); selected = 'WebGPU'; }
    else { if (selector.value === 'webgpu') throw new Error('WebGPU adapter unavailable.'); solver = new WebGlAcoustics(field, initial.snapshot(), sensors); selected = 'WebGL2'; }
    await solver.presentOn(field, 960, 640); ticks = new AcousticTicks(solver, sensors.length);
    release(); active = true; pause.disabled = false; status.textContent = 'Room running. Audio is not implemented yet.';
    frameId = requestAnimationFrame(() => { void frame(); });
  } catch (error) { solver?.destroy(); device?.destroy(); solver = undefined; device = undefined; status.textContent = String(error); start.disabled = false; selector.disabled = false; }
})(); });
pause.addEventListener('click', (event) => { record(event, 'pause');
  if (active) suspend();
  else if (ticks && !failure && !inFlight && document.visibilityState === 'visible') { ticks.resume(); release(); active = true; pause.textContent = 'Pause'; status.textContent = 'Room running. Audio is not implemented yet.'; frameId = requestAnimationFrame(() => { void frame(); }); }
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-held]')) {
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('pointerdown', (event) => { if (!active) return; record(event, button.dataset.held!); event.preventDefault(); button.setPointerCapture(event.pointerId); pointers.set(event.pointerId, button.dataset.held!); controls(); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, (event) => { if (pointers.delete((event as PointerEvent).pointerId)) { record(event, button.dataset.held!); controls(); } });
}
document.querySelector('#clap')!.addEventListener('click', (event) => { record(event, 'clap'); if (active) commands.push({ kind: 'clap' }); });
pitch.addEventListener('input', controls);
const stage = document.querySelector<HTMLDivElement>('#stage')!;
stage.addEventListener('contextmenu', (event) => event.preventDefault());
stage.addEventListener('pointerdown', (event) => {
  if (!active || event.pointerType !== 'mouse') return;
  if (event.button === 0) { record(event, 'clap'); commands.push({ kind: 'clap' }); }
  if (event.button === 2) { event.preventDefault(); stage.setPointerCapture(event.pointerId); pointers.set(event.pointerId, 'hum'); record(event, 'hum'); controls(); }
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(name, (event) => { if (pointers.delete((event as PointerEvent).pointerId)) controls(); });
stage.addEventListener('wheel', (event) => { if (!active) return; event.preventDefault(); pitch.value = String(Math.max(0, Math.min(1, Number(pitch.value) - event.deltaY * 0.001))); controls(); }, { passive: false });
window.addEventListener('keydown', (event) => {
  if (!active || (event.target instanceof HTMLElement && ['INPUT', 'SELECT'].includes(event.target.tagName))) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
  if (keyActions[event.code]) { event.preventDefault(); keys.add(event.code); controls(); }
});
window.addEventListener('keyup', (event) => { if (keys.delete(event.code)) { event.preventDefault(); controls(); } });
window.addEventListener('blur', () => { if (ticks) suspend(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' && ticks) suspend(); });
window.addEventListener('pagehide', () => { suspend(); });
Object.assign(window, { roomPrototype: { snapshot: () => ({ player: player.snapshot(), active, inFlight, failure, selected, measuredPeak, inputEvents: inputEvents.slice() }), buildInfo: () => buildInfo } });
draw();
