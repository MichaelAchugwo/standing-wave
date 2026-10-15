import type { MonsterBodySnapshot } from '../world/encounter';

export type CreaturePosture = 'curled' | 'listening' | 'stalking' | 'searching' | 'returning' | 'hunting';

/** Readable posture for each behaviour, from world-side state the renderer
 * already holds. It is drawn only through the creature's sound-driven
 * visibility, so it never shows a creature that no sound has lit. */
export function creaturePosture(monster: MonsterBodySnapshot): { posture: CreaturePosture; attackTell: boolean } {
  const brain = monster.listener.brain, step = monster.state.step, mode = monster.state.mode;
  const still = brain.pauseUntil > step || brain.arrivedAt >= 0 || (mode === 'search' && brain.search?.phase === 'hold');
  const posture: CreaturePosture = mode === 'sleep' ? 'curled' : mode === 'hunt' ? 'hunting' : mode === 'return' ? 'returning'
    : mode === 'listen' || still ? (mode === 'search' ? 'searching' : 'listening') : mode === 'search' ? 'searching' : 'stalking';
  return { posture, attackTell: mode === 'hunt' && step - brain.modeStep < 294 };
}

const PALETTE = { body: '#b6774c', hunt: '#f0603b', horn: '#e8ad7c', tell: '#ffc5a0', listen: '#e9d8b4' };

/** Draw the creature at canvas scale `scale` (pixels per metre), centred and
 * rotated by its head heading. `alpha` is the existing visibility. */
export function drawCreature(context: CanvasRenderingContext2D, monster: MonsterBodySnapshot, scale: number, radius: number) {
  const { pose, visibility } = monster.state, { posture, attackTell } = creaturePosture(monster);
  if (visibility <= 0) return;
  const r = radius * scale, hunting = posture === 'hunting';
  // Length and width of the body ellipse, horn reach and spread per posture.
  const shape = { curled: [0.85, 0.85, 0.35, 0.5], listening: [1, 1.1, 0.75, 1.1], stalking: [1.25, 0.85, 0.55, 0.55], searching: [1, 1, 0.65, 0.9], returning: [1.05, 0.8, 0.4, 0.4], hunting: [1.3, 0.95, 0.7, 0.75] }[posture];
  context.save(); context.translate(pose.x * scale, pose.y * scale); context.rotate(pose.heading); context.globalAlpha = visibility;
  context.fillStyle = hunting ? PALETTE.hunt : PALETTE.body; context.beginPath(); context.ellipse(0, 0, r * shape[0]!, r * 0.67 * shape[1]!, 0, 0, Math.PI * 2); context.fill();
  context.strokeStyle = PALETTE.horn; context.lineWidth = Math.max(2, r * 0.09); context.beginPath();
  const base = r * 0.15, reach = r * shape[2]!, spread = r * 0.67 * shape[3]!;
  context.moveTo(base, -r * 0.6); context.lineTo(base + reach, -r * 0.6 - spread); context.moveTo(base, r * 0.6); context.lineTo(base + reach, r * 0.6 + spread); context.stroke();
  if (posture === 'listening' || posture === 'searching') {
    // A still, listening head: a short arc ahead, wider while searching.
    const arc = posture === 'searching' ? 1.1 : 0.6;
    context.strokeStyle = PALETTE.listen; context.lineWidth = Math.max(1.5, r * 0.05); context.setLineDash([r * 0.12, r * 0.12]);
    context.beginPath(); context.arc(0, 0, r * 1.7, -arc, arc); context.stroke(); context.setLineDash([]);
  }
  if (attackTell) { context.strokeStyle = PALETTE.tell; context.lineWidth = Math.max(2, r * 0.08); context.beginPath(); context.arc(0, 0, r * 1.9, 0, Math.PI * 2); context.stroke(); }
  context.restore();
}
