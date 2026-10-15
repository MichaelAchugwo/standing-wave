# Acoustic monster development

Started 2026-10-14 after `fe4e01b`. This is M4 implementation, not a finished opponent, accepted perception corpus or campaign. M3 review and performance gaps remain visible.

Latest qualification follow-up: the [fresh large-field fixture](DIRECTION.md) resolves all 200 open directions, median 0.628221 degrees, with numerical boundary/silence controls. The subsequent north-reflector fixture also resolves all 200 echo directions with a 2.639523× median-error ratio, passing individual A1/A2 criteria. The historical lined hall's 148 missing estimates remain failed. [Information-boundary testing](HONESTY.md) passes A5's standalone criteria across 5,200 paired adapter ticks, silent positive controls and fifteen rejected payload channels. Direction, independently audited [masking](MASKING.md) and honesty enter the cumulative verifier. Clean cumulative qualification and A4 remain unfinished. The earlier diagnostics below retain their original scope and failures.

Ordinary gameplay now uses a [stable two-angle listening sequence](MONSTER_LISTENING.md). It holds its entry heading before one physical turn, then waits until 1.2 seconds before ordinary investigation. Repeated eligible onsets can still trigger hunt earlier. Brain checkpoints include the owned listening anchor, with explicit legacy migration. Full-world and regression evidence, including retained failures and the chapter-three replay timing correction, are recorded in that document; this does not complete the echo chapel.

## Boundary and fair contact

The subsequent [lattice-hearing investigation](LATTICE_HEARING.md) implements A4 but fails the finite point-source case across five positions. Matched line illumination has a promising calibrated range; it cannot replace the point-source gameplay requirement. The detector is unchanged and A4 remains open; the later individual A2 pass is recorded above.

A later corridor diagnostic passes the finite point-source distinction at its own measured 16 Hz minimum versus 9.6 Hz: all five listeners miss the dip tone, hear the comparison and hear both empty-corridor controls. Four fresh physical worlds validate one common calibrated level, with a 1.283 dB worst margin. Default A4 still uses the failed open layout. Authored geometry, ordinary footsteps and moving-monster behavior remain untested for this candidate; no brain or hearing parameter changed.

Perception accepts exactly fourteen total-field samples per ear, the first physical step and the monster's own pose. Behavior additionally accepts a copied, data-only reply to its own numbered route request and a strictly boolean own-sound action flag. The latter comes from the monster's own emission schedule, never player/world source tags; it suppresses self-escalation while retaining all samples/noise-floor adaptation. Runtime checks reject extra fields, accessors, callbacks, nonfinite values, wrong intervals and mutable shared sample storage. Static geometry routing receives only a requested origin and acoustic-belief destination; it has no player/entity list. Module dependency and counterfactual checks complement the runtime boundary.

The world, which already resolves physical contact, applies a separate fairness veto. A hearing receipt requires a detected total-field signal and a player-attribution contribution above the same absolute/noise-relative threshold **at the actual monster ears**. Receipt age is limited to eight physical seconds. Catching also requires contact and the brain's hunt attack intent after its 0.35-second tell. The receipt is never returned to the brain, navigation or perception. Changing hidden player state while holding ears/own pose/navigation replies fixed must leave every AI output unchanged; damage adjudication may differ because the veto intentionally protects an unheard player.

This resolves D09 without an idle-bot exemption or claiming that a blind listener can identify an emitter from indistinguishable sound. A world-sound hunt may approach a silent player, but cannot catch that player without a qualifying physical receipt. A decoy emitted by a player's item belongs to that player's existing attribution class. No source-event list, distance shortcut, player-input flag or bot identity can create a receipt. Actual GPU ear-attribution delivery feeds the world-owned `ListeningMonster` adapter. Body motion, ordinary contact and complete current-world checkpoint integration now work in the [playable encounter](ENCOUNTER.md); the full G3 corpus and M4 qualification remain incomplete.

## Initial algorithm, frozen before measurement

- Ear spacing: 0.75 m, giving a maximum 21-sample / 25 ms delay at 840 Hz and 30 m/s.
- Direction window: up to 168 samples (0.2 s), minimum 84. Correlation searches every integer lag from −21 to +21, with local parabolic refinement. It uses the same total-pressure stream for all sounds.
- A stable head segment resets after a 0.02 rad heading change or 0.1 m translation. Distinct head axes constrain the mirrored bearings through `sin(bearing − headHeading) = delay / 21`; no true-source direction enters estimation. Head-axis separation must have sine magnitude above 0.25. Observations expire after two seconds or 0.4 m translation.
- Detection compares tick RMS with an absolute 0.00002 floor and ten times background power. Background power follows a 0.75-second exponential estimate. This provisional detector needs measured masking/weak-signal validation; no scenario label changes its threshold.
- Loudness supplies a deliberately rough 0.6–10 m distance estimate. Source strength is unknown. Memories carry directional uncertainty, including explicit front/back ambiguity until a distinct head view exists.
- Modes: sleep, listen, investigate, hunt, search, return. Three separated onset detections raise hunt; a 0.35-second tell precedes attack intent. Search/return use integer acoustic time. Own sounds remain in the field; complete self-noise handling is unfinished.
- Route replies use deterministic four-neighbor static walkability. Body clearance, moving geometry and route cost/cache tuning must be added at playable integration; point paths are not complete collision handling.

Cross-correlation delay estimation and head-motion ambiguity reduction are established techniques; this implementation uses a small direct estimator, not a neural or HRTF model. See [Knapp and Carter's time-delay paper](https://www.ee.iitb.ac.in/course/~sachinnayak/finalpaper2.pdf) and [a binaural head-movement model](https://doi.org/10.1121/1.3384693). These references motivate the method; only this game's actual CPU-field measurements can establish its gates.

## Evidence plan

First run deterministic diagnostic point-source scenes on the actual three-class CPU reference, retaining every angle, source cell, head orientation, sensor trace and estimate. No diagnostic subset can pass A1's 200 trials. Freeze a 200-trial matched open/echo corpus and the scoring time before qualification; prove the open fixture's echo/noise conditions. A2 must use unchanged perception and matched source conditions. A3 requires the same actual footstep with/without physical machine sound. A4 must reuse the measured P3 lattice/dip and common thresholds.

The later [four-control masking experiment](MASKING.md) now measures an actual ordinary footstep alone and with machinery over eight fixed phases. All trials detect it alone and suppress detection with the machine; raw pressure contributions remain identical. An independent replay audits every saved hearing decision. This supplies physical candidate evidence for A3 while A1 remains unqualified. It does not qualify full body/self-noise behavior or a machine chapter.

Architecture, synthetic delay/ambiguity tests and counterfactual behavior tests are useful independent checks; they are not substitutes for A1–A4. Versioned hearing/behavior/RNG/belief/receipt restoration now works in isolation. The enclosing encounter checkpoint still needs body motion, active sound sources and pending navigation, combined transactionally with the field/player checkpoint before the monster enters saved gameplay.

## October 14 measured development results

Run `npm run test:perception -- --trials=200 --out=artifacts/perception/frozen-200-20261014.json` from the repository root. The runner uses the actual three-class CPU solver at the unchanged cell size and 840 Hz. Both scenes use a 96×96 domain, 16-cell absorbing halo, two identical 24 Hz / 0.14 s bursts, the same source cell and the same moving head trajectory. The reflective variant adds rigid interior boundary walls. Head turn, source schedule and final scoring tick were fixed before the first 12-trial diagnostic. The full 200-case seed corpus was also frozen independently of prefix length; its SHA-256 is `b4ffc4a35968bea205940cfe2ed88cf2d4e1f3027bb8b8001fcb56720b0a1e7e`.

| Diagnostic | Open room | Reflective room |
| --- | --- | --- |
| First 12 cases | 12 resolved; median 0.4952° | 0 resolved; 12 missing |
| All 200 matched cases | 200 resolved; median 0.6282°; maximum 5.3540° | 10 resolved; 190 missing |

Missing/ambiguous estimates receive a 180° failure penalty in the raw diagnostic, **not a measured angular error**. The reflective median penalty of 180° and ratio of 286.52 are therefore not A2 evidence. The ten resolved reflective cases have a descriptive median error of 23.7631°; selecting those cases cannot replace the full matched corpus. The detector/window interaction in reverberation needs investigation. No estimator parameters or scoring times were changed between the prefix and full run.

These are dirty-tree development measurements after `fe4e01b`, not clean acceptance evidence. A1 still needs verified open-boundary and source/noise conditions. A2 needs a valid matched error definition for missing estimates and a qualified echo fixture; A3/A4 masking/lattice measurements are absent. No A1–A5 gate is promoted by this diagnostic.

| Ignored local evidence | SHA-256 |
| --- | --- |
| artifacts/perception/first-12-20261014.json | `d557ebdcbdd0e54b49d61e673a67c71111e808f8ffd66390ddf3bc63b02bcc3c` |
| artifacts/perception/frozen-200-20261014.json | `6866e4f35c9f080b4e7b693f836afa04f7117508b762ae95f23e2cfbcae42f7c` |

Both reports retain every ear trace, source position, head trajectory and final observation. The recorded source/fixture fingerprints are respectively `dbbaec8bffed11502ccf58dbdf75d3866cb342465a1e40f609d1309a82ce8994` and `b15cef2d7e6dfb22a3f243c653c6f1df41c41edeaf18299306be6c5d044a3467`. The dependency-audit helper and documentation were added during/after the full measurement; its fingerprint identifies the files at run start, not the eventual commit.

Typecheck, lint, all **127 unit tests** and production build pass. Eight monster/boundary cases cover synthetic head turns, rejected privileged/accessor/shared-buffer inputs, identical decisions under hidden changes, hunt/tell timing, routing, receipt expiry and the complete allowed dependency graph. One case compares two actual CPU waves with identical total pressure but different source attribution: AI outputs remain identical, while only the player-origin wave grants a world-side receipt after physical arrival. This isolated attribution case is not GPU component sampling or playable collision integration.

The dependency guard parses every monster module and its transitive approved pure imports, including re-exports. Mutation checks reject world imports, dynamic/alternate loading, ambient clocks/state, random access and reflective constructors. It is a regression guard for owned code, not a hostile JavaScript sandbox; schema checks likewise do not sandbox proxies. Initial guard failures (a property named `window`, then the root AST node's absent parent) were fixed and the unchanged mutation checks pass. An initial diagnostic typecheck failure from `toSorted` was fixed for the project's ES2022 target.

No browser, phone, Colab or clean cumulative acceptance run was needed or claimed for these unintegrated modules. Sauce reconnection remains deferred at the user's request. Next: diagnose the missing reflective estimates, qualify physical perception fixtures, then integrate body movement/tells/self-noise and complete monster checkpoint state before claiming a playable opponent.

## GPU listener pipeline and restore — 2026-10-14, after `603cfcc`

Replaying all 400 recorded physical ear traces reproduced every final observation. All 190 missing reflective estimates fail the recent-detection condition: the last detected sample is older than the 168-step window. Of those, 189 have no detection during the second burst interval; one detects it briefly, but expires before scoring. The running floor includes the earlier reverberation. This identifies the loss of estimates without retuning the detector to ignore masking or turning missing bearings into an echo-gate pass. The original 200-case corpus and failures remain unchanged; physical fixture qualification and A1–A4 remain pending.

The ordinary CPU backend and both GPU backends now return `SensorBlock.attribution` alongside the unchanged signed total-pressure samples. It contains all three independently interpolated source contributions at each actual substep ear position. Total pressure preserves its original sum-corners-then-interpolate Float32 order; summing separately interpolated contributions need not be bit-identical because of rounding. GPU code decodes the corners it already records/reads: no additional stencil, GPU pass or readback is introduced. `SensorInbox` validates and owns the extra data. The world adapter forwards only copied total ears, own pose and a restricted route reply to the brain; the contact veto alone receives player attribution.

Hearing, behavior and receipts have versioned restore methods. They validate complete windows, cues, detection clocks, mode/tell timers, beliefs, current waypoint/request ID, RNG and receipt age, and reject inconsistent listener clocks. They own restored data. The split-run unit checks resume at six points across 650 ticks and require identical later outputs and snapshots. A real CPU case also resumes after an audible player signal and compares receipts. An initial failure exposed loss of negative zero through general scalar validation; sample-history restoration now preserves it without weakening equality assertions. Pending external route replies and the monster body are still outside this checkpoint scope.

The extended GPU parity command now requires a 96-tick / 1,344-step listener comparison, with 2,688 total-ear values and 8,064 attribution values. Both software backends produced **zero measured sample difference**, matching detection/mode/attack/contact-permission decisions, and identical continuation after listener restoration at tick 17. Ten ticks detected sound; 21 later ticks permitted a synthetic contact request, while every no-contact request was denied. This exercises actual acoustic hunt/tell timing, not locomotion, geometric collision or a completed encounter. Existing 1,000-step state/sensor scenes and moving-player comparisons still pass.

Final GPU fixture fingerprint: `903fe68ad149b266166571b3fb7a121ecf71764d4a2c36da856f32ed1b6697b2`. Chrome 155.0.8059.40 used WebGPU SwiftShader with offscreen drawing and WebGL2 Microsoft Basic Render Driver. An earlier explicit ANGLE SwiftShader override prevented WebGPU adapter creation; its failed ledger is retained at `artifacts/perception/attribution-gpu-20261014.json`. The established default launch profile passed without that override. Both are software tests, not hardware/phone performance evidence.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/perception/listener-pipeline-final-20261014/ledger.json | `7bc6b8d775f5afaaea8091ef92defc0837ba411b4568bd3baf9d239d443aac95` |
| artifacts/perception/listener-pipeline-final-20261014/webgpu-parity.json | `ec0300b74da6a5acbd6786d2192c962b9a051ce9b430b61ec0875330043dd1d5` |
| artifacts/perception/listener-pipeline-final-20261014/webgl2-parity.json | `642caf819b4a83b9370e4d0842dad3ff0d753e8413d1bc272986e26caf933632` |
| artifacts/perception/reverberation-analysis-20261014.json | `0a38936cd706042b03aea091bd3e56e7ad949e495fc1e7ba165810c3df92f2d1` |
| artifacts/perception/listener-browser-20261014.json | `6c600e0d55a5a40f86664b61b58504edc2dac984de5b983ab1c4b9af638a86ef` |

Lint, typecheck, 131 unit tests, build and all 15 browser tests pass. Browser audio used explicitly labeled fake output; no audible-quality claim is made. That browser run used the initial 64-tick lab diagnostic; the subsequent 96-tick extension separately passed both GPU checks. Production room behavior was unchanged between them. These are development results after `603cfcc`, not a clean milestone run or A1–A5/G3 acceptance. No real-phone or Colab session ran.

Next implementation: an encounter coordinator must combine body clearance/routing, per-substep motion and sources, audible/visible tells and self-noise handling with this verified listener path. Extend the world checkpoint to include that whole transaction, then expose a playable test encounter and run ordinary input replays. The Listening Room still has no monster; the game and campaign are not complete.
