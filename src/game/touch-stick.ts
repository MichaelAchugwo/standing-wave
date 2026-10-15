import { strings } from '../ui/strings';
import './touch-stick.css';

export type StickGait = 'still' | 'sneak' | 'walk' | 'run';
export interface StickReading { active: boolean; x: number; y: number; gait: StickGait }

/** Deflection is measured in stick radii. Footstep loudness depends on gait,
 * not speed, so the stick chooses a gait rather than a slower walk: a light
 * push sneaks (quiet), a fuller push walks, and dragging past the rim runs.
 * Hysteresis keeps a resting thumb from flickering between gaits. */
export const STICK = Object.freeze({ radius: 56, deadZone: 0.18, walkEnter: 0.62, walkLeave: 0.52, runEnter: 1.35, runLeave: 1.18, directions: 72 });
export const STILL: StickReading = Object.freeze({ active: false, x: 0, y: 0, gait: 'still' });

/** Pure mapping from a thumb offset (CSS pixels, y down) to a quantized unit
 * direction and gait. The previous gait supplies hysteresis. */
export function readStick(dx: number, dy: number, radius: number, previous: StickGait): StickReading {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !(radius > 0)) return STILL;
  const deflection = Math.hypot(dx, dy) / radius;
  if (deflection < STICK.deadZone) return { active: true, x: 0, y: 0, gait: 'still' };
  const fast = previous === 'run' ? deflection >= STICK.runLeave : deflection >= STICK.runEnter;
  const walking = previous === 'walk' || previous === 'run' ? deflection >= STICK.walkLeave : deflection >= STICK.walkEnter;
  const step = 2 * Math.PI / STICK.directions, angle = Math.round(Math.atan2(dy, dx) / step) * step;
  // Rounded components are renormalized if rounding pushed the length past one.
  // Adding zero also turns a rounded -0 into 0, so axis jitter is one reading.
  const x = Math.round(Math.cos(angle) * 1e6) / 1e6 + 0, y = Math.round(Math.sin(angle) * 1e6) / 1e6 + 0, length = Math.hypot(x, y);
  return { active: true, x: length > 1 ? x / length : x, y: length > 1 ? y / length : y, gait: fast ? 'run' : walking ? 'walk' : 'sneak' };
}

const sameReading = (a: StickReading, b: StickReading) => a.active === b.active && a.x === b.x && a.y === b.y && a.gait === b.gait;

/** Touch adapter for movement. A finger that lands on the play area (floating
 * stick under the thumb) or on the movement pad owns the stick until it lifts,
 * is cancelled or loses capture; other fingers stay free for clap, hum, throw
 * and interact. Mouse input is ignored here. The adapter only reports
 * readings; the room turns them into ordinary normalized commands. */
export class TouchStick {
  private pointer: number | undefined;
  private origin = { x: 0, y: 0 };
  private radius: number = STICK.radius;
  private current: StickReading = STILL;
  private readonly overlay: HTMLDivElement;
  private readonly cleanup: (() => void)[] = [];
  readonly pad: HTMLElement | undefined;

  constructor(private readonly stage: HTMLElement, private readonly onChange: (reading: StickReading, event: PointerEvent | undefined) => void, padHost?: HTMLElement | null, private readonly enabled: () => boolean = () => true) {
    this.overlay = document.createElement('div'); this.overlay.className = 'move-stick'; this.overlay.hidden = true; this.overlay.setAttribute('aria-hidden', 'true');
    this.overlay.innerHTML = '<div class="move-stick-quiet"></div><div class="move-stick-knob"></div>';
    stage.append(this.overlay); this.listen(stage, 'stage');
    if (padHost) {
      const pad = document.createElement('div'); pad.className = 'move-pad'; pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', strings.moveStickLabel);
      pad.innerHTML = '<div class="move-stick-quiet"></div><div class="move-stick-knob"></div>';
      padHost.append(pad); this.pad = pad; this.listen(pad, 'pad');
    }
  }

  reading(): StickReading { return this.current; }
  get engaged() { return this.pointer !== undefined; }

  /** Drop the stick without reporting, e.g. when the room suspends or restarts. */
  reset() {
    this.pointer = undefined; this.current = STILL; this.overlay.hidden = true;
    for (const element of [this.overlay, this.pad]) { element?.removeAttribute('data-gait'); element?.querySelector<HTMLElement>('.move-stick-knob')?.style.removeProperty('transform'); }
  }

  destroy() { this.reset(); for (const undo of this.cleanup) undo(); this.overlay.remove(); this.pad?.remove(); }

  private listen(host: HTMLElement, kind: 'stage' | 'pad') {
    const down = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || this.pointer !== undefined || !this.enabled()) return;
      event.preventDefault();
      try { host.setPointerCapture(event.pointerId); } catch { /* An already ended pointer cannot be captured. */ }
      this.pointer = event.pointerId;
      if (kind === 'pad') {
        const box = host.getBoundingClientRect();
        this.origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 }; this.radius = Math.max(28, Math.min(box.width, box.height) * 0.36);
      } else {
        const box = this.stage.getBoundingClientRect();
        this.origin = { x: event.clientX, y: event.clientY }; this.radius = STICK.radius;
        this.overlay.style.setProperty('--stick-radius', `${this.radius}px`);
        this.overlay.style.left = `${event.clientX - box.left}px`; this.overlay.style.top = `${event.clientY - box.top}px`; this.overlay.hidden = false;
      }
      this.update(event, kind === 'pad' ? this.pad! : this.overlay);
    };
    const move = (event: PointerEvent) => { if (event.pointerId === this.pointer) { event.preventDefault(); this.update(event, kind === 'pad' ? this.pad! : this.overlay); } };
    const up = (event: PointerEvent) => { if (event.pointerId === this.pointer) { this.reset(); this.onChange(this.current, event); } };
    host.addEventListener('pointerdown', down);
    host.addEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) host.addEventListener(name, up);
    this.cleanup.push(() => { host.removeEventListener('pointerdown', down); host.removeEventListener('pointermove', move); for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) host.removeEventListener(name, up); });
  }

  private update(event: PointerEvent, view: HTMLElement) {
    const dx = event.clientX - this.origin.x, dy = event.clientY - this.origin.y;
    const next = readStick(dx, dy, this.radius, this.current.gait);
    const shown = Math.min(1, Math.hypot(dx, dy) / this.radius), angle = Math.atan2(dy, dx);
    view.querySelector<HTMLElement>('.move-stick-knob')!.style.transform = `translate(-50%, -50%) translate(${Math.cos(angle) * shown * this.radius}px, ${Math.sin(angle) * shown * this.radius}px)`;
    view.setAttribute('data-gait', next.gait);
    if (sameReading(next, this.current)) return;
    if (next.gait !== this.current.gait && next.gait !== 'still' && this.current.gait !== 'still') { try { navigator.vibrate?.(8); } catch { /* Haptics are optional. */ } }
    this.current = next; this.onChange(next, event);
  }
}
