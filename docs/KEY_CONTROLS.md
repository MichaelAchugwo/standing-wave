# Keyboard controls and remapping

The room and campaign now offer a **Keyboard controls** panel before entry and during play. Each action has a main key and an optional second key. The native selectors work with keyboard navigation and touch; **Restore default keys** restores the complete default map. A conflicting selection displays the existing action and leaves the current map intact. At least one key remains assigned to every action.

| Action | Default keys |
| --- | --- |
| Move | W/A/S/D and arrow keys |
| Sneak | Left or right Shift |
| Run | Space |
| Hold hum | H |
| Clap | C |
| Hold/release throw | Q |
| Pick up, hide or use | E |
| Deeper / sharper | [ / ] |
| Pause / resume | P |

Mouse and touch controls retain their existing behavior. Binding choices use physical key positions, labeled by QWERTY positions for letters. Available keys include letters, numbers, arrows, Shift, Space and punctuation. Tab, Enter, Escape, browser/function/modifier shortcuts and the existing backtick Tools shortcut are not assignable. Ctrl/Alt/Meta combinations are left to the browser. Space on a focused button, disclosure or link retains its native browser behavior. Form controls, editable text and the remapping panel do not emit gameplay shortcuts.

Pitch shortcuts change the ordinary pitch control by 0.02 per key event, clamped to its existing range. Held-key repeats do not retrigger clap, interact or throw. If both keys for a held action are down, releasing one leaves the action held. A keyboard throw launches only when its last held alias is released. It aims at the mouse pointer when the pointer moved over the room since the last throw; otherwise 2.5 m along the last movement direction in the current run (a diagonal survives letting go of its two keys one after the other), or the old default before any movement in the run ([details](CHECKPOINTS.md#directional-default-aim)).

## World and lifecycle boundary

Bindings are an input-adapter preference. They generate the same normalized movement, hum, run, sneak, clap, throw and interact commands as the existing controls. Physics, source waveforms, strength, timing, hearing, collision and replay schemas are unchanged. The input log records semantic commands, so playback does not depend on the user's binding map.

Opening the panel or changing/resetting bindings pauses an active room and clears adapter holds. Throw cancellation is queued through the ordinary command path; the paused physical snapshot is not advanced just to clear it. On explicit resume, that cancel is consumed before any new throw. Key release after editing cannot launch the previously held stone. Existing blur, orientation, visibility and restart cancellation remains in place. Closing the panel does not automatically resume.

## Persistence

The option controls are constructed when the panel opens and removed when it closes. Preferences remain in memory between openings. Closed rooms therefore do not carry the roughly 1,400 unused native option nodes, and normal gameplay traces avoid repeatedly serializing them.

`src/game/keybindings.ts` owns a strict version-1 record at `standing-wave.keys`, independent of comfort preferences, campaign progress and complete world checkpoints. It requires all thirteen actions, one or two allowed keys per action, and globally unique bindings. Default and parsed values own their arrays. Loading never writes storage.

Storage getter/read/write failures leave defaults or explicit changes usable in memory. Invalid records remain untouched until an explicit change/reset. Newer versions remain intact, with current-page edits allowed but not persisted. Every save rechecks the stored version. Cross-tab synchronization and atomic multi-tab transactions are not implemented; within this version the last explicit saved edit wins.

## Verification and limitations

Four new unit tests cover default aliases, ownership, persistence, duplicate/unbound/reserved/malformed input, corrupt/future records and storage failures. The full unit run passes **196 tests**. Strict typecheck/lint and the production build pass.

Seven browser cases cover actual remapped play and normalized replay output, saved choices after reload, two simultaneous hum/throw aliases, old-key removal, pause/resume, throw cancellation during editing, conflict recovery, defaults, storage denial/future/corrupt data, focused-disclosure Space behavior and phone-sized layouts. Touch tests exercise trusted taps/reset and sustained hum; native selector values are selected through Playwright's select control API. This is not proof of native Android/iOS picker behavior or a real-phone playthrough.

The first focused run passed the ordinary remapped gameplay, conflict and touch cases, but failed all three storage cases: the harness pressed the new hum key before asynchronous initialization reached the running state. The game correctly ignored early input. The tests now wait for active play before pressing the key. No initialization behavior was relaxed. The failed report and all three traces/screenshots are retained at `artifacts/keybindings-browser-first-20261014.json` and `artifacts/keybindings-first-failures-20261014/`.

Full-page captures at 390×844 and 844×390 were inspected. The settings rows fit without horizontal overflow, with selectors, disclosure and reset targets at least 44 pixels in each dimension. The long portrait panel uses normal vertical scrolling. The existing game presentation remains a development prototype. Browser rendering is SwiftShader and audio output is explicitly fake; real phone, physical audio, individual accessibility and release acceptance remain pending.

Reproduce with `npm test -- tests/unit/keybindings.test.ts`, then `npm run build` and `npx playwright test tests/browser/keybindings.spec.ts`. Use the repository's documented browser port/profile and explicit fake-output configuration on this VPS. Include `tests/browser/campaign.spec.ts` and `tests/browser/room-glass.spec.ts` to reproduce the final eleven-case follow-up below.

## Retained full-regression failures and follow-up

The first full 47-case run completes with 42 passed, four failures and the known software WebGPU display skip. All six then-existing remapping cases pass after the startup wait correction. Desktop/touch campaign routes time out moving upward in chapter 2; desktop/touch glass routes time out approaching the pane. The ordinary movement inputs remain active. In the desktop campaign trace, 24.817896 wall seconds advance 5.583333 simulation seconds at the configured sneak speed, from y=5.06322916666644 to y=1.434062500000099. It has not yet reached the unchanged y<1.3 assertion. This is neither a successful playthrough nor a performance pass.

Review found that constructing every native option eagerly adds roughly 1,400 option nodes even while the panel is closed. They also appear repeatedly in Playwright trace snapshots. The follow-up creates controls only while editing and removes them on close, then reruns the affected playthroughs with their original time limits and all physical assertions intact. No game speed, waveform, threshold or performance gate is changed. This overhead hypothesis is separate from proving a hardware-performance cause.

A separate browser reproduction also shows Space failing to open the focused Comfort and sound disclosure during active play. The input adapter now preserves native Space behavior on disclosures and links as well as buttons. A new regression requires disclosure toggling without setting Run, then requires the same Space binding to run when gameplay owns focus.

The failed full report is `artifacts/keybindings-browser-final-20261014.json` (its filename does not mean it passed); all original failures are preserved under `artifacts/keybindings-full-first-failures-20261014/`. The focused Space failure is `artifacts/keybindings-summary-space-first-20261014.json`, and the decoded campaign timing evidence is `artifacts/keybindings-campaign-timeout-analysis-20261014.json`. Follow-up results are recorded separately.

## Final measured results

After building the option controls only while editing and correcting focused Space behavior, all **11 targeted browser cases pass**, with no failures, skips or retries, in 150.587 seconds. Both complete three-chapter routes pass their original assertions and time limits: desktop 44.1 seconds and emulated phone 47.1 seconds. Both glass playthroughs pass, as do all seven remapping/focus cases, with zero page/console errors in those seven cases. The closed-panel test requires zero selector nodes before first opening and after closing; reopening still restores saved choices. No test timeout was increased.

The preceding full run remains **42 passed / four failed / one known software-display skip** in 702.388 seconds. The complete suite was not repeated after the final UI changes; the eleven-case run covers all four failed scenarios and the changed remapping/focus behavior. This is scoped development validation, not a full-green release or clean cumulative milestone. The unchanged 196-test unit result remains separate from the browser evidence.

The first/full build uses source fingerprint `6d73bbc5d142bd1d29c24fd2ef377c2ee84b8ca2b811845d54fe02305fc902aa`, assets `d87590838c3adc11a5c7f66378cde19ae78fb6f8d6530c71e99852ab088e4b36`, and 545,312 total bytes. Final source/assets verify after testing: source `5163db22bd5d3f5722a4c5cfc3124cb5fe162fcfa7781672cc41c6217f41dc9d`, assets `0f9b99e78bef9ba028154ad82d8ec7a75d138b6ffa3cc3711dfc3fd12f28e2b3`, 545,424 bytes including provenance, and zero banned matches in 60 non-title catalog fields. Both are development builds based on `41f4046` with changes present. SPEC, the physical solvers, source strengths and hearing rules remain unchanged.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/keybindings-unit-20261014.json | `4286014cc3026885c618c663f5c7ada4daa6cf3c5c8f3c5ff86af0b08537fd81` |
| artifacts/keybindings-browser-first-20261014.json | `ab1326eaecc726351fce15c7924361af9a3983dfa3673efaf5b58401eb97ddd7` |
| artifacts/keybindings-browser-final-20261014.json | `ca30453de53d6504efe86f0cd7760a5f008934d24c2fd7a519131a2a344cbe4f` |
| artifacts/keybindings-final-build-info-20261014.json | `26d5e2ee882476ff4d8bf698568c274765d28dc2f9991f5e8705f120e79bf4b6` |
| artifacts/keybindings-lazy-browser-20261014.json | `5794c19f6aca35cc30fe8c27996ce4058b8e7be1b649efa4b5a2a6213f19c0ed` |
| artifacts/keybindings-lazy-build-info-20261014.json | `5eb82f75469c05c14216e52a1e8742274ee819f9cb9c95156f41367ef99aa477` |
| artifacts/keybindings-summary-space-first-20261014.json | `0f428b92cd55d39b52800175c7cb26a938e065ffa3537b3f38d8739b68bc34fc` |
| artifacts/keybindings-campaign-timeout-analysis-20261014.json | `e45bf8c0a0971d917b30430ca75246249eab151f6b08c279b5a0c149d66b9f1a` |
