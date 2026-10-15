/** Presentation-only camera for small touch screens. A whole level squeezed
 * into a phone-width stage leaves the player a few pixels wide, so on coarse
 * pointers the stage's canvases are scaled to show about `visible` metres
 * around the player, follow smoothly and stay inside the level. Simulation,
 * sensors and input commands are unaffected; desktop keeps the whole level. */
export const CAMERA = Object.freeze({ visible: 9, maxZoom: 2.6, minZoom: 1.15, follow: 0.18, maxStageWidth: 760 });

export interface CameraView { zoom: number; left: number; top: number }

export interface CameraBounds { left: number; top: number; right: number; bottom: number }

/** Pure framing: zoom and the top-left of the visible field rectangle (metres).
 * The view stays inside `bounds` (the playable area, defaulting to the whole
 * field) where it fits, so the silent outer margin is not shown. */
export function frameCamera(world: { width: number; height: number }, target: { x: number; y: number }, previous?: { x: number; y: number }, bounds?: CameraBounds): CameraView & { centre: { x: number; y: number } } {
  const b = bounds ?? { left: 0, top: 0, right: world.width, bottom: world.height };
  const longest = Math.max(b.right - b.left, b.bottom - b.top), wanted = longest / CAMERA.visible;
  const zoom = wanted < CAMERA.minZoom ? 1 : Math.min(CAMERA.maxZoom, wanted);
  const viewW = world.width / zoom, viewH = world.height / zoom;
  const follow = previous ? { x: previous.x + (target.x - previous.x) * CAMERA.follow, y: previous.y + (target.y - previous.y) * CAMERA.follow } : target;
  const clamp = (value: number, low: number, high: number, view: number) => view >= high - low ? (low + high) / 2 : Math.min(high - view / 2, Math.max(low + view / 2, value));
  const centre = zoom === 1 ? { x: world.width / 2, y: world.height / 2 } : { x: clamp(follow.x, b.left, b.right, viewW), y: clamp(follow.y, b.top, b.bottom, viewH) };
  return { zoom, left: centre.x - viewW / 2, top: centre.y - viewH / 2, centre };
}

export class StageCamera {
  private centre: { x: number; y: number } | undefined;
  private applied = '';
  constructor(private readonly stage: HTMLElement, private readonly world: { width: number; height: number }, private readonly bounds?: CameraBounds) {}

  get active() {
    return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && this.stage.getBoundingClientRect().width <= CAMERA.maxStageWidth;
  }

  /** Call once per drawn frame with the player's position in metres. */
  update(player: { x: number; y: number }, snap = false) {
    const layers = [...this.stage.querySelectorAll<HTMLElement>('#field, #surfaces, #actors')];
    const view = this.active ? frameCamera(this.world, player, snap ? undefined : this.centre, this.bounds) : undefined;
    this.centre = view?.centre;
    const transform = view && view.zoom > 1 ? `scale(${view.zoom.toFixed(4)}) translate(${(-view.left / this.world.width * 100).toFixed(4)}%, ${(-view.top / this.world.height * 100).toFixed(4)}%)` : '';
    if (transform === this.applied && layers.every((layer) => layer.style.transform === transform)) return;
    for (const layer of layers) { layer.style.transformOrigin = '0 0'; layer.style.transform = transform; }
    this.applied = transform;
    this.stage.toggleAttribute('data-camera', transform !== '');
  }

  /** Current transform for diagnostics and tests. */
  snapshot() { return { active: this.applied !== '', transform: this.applied, centre: this.centre ? { ...this.centre } : null }; }
}
