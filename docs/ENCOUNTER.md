# Listener test encounter

October 15 follow-up: the [stable listening turn](MONSTER_LISTENING.md) now holds two head angles before ordinary investigation, preserves rapid-onset hunting and adds a version-2 brain anchor to full-world saves. Its fresh route, bot, numerical and browser evidence is recorded separately there; the dated initial results below remain historical.

Implemented 2026-10-14 after `692c6b0`. Build and preview, then open `/room.html?encounter=1`, or use **Try the listener room** before entering the quiet room. Both rooms share the ordinary PC/touch controls. On this Windows VPS, choose WebGL2; forced software WebGPU canvas presentation is unavailable as described below. This is a small development encounter, not chapter 2 or a completed M4 milestone.

## What is implemented

The monster listens to the real combined field, turns its head, navigates toward uncertain sound memories, emits its own footsteps and state-change sounds, and can catch an audible player during hunt. Its silhouette fades with pressure measured at its ears. Hunt has a visible ring and an actual injected cry before the 0.35-second attack delay ends. Captures schedule a fresh entry checkpoint after 650 ms. Since the [runtime checkpoint work](CHECKPOINTS.md), pause/blur/hidden/orientation/key-panel interruptions hold that pending respawn instead of cancelling it: returning to a visible, focused page completes a blur/hidden/orientation hold, a key-panel hold waits for Resume like an ordinary pause, and Resume is always enabled while it is held. Manual Restart also restores the encounter.

Player and monster sources are submitted together through the unchanged three-class Float32 solver. Each tick contains fourteen 840 Hz updates and five per-substep sensors: player ears, rattle, monster ears. Audio still uses only the player's combined-field ears; no remote monster recording or direct audible cue replaces propagation. The world uses player-attribution samples for the fair-contact veto; the brain never receives those labels or player coordinates.

The body is a 0.42 m collision circle, enclosing the 0.75 m ear spacing. Motion uses fixed substeps with wall sliding. Static routes have body clearance and return straight corridor segments, avoiding a stop at every grid cell. Walk/hunt speeds remain 1.1/2.6 m/s; head speed is limited to 3 rad/s. The later [decoy/contact implementation](DECOYS.md) adds mutual actor separation at each original physical substep. Contact cannot push or pass through the other actor, and acoustic capture permission remains separate.

Own sound remains in every field sample. A strict boolean describing the monster's own emitting action, plus its 210-step tail, suppresses escalation and memory updates while it is making noise. The listener still measures that noise and adapts its floor. This provisional refractory period can also hide coincident external sounds; it is not emitter classification or a deletion of inconvenient samples. The flag depends only on the monster's own sound schedule. It is included in the world snapshot via `ownSoundUntil`.

The first integration failed to investigate: immediately turning and answering a clap interrupted the first direction window. The initial listening turn and audible reply now wait 168 steps; the incoming field can first supply an estimate. The behavior change applies everywhere, with no test-room or source-identity branch.

The original quiet room is a closed, lossless stone enclosure. A retained 600-tick contact probe accumulated enough reverberation to mask later claps and never reached hunt. The new encounter's JSON adds physical moss linings to its inner perimeter; stone geometry stays intact. The same full solver models their absorption. No physics constant, resolution, source component, timing or acceptance threshold was reduced. The lined-room ordinary-input probe reaches hunt and catches at tick 204. This one diagnostic is not the required 100-seed reckless-bot corpus.

## Checkpoint and replay evidence

Room checkpoint version 2 includes all five acoustic fields, player/item sources, rattle, monster pose/motor state, pending voice/footstep samples and delays, route reply, hearing windows/cues/noise floor, behavior/tell timers, memories, RNG and fairness receipt. It rejects inconsistent clocks or geometry and restores owned state. Version 1 remains for the quiet room. The CPU split-run test restores at a nonzero point with an active monster sound and compares every subsequent sample and final world state against uninterrupted execution.

Both currently exposed rooms now have ordinary input solution replays. The verifier runs each in two fresh CPU processes, checks exact room coverage and complete input consumption, requires completion with no hunt/capture, and hashes the full state. The encounter completes in 91 ticks / 1,274 physical steps / 6,370 sensor values. Its final hash is `52d2ac1b9a5f2e477dc7c69f954f2221933dad79043a4070777edd80cd6be18b`; the quiet-room hash remains `28872bfe854447da88cb22ce0037f4b42090fe33178313561e1bf4ab0a4aedc6`. These G1/G4 results cover the two prototypes, with no campaign chapters claimed.

## Local checks and limitations

Lint, typecheck, build and **136 unit tests** pass. The full browser suite reports **17 passed, one skipped**. Trusted WebGL2 input verifies listening, movement, coherent pause/restart and noisy contact. Observed automatic respawn was **971 ms**, including a measured 83.1 ms rebuild. This is one local software sample, not a phone/campaign latency guarantee. Audio output was explicitly fake; actual worklet processing runs, but no listening-quality claim is made.

Forced WebGPU canvas presentation produces `mapAsync: A valid external Instance reference no longer exists` on this Windows SwiftShader profile. The test independently reproduces the identical native error in the quiet room before reporting that case skipped, with both errors attached. The exception is restricted to that exact error, Windows and the explicit software profile. Other errors/hardware profiles still fail. Initial failures are retained under `artifacts/perception/encounter-webgpu-*-failed-20261014.json`.

Both offscreen/local numerical GPU checks still pass the original 1,000-step scenes, moving player and 96-tick listener comparison. Their fingerprint is `fb8b3424c06078e54cce19d533e86b5f6168f05f89da009375f7d409c366bbec`. This does not qualify WebGPU canvas presentation or the full moving encounter on real hardware. No phone or Colab session ran; Sauce reconnection remains deferred.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/perception/encounter-browser-final-20261014.json | `b082c9cfbdfc511dbca033d5906a70b9cb5a5b613d55d6f663a9fa703ef5a475` |
| artifacts/perception/encounter-replays-final-20261014.json | `e264932b141be1f8e3845c39f13bd137b003899e3fa8c26d84e4fe4dde0e7186` |
| artifacts/perception/encounter-gpu-20261014/ledger.json | `702a6775d76e8ee27f9f93552e22565b58cdcfaae61b02c953cfe0f69ba69297` |
| artifacts/perception/encounter-contact-probe-20261014.json | `7abb5be5cc6b33a50af22968ad08c156ce7c22745e70133db5f05a77c2e00739` |
| artifacts/perception/encounter-lined-contact-probe-20261014.json | `cf618c3bddecdbff4bd35d2600a2a48930c98a70a0eb3d559f8e36c9bcdaff0f` |

The capture at `docs/shots/listener-encounter-webgl2-20261014.png` was inspected. The creature is visible against the revealed floor and distinct from the player, but its simple ellipse/horns and flat materials are prototype art; this is not the intended finished monastery. At this October 14 checkpoint, monster footsteps were not yet scaled by floor type; the October 15 integration below closes that specific gap. Perception fixtures A1–A4 remain unqualified, the full A5 audit and G2/G3 campaign corpora remain pending, and no clean M4 acceptance is claimed. Next work is to qualify hearing/self-noise and build the first authored chapters with their full replay/bot coverage. Performance targets and physical-phone checks remain open.

## Shared glass geometry — later October 14

The encounter inherits the new upper-window glass from the quiet room. Its extra mechanism sensor follows the existing five sensors, so the blind creature still receives only its original ears. When glass opens, both actors keep their full state while their collision and route geometry update together. Version-3 room checkpoints restore the same effective map for the field, player and creature. New paired CPU tests cover partial exposure and broken panes with a live creature; the ordinary encounter exit replay still completes without hunt/capture in two fresh processes and includes glass in its full-state hash. [GLASS](GLASS.md) records measured controls, failures and the limits of the local browser/GPU evidence. This does not qualify later chapters, real-phone behavior or remaining perception/fairness gates.


## Surface-dependent monster footsteps — October 15

Both physical actors now use the same immutable floor-source gain table: neutral/stone 1, metal 2, moss 0.5, curtain 0.65, water 1.7 and glass 1.2. This moves the existing player values into a shared module and applies them to monster footsteps. The monster keeps its existing 9 Hz, 0.14-second, 0.009-amplitude base pulse and 0.8 m stride. Its other voices, movement speeds, source class, self-noise tail and hearing rules are unchanged. No floor data enters the blind brain.

The body owns a validated copy of the authored floor map. A planted foot reads the surface at its saved strike cell for the entire pulse, even after the body moves across a boundary. Every construction and restoration path now supplies that map, including chapter entry, restart, bell placement and door/glass geometry changes. The existing snapshot already stores the strike cell and sample index, so its shape is unchanged; the level supplies immutable floors. Old reports retain their original runtime identity and are not relabeled as current results.

Eleven new unit cases cover all seven gains with physical motor-generated foot pulses, a metal-to-water crossing, caller mutation isolation, unchanged non-foot voices, invalid maps and complete CPU world restoration while a metal foot remains active. All 230 unit tests pass. The initial test fixture omitted required three-class attribution in its silent sensor block; the corrected fixture provides it without weakening the listener's validation. The malformed-input check also preserves the player's existing omitted-floor default.

The existing eighteen fresh-process solution runs pass for six prototypes and chapters 1–3, with no hunts/captures and matching paired complete-state hashes. Compared with the previous hand-bell integration report, seven level hashes are unchanged; the Listening Encounter and Chapter 2 change after the source correction. Chapter 7's 14,000-step reference route still completes without hunt/capture and retains hash bbe482ab63799348ea9fb7f0d8f3592b33a7c0d5910147bb21ad6728bc2d7e78. The unchanged 100-seed reckless corpus was then repeated for this source change: both chapters 2 and 3 catch 100/100 runs. Four 30-second silent-player challenges also pass without capture, displacement, attributed player sound or a receipt. [Bot evidence](BOT_TESTING.md#october-15--surface-source-regression) records the finite coverage and remaining prerequisites.

A new focused GPU diagnostic uses four controlled motor fixtures (neutral, metal, moss, water), three physical source classes and independent CPU/GPU fields and brains. Each fixture crosses into the next tile and restores its own complete GPU world at steps 14 and 70, while the planted foot is active. It compares all five field arrays and every total/attributed sensor sample, requires matching motor/capture outcomes and rejects inactive source-class coverage. The unchanged error limit is 0.001 of the CPU peak. This measures source/restoration correctness, not ordinary input, chapter completion, audio quality or performance.


Both local GPU backends pass the focused test. The same diagnostic also passes on physical Galaxy S23 FE / Android 16 / Chrome / WebGL2 (Samsung Xclipse 920) and iPhone 15 / iOS 26.7 / Safari / WebGPU (Apple adapter). Across the four surfaces, Android's maximum relative field error is 4.6254492246784485e-6 and sensor/attribution error 8.062059584801244e-7. iPhone's corresponding maxima are 4.421535803539432e-6 and 1.0749412779734992e-6. Every case retains exact motor/capture outcomes, active-foot coverage and restores at steps 14 and 70. Each phone processes 1,120 physical updates, 5,600 total sensor samples and 16,800 attributed samples. No audio or touchscreen interaction runs in this focused diagnostic.

The phone reports agree on source fingerprint 190a04084ce15a329546a3d134930342262e02cdf263675e95a32d69dc144cd4 and acoustic-build asset fingerprint ae4e3baea3221ba894755e4cf82637fbe6e77ae85e43a907593a401b54302719. Both sessions confirm cleanup; the latest-100 inventory finds 54 matching full-solver/room/monster-floor jobs and zero active.

| Ignored phone evidence | SHA-256 |
| --- | --- |
| artifacts/sauce/android-monster-floors-20261015.json | 14562440bf63d6a1bf1524f1fe7021221186d80c969dfa9b6a3be793517f825c |
| artifacts/sauce/iphone-monster-floors-20261015.json | 93a54964288db62b62ceea28eb4831b5c3330f68874151a4911061dbcd886c49 |

This is fixed-physics correctness evidence for controlled motor states. It does not qualify gameplay discovery, full encounters on phones, other phone models, frame rate or the release gates. Further performance optimization remains deferred; previous full-workload timing failures are preserved.
