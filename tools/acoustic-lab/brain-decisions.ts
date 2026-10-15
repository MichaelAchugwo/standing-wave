import type { MonsterBodySnapshot } from '../../src/world/encounter';

/** Discrete creature state compared between independent CPU and GPU worlds.
 * Floating beliefs derived from each world's own ears (memory, episode
 * distance/bearing, search probe coordinates) may differ in the last bits;
 * they are covered by body-position agreement, while every clock, mode,
 * counter, phase and route decision must match exactly. */
export function brainDecisions(m: MonsterBodySnapshot) {
  const b = m.listener.brain;
  return { mode: b.mode, modeStep: b.modeStep, lastHeard: b.lastHeard, lastOnset: b.lastOnset, alert: b.alert, alertStep: b.alertStep,
    requestId: b.requestId, routeAt: b.routeAt, waypoint: b.waypoint, arrived: b.arrived, legStep: b.legStep, pauseUntil: b.pauseUntil,
    arrivedAt: b.arrivedAt, arrivedEpisode: b.arrivedEpisode, scanSign: b.scanSign, listenHeading: b.listenHeading, rng: b.rng,
    episode: b.episode ? { start: b.episode.start, last: b.episode.last, ambiguous: b.episode.ambiguous, bearing: b.episode.bearing !== null } : null,
    memory: b.memory !== null, mirror: b.mirror !== null,
    search: b.search ? { index: b.search.index, phase: b.search.phase, phaseStep: b.search.phaseStep, probes: b.search.probes.length } : null,
    heard: b.hearing.wasHeard, hearingStep: b.hearing.expected, capture: m.listener.capture, step: m.state.step,
    ownSoundUntil: m.state.ownSoundUntil, pulses: m.state.pulses, reply: m.state.reply };
}
