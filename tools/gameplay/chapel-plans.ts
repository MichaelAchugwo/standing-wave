import type { ChapelPlan } from './chapel-fixture';

/** Waypoints are cell centres; an optional third value holds there until that tick. */
export interface ChapelRoute {
  readonly claps: readonly number[];
  readonly start: number;
  readonly gait: 'walk' | 'sneak';
  /** Optional landing cell for the carried-stone alternative to the claps. */
  readonly throw?: readonly [number, number];
  /** Optional held hum (start/end ticks, pitch 0-1) for the hum arm. */
  readonly hum?: { readonly start: number; readonly end: number; readonly pitch: number };
  readonly waypoints: readonly (readonly [number, number] | readonly [number, number, number])[];
}

export const CHAPEL_PLANS: Record<string, ChapelPlan> = {
  // The measured empty hall, for probe calibration only.
  box: { name: 'box', stone: [], spawn: [58, 166], exit: [88, 40] },
  // A rood screen divides the nave; the only crossing is the creature's bay.
  screen: { name: 'screen', stone: [[34, 94, 115, 99], [142, 94, 221, 99]], spawn: [58, 166], exit: [88, 40] },
  // Narthex behind a stone screen with two player-only gaps (0.70 m), a choir
  // screen whose gate the creature guards, and moss banks so the hall decays.
  c1: { name: 'c1', spawn: [108, 166], exit: [128, 46], home: [128.5, 84.5, Math.PI / 2],
    stone: [[34, 150, 41, 155], [51, 150, 103, 155], [113, 150, 221, 155], [121, 156, 221, 189], [34, 72, 119, 77], [138, 72, 221, 77]],
    moss: [[34, 34, 221, 36], [34, 187, 120, 189]] },
  // c1 with a moss narthex floor: walking there stays quiet, so only a
  // deliberate sound at a gap draws the guard from the choir gate.
  c2: { name: 'c2', spawn: [108, 166], exit: [128, 46], home: [128.5, 84.5, Math.PI / 2],
    stone: [[34, 150, 41, 155], [51, 150, 103, 155], [113, 150, 221, 155], [121, 156, 221, 189], [34, 72, 119, 77], [138, 72, 221, 77]],
    moss: [[34, 34, 221, 36], [34, 187, 120, 189]], mossFloor: [[34, 156, 120, 186]] },
  // c3 with the choir corridor beside a nearer west gap and a moss-floored west
  // aisle, so a player who lures the guard east has time to reach the corridor.
  c4: { name: 'c4', spawn: [108, 166], exit: [70, 44], home: [70.5, 70, Math.PI / 2], carriedStone: true,
    stone: [[34, 150, 57, 155], [67, 150, 103, 155], [113, 150, 221, 155], [121, 156, 221, 189], [34, 34, 63, 85], [78, 34, 221, 85]],
    moss: [[34, 86, 61, 88], [80, 86, 221, 88], [34, 187, 120, 189]], mossFloor: [[34, 156, 120, 186], [34, 89, 66, 149]] },
  // Promoted candidate: the c4 geometry with the chapter-three stone carried.
  chapel: { name: 'chapel', spawn: [108, 166], exit: [70, 44], home: [70.5, 70, Math.PI / 2], carriedStone: true,
    stone: [[34, 150, 57, 155], [67, 150, 103, 155], [113, 150, 221, 155], [121, 156, 221, 189], [34, 34, 63, 85], [78, 34, 221, 85]],
    moss: [[34, 86, 61, 88], [80, 86, 221, 88], [34, 187, 120, 189]], mossFloor: [[34, 156, 120, 186], [34, 89, 66, 149]] },
  // The chapel with its choir corridor lined in moss. In the bare stone corridor a
  // clapping runner pressed against the guard rings it: claps rarely register as
  // new sounds, so reckless seeds 3, 4, 9 and 19 time out unhunted (00df01f corpus).
  chapel2: { name: 'chapel2', spawn: [108, 166], exit: [70, 44], home: [70.5, 70, Math.PI / 2], carriedStone: true,
    stone: [[34, 150, 57, 155], [67, 150, 103, 155], [113, 150, 221, 155], [121, 156, 221, 189], [34, 34, 63, 85], [78, 34, 221, 85]],
    moss: [[34, 86, 61, 88], [80, 86, 221, 88], [34, 187, 120, 189], [62, 34, 63, 85], [78, 34, 79, 85]], mossFloor: [[34, 156, 120, 186], [34, 89, 66, 149]] },
  // The thin gate let a hunting creature step aside in open floor. Here the
  // creature sleeps inside a 1.09 m choir corridor (two bodies need 1.20 m)
  // with the exit at its far end, so it must leave the corridor entirely.
  c3: { name: 'c3', spawn: [108, 166], exit: [128, 44], home: [128, 70, Math.PI / 2], carriedStone: true,
    stone: [[34, 150, 41, 155], [51, 150, 103, 155], [113, 150, 221, 155], [121, 156, 221, 189], [34, 34, 120, 85], [135, 34, 221, 85]],
    moss: [[34, 86, 118, 88], [137, 86, 221, 88], [34, 187, 120, 189]], mossFloor: [[34, 156, 120, 186]] },
};

export const CHAPEL_ROUTES: Record<string, ChapelRoute> = {
  box: { claps: [0, 60], start: 90, gait: 'walk', waypoints: [[88, 120]] },
  screen: { claps: [0, 60], start: 90, gait: 'walk', waypoints: [[100, 150], [118, 110], [118, 84], [92, 48]] },
  c1: { claps: [0, 60], start: 120, gait: 'walk', waypoints: [[46, 166], [46, 140], [46, 92], [112, 92], [128, 70]] },
  c2: { claps: [0, 60], start: 120, gait: 'walk', waypoints: [[46, 166], [46, 140], [46, 92], [112, 92], [128, 70]] },
  c3: { claps: [0, 60], start: 120, gait: 'walk', throw: [108, 124], waypoints: [[46, 166], [46, 140], [46, 94], [128, 94], [128, 60]] },
  c4: { claps: [0, 60], start: 120, gait: 'walk', throw: [108, 124], waypoints: [[62, 166], [62, 100], [70, 92], [70, 60]] },
  chapel: { claps: [0, 60], start: 120, gait: 'walk', throw: [108, 124], waypoints: [[62, 166], [62, 100], [70, 92], [70, 60]] },
  chapel2: { claps: [0, 60], start: 120, gait: 'walk', throw: [108, 124], waypoints: [[62, 166], [62, 100], [70, 92], [70, 60]] },
};
