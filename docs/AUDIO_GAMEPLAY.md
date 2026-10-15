# Listening Room audio and interaction development

October 14 preference update: [Comfort and sound](SETTINGS.md) adds saved output volume and a toggle for the existing local clap/step overlay. Output gain applies after field rendering and never mutes simulated sources or ears. New audio graphs preserve the current level; active gain changes ramp over 20 ms. Earlier measurements below retain their dated scope. Settings includes the new playback-boundary and persistence evidence.

Work dated 2026-10-12, continuing after `7de928c`. This is M3 development, not completed campaign or phone-performance acceptance. The full 704 × 576 solver target remains 60 completed fourteen-step ticks/second and p95 ≤16.7 ms, with all three Float32 attribution classes unchanged.

## Player, probes and audio

Two listening points follow the player's actual position at every acoustic substep, separated by 0.24 m along the room's horizontal axis. Both GPU paths now accept a bounded, validated sensor timeline. Coordinates are quantized to Float32 before CPU/GPU sampling and bilinear reconstruction uses that same position for each substep. This is a fixed head orientation, not a complete head-turn/spatial-audio implementation. A third fixed probe drives the cavity's rattle needle.

`FieldAudio.start` creates/resumes AudioContext synchronously within the trusted Enter/Resume gesture. The worklet module is locally bundled into a Blob; no CDN, SharedArrayBuffer or cross-origin isolation is needed. Each completed tick transfers fourteen interleaved stereo samples with its first-step timestamp. Discontinuities, nonfinite values and queue overflow fail visibly rather than dropping physical samples. Simulation/audio suspend together and resume at the next committed tick, without hidden-time catch-up.

The shared, unit-tested `FieldRenderer` linearly resamples 840 Hz field samples to the device output rate. Two prototypes exist: signed pressure modulating a 240 Hz carrier, and rectified pressure modulating a 420 Hz carrier. The room provisionally uses the signed version, which retains sign cancellation and has no output without field pressure. Both retain stereo channel separation and measured arrival delay. Saturation bounds output; it does not affect the acoustic field or mechanism. Local clap/footstep foley is generated only for the player's own actions. Thrown impacts have no remote clip or source-position panner.

The initial real-phone runs produced audio but exposed underruns (7 on iPhone, 88 on Android by the final reported worklet snapshot). Those runs remain successful functional checks, **not glitch-free audio acceptance**. Follow-up development separates simulation scheduling from requestAnimationFrame, uses a three-packet (50 ms source-time) startup buffer and short fades at missing-audio boundaries. One tick remains in flight; every tick still computes fourteen substeps. Foreground scheduling can recover up to one late tick; hidden time is discarded only from the scheduler, never from a submitted physical tick. Buffering, readback and device output add latency; 50 ms is not an end-to-end latency promise.

The paced Android follow-up passed with 13 recorded underruns. The equivalent iPhone attempt failed after resume: worklet input reached its 280-source-frame bound while rendering stopped consuming it. Nine checks passed before the failure; this attempt is retained as failed. Resume now replaces the processor and waits for a reset acknowledgment sent from its first rendering callback, with a five-second failure bound, before advancing simulation. Both phones passed all ten checks with this correction. This is evidence for that correction in these sessions, not a complete Safari lifecycle guarantee.

Official API references: [AudioWorklet MessagePort](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletNode/port), [Web Audio](https://www.w3.org/TR/webaudio-1.0/). A running context and nonzero digital output do not establish listening quality, physical speaker/headphone output or acoustic echo perception.

## Interactions and rendering

All seven command groups now have PC/touch adapters in the room: normalized move, sneak, run, clap, hum/pitch, aimed hold/release throw and interact. Throw cancel never releases the carried stone. A thrown stone advances through the ordinary fixed-step state, stops at its landing point or blocked geometry, injects a player-attributed impact pulse, and can be picked up nearby. Interact toggles hiding in moss/water; hiding multiplies clap/hum source amplitude by 0.25 rather than silencing it, and movement exits hiding. The stone is the implemented carried object; bottles, cloak and hand bell are later content.

The cavity's needle receives only local pressure samples and displays smoothed energy when the humming player is nearby. It does not compare source pitch with a stored answer. This is rattle feedback in a physical cavity, not a completed bell-operated door or glass mechanism. The normal exit is reached and activated with Interact; no debug command wins the room.

GPU-only rendering history preserves source colours and decays with a 0.4 s time constant (about 1–2 s visible persistence). This RGBA16F history is visual only; all solver fields remain Float32. It samples end-of-tick pressure and neighbouring cells and never feeds back into physics. Static surface tint/detail multiplies that light; the player and exit marker remain legible. This is an initial reveal treatment, not the finished thin-front art direction. Comfort controls change visual brightness/colour only.

Authored room data and a canonical-hash-bound 91-tick solution input log are under `src/content/`. The same ordinary player path consumes the replay in tests. Live input recording is bounded; overflow makes export fail rather than pretending a truncated log is complete.

## Scope still open

The 96 × 64 Listening Room is a smaller authored level at the common cell size, never the full-size benchmark. Full campaign, monster, all later items/mechanisms, rotating listener orientation, subjective audio review, complete lifecycle/lock/interruption recovery, sustained thermal testing and representative Iris Xe/current-midrange qualification remain unfinished. M2 and M3 are not marked complete. Full solver, room UI and audio evidence must remain separately identified.

## Physical evidence — 2026-10-12

The ten checks are initialization, hide/unhide, clap field response, gesture-started digital field audio, trusted touch throw/impact, concurrent trusted movement/hum, release clearing, coherent pause, resume and ordinary touch exit. Pickup/cancel have unit coverage; physical pickup, aimed drag/cancel, simultaneous pitch adjustment, rotation and screen lock remain untested in this harness.

Final corrected build: base `7de928c`, dirty-source fingerprint `e0a9bc0128281f7e4f0eab149d8f0edfabe8404806225e2954747f9db3419dc7`, asset fingerprint `b5d02e791b651f336fc406c3d89a18675ac847f353e3fac405a0791cd05f985b`. Both reports match the build and confirm owned-session cleanup. Later lab-runner metadata and documentation edits are not part of those tested fingerprints.

| Device/backend | Output rate | After-clap peak / underruns | Final processor peak / underruns | Functional checks |
| --- | ---: | ---: | ---: | --- |
| iPhone 15 / iOS 26.7 / Safari / WebGPU | 48,000 Hz | 0.19208 / 0 | 0.22712 / 1 | 10 passed |
| Galaxy S23 FE / Android 16 / Chrome / WebGL2 | 48,000 Hz | 0.19208 / 1 | 0.19691 / 2 | 10 passed |

The corrected implementation creates a new processor on resume, so its statistics restart: final counters describe that processor, not the entire session. Earlier implementations accumulated counters across reset. Different durations/allocations and counter scopes prevent a controlled numerical improvement claim. Peaks are bounded digital DSP amplitudes before master gain, not measured acoustic loudness. Neither device passes glitch-free/subjective audio acceptance.

Ignored reports under `artifacts/room/`:

| File | Result | SHA-256 |
| --- | --- | --- |
| iphone-audio-gameplay-20261012.json | Initial 10-check pass, underruns | `1d214c96fb99f23a01ef5a964e4f8e726093edd3c200c0652b1ea4783086c3b0` |
| android-audio-gameplay-20261012.json | Initial 10-check pass, underruns | `f876f8c27b1c1c982b6b1eeb29a350c7776d010aca405644440e7d8b9eecaca7` |
| android-paced-audio-20261012.json | Paced 10-check pass, underruns | `74389c96fb1f24a70644d4f8584da49be5a3dc5fa8f7f2c3644ea4b8c7fa5e9a` |
| iphone-paced-audio-20261012.json | Failed: queue overflow after resume | `bc5c72ec0021f295de97c366970b7ce632a284384ff9b59a1e553903d7700009` |
| iphone-render-ack-audio-20261012.json | Corrected 10-check pass | `f8ad50a309166b6f0f0b3e8aebf727a9bbeab11b9d0aae24c9635542290a902b` |
| android-render-ack-audio-20261012.json | Corrected 10-check pass | `e80938070dd00f2ed9a4d6aaafd625e02b615e62cf409337d825648bb019f56f` |

Every attempt above matched its recorded artifact and confirmed cleanup, including the failed attempt. Final read-only inventory found 43 matching full/room jobs and zero active within the latest 100 RDC results: `artifacts/sauce/audio-gameplay-final-inventory-20261012.json`. It is not an account-wide history claim. Raw reports, credentials and provider identifiers remain outside Git.

Local lint, typecheck, all 117 unit tests and production build pass. Earlier room browser revisions passed with audio/throw/hide/cancel coverage; the final rerun was blocked by Chrome launch timeouts before the app ran. The latest compact phone layout has not received a new screenshot review. No clean cumulative milestone or completed M3 claim is made. Reproduction uses `npm run room:build` and the [Sauce runbook](../tools/sauce/README.md).

## October 14 local follow-up

Chrome 155 launches normally again without changing sandbox settings. Both reveal shaders now derive brightness from signed total pressure before attribution colouring. The local browser fixture reads actual GPU targets for six cases on each API, including exact cancellation and positive controls. This is rendering correctness evidence, not new solver timing. WebGL fixture targets use Float32 readback; production half-float persistence precision is not independently qualified by it.

The room now rejects stale asynchronous start/resume after suspension, pauses on orientation change and clears held inputs. A delayed-initialization browser test proves a blur keeps it paused at step zero until explicit resume. Safe-area padding, compact landscape controls and hidden post-start introductory controls improve usable space. All primary controls fit the tested portrait/landscape viewports at ≥44 px. Screenshots were visually inspected; these are Chrome emulation, not changed-code phone results.

The actual CPU reference executes the authored solution for 91 ticks / 1,274 acoustic steps / 3,822 sensor samples in each of two fresh processes. Its full-state hash includes all five three-class fields, materials/configuration, content/floors, player/item state, rattle energy and replay position/seed. Both hashes match and ordinary exit completes. No monster exists in this sandbox, so its zero-hunt result does not establish monster fairness.

The local capture test plays clap, hum, throw, movement and exit through ordinary controls. Outputs under ignored `docs/shots/`: `room-clap-20261014.png`, `room-portrait-20261014.png`, `room-landscape-20261014.png`, and `listening-room-20261014.webm`. The video has no audio track and is not listening-quality evidence. Audio underruns and subjective mapping/overlap quality remain unresolved.

The expanded Sauce helper adds physical pickup, simultaneous hum/pitch drag, native orientation changes, layout checks and checksummed screenshots. These additions are **unexecuted**. The October 14 attempt stopped before allocation because Windows DPAPI could not decrypt the saved credential. The user will reconnect later. The prior October 12 phone passes apply only to their recorded source; no new provider job or cleanup claim is inferred.

## Restart and audio lifecycle follow-up

Restart replaces the audio processor and field/player/item/rattle state together after the previous tick settles. Processor ownership and lifecycle epochs prevent late resume/error callbacks from suspending a new run. A regression test deliberately delays a real `AudioContext.resume()` completion across Restart. Host diagnostics now retain the audio clock/state at a startup failure.

Default-output runs subsequently failed before gameplay, including a comparison using unchanged clean source `8d5783d`: the context reported running at 44.1 kHz but its clock remained zero. Windows exposed Remote Audio with both audio services running. No OS change was made. The explicit `SW_AUDIO_OUTPUT=fake` test mode selects Chromium's fake output stream; worklet samples and acknowledgments remain real, but hardware output/latency is untested. This is a distinct environment result, not a relabeling of the failed default-output runs. The delayed-resume test then exposed and verified a separate application race. Physical-phone retesting is still pending Sauce reconnection.

## Producer credit after a campaign audio failure

During save/continue development after `a3d17c2`, a desktop route stopped with `Invalid, discontinuous or overflowing audio block.` The trace records 843 sent blocks, audio time 30.0001814 s, and the last consumer report at expected step 11,523 with one queued sample. That report is twenty blocks behind the producer. The old combined error does not identify its precise rejection branch, and the recorded statistics precede the failure. Preserve that uncertainty rather than declaring an independently proved device-stall cause. Report: `artifacts/progress-browser-audio-failure-20261014.json`, SHA-256 `d8522af2b2a9e77badc7e721cff24228b12245241c26e7df64f024c66a831229`.

Inspection establishes an unbounded producer handoff: the renderer rejects more than 280 queued field samples, but the sender previously advanced without accounting for either queued or in-transit samples. `AudioFlow` now computes outstanding samples from the next submitted step minus the consumer's last acknowledged read position (`expected - queued`). Delayed acknowledgments only withhold credit. A whole tick waits before consuming input or advancing physics when another 14 samples would exceed the unchanged 280-sample bound. This includes messages still in transit; it does not rely on stale reported queue length alone.

No sample is dropped, reordered, sped up or silently overwritten. Fixed physical steps, source strengths and the 840 Hz mapping remain unchanged. A prolonged five-second lack of credit stops the room with an explicit audio error, using the existing restart recovery. This pacing can reduce wall-clock progress during audio stalls and is not a 60 fps performance pass. Start/resume/restart creates fresh credit state alongside the fresh processor. Ownership checks reject old processor callbacks. Worklet failures now return their current statistics and distinguish invalid samples, discontinuity and overflow instead of using one ambiguous error.

Three unit cases exercise in-transit bursts, 200 cycles of delayed reports against the actual renderer, and invalid/backward acknowledgments. The previous overflow rejection test remains and the bound is not enlarged. A browser regression holds real MessagePort sample delivery until all 280 credits are outstanding: physics stops exactly at step 280, a clap queued while waiting is retained, and releasing the messages resumes the real worklet/solver without overflow. That regression passes in local Chrome SwiftShader with explicit fake output. Real output quality, latency, sustained underruns and phones remain separate acceptance work.

The complete updated browser suite passes 24 tests with the existing single Windows SwiftShader WebGPU canvas skip, including both ordinary three-chapter keyboard/touch routes, lifecycle and context-loss recovery. A subsequent extension of the delayed-delivery regression holds output again until the five-second failure, then uses the visible Restart action and confirms active physics, fresh bounded credit and no remaining failure. This targeted test passes in 10.0 seconds; report `artifacts/audio-flow-stall-recovery-20261014.json`, SHA-256 `05c273da0fac7b4271506b74f4900479bdb92269788465c05e3c95f0a2a5cd21`. The complete suite report and exact tested build hashes are recorded in [SAVES.md](SAVES.md). Both use fake output and cannot establish real-device latency or listening quality.


## October 15 — Reconnected physical-device checks

The user reconnected Sauce through the enlarged native form. The current room build includes all intervening runtime changes, including bounded audio credits, restart/lifecycle handling, surface reveal, chapters/items and optional captions. The phone helper's exercised scenario is still the small Listening Room; simply bundling other chapters/features does not test them. Direct authenticated WebDriver delivery remains distinct from production hosting/offline loading.

The first Galaxy S23 FE / Android 16 run passes initialization, hide/unhide, clap-to-field response, gesture-started digital audio, touch throwing/pickup, concurrent movement/hum, release, simultaneous hum/pitch adjustment and coherent pause. Its layout check then fails at the actual 755×298 landscape viewport: Interact starts at y=289 and ends at y=333. The failed report matches its build and confirms cleanup; no exit pass is inferred. Portrait is 384×699.

The fix arranges landscape controls into four grid rows, retaining the direction pad and all 44-pixel targets. The pitch label/slider share a row, and Throw/Interact share the last row. A new local regression checks 755×298, 640×280, 844×390 and 390×699, including bounds, overlap and minimum target sizes. It passes, as do five caption/draft regression cases. Captures were inspected.

The corrected Galaxy run passes all thirteen checks, including actual orientation changes, visible targets, audio/simulation resume and ordinary touch completion. It uses WebGL2. Its AudioWorklet reports 48 kHz, nonzero digital output and two underruns; successful delivery is not zero-underrun or subjective listening acceptance. Both phone screenshots were retained; the landscape capture shows all primary controls visible.

The first iPhone 15 / iOS 26.7 run uses WebGPU and passes through stone pickup, then fails simultaneous hum/pitch: hum is held, but the pitch remains 0.35 and no trusted pitch input is recorded. The harness had pressed the centre of the slider track. Its follow-up targets the thumb implied by the current value and native accessibility rectangle, retaining real W3C touch actions and the same success assertion. This correction never writes the slider value or dispatches synthetic DOM input. The initial failure and confirmed cleanup remain recorded.

The corrected iPhone run passes all thirteen checks on the same game source/assets as the passing Android run. Its trusted native drag changes pitch from 0.35 to 0.51 while humming. Portrait is 393×695; landscape is 734×393. Both captures were inspected: primary controls are visible and the two-line Interact label fits; the room remains sparse prototype art. The iPhone AudioWorklet is 48 kHz with nonzero digital output, zero underruns at the first clap observation and two by the final state. Neither phone result establishes audible quality, sustained latency or zero underruns.

All four attempts confirm session cleanup. The final read-only latest-100 inventory contains 47 matching jobs and zero active. Reports and screenshots stay ignored, with their identity manifest at `artifacts/phone-controls-evidence-20261015.json`. The failed attempts remain failures; only the explicit follow-ups pass. Android's passing run uses the original centre-track gesture; iPhone's passing run uses the corrected thumb gesture. Both reports retain their respective harness hashes.

| Report under artifacts/room | Outcome | SHA-256 |
| --- | --- | --- |
| android-reconnected-20261015.json | Ten checks, then landscape failure | `ca786c12ff52da3e25f864237a3c77479f848954522e22d9275e17202ac8c154` |
| android-short-landscape-20261015.json | Thirteen checks passed | `ffe01137fb0a6b571233ee063282603e1767b724c6519fec4b3e1ef368dfae10` |
| iphone-short-landscape-20261015.json | Eight checks, then pitch-gesture failure | `1302634fdb085bbcf54e02cd143c22c8653d9eab5729f2d225b68dbfda3fff42` |
| iphone-thumb-drag-20261015.json | Thirteen checks passed | `6ca1c79e1e7aa75c0272af713e1608e01e0c7bbec7fed26f11175d0996d7fa64` |

Passing game source fingerprint: `1c1218ed1b436f18d6498469ab341eadef77b9395cc3cd2d26ad597af6511ec0`. Room asset fingerprint: `2ab9c78daea6aa4465ad6105886dfded7aea70b5b4e3eb06654b3f97f90f50f4`; full static asset fingerprint: `1377cd8f607842132bd7a0c1eca946842c1729753dc326b006d90580755cb3dc`. Typecheck/lint/build pass. The full development build is 643,677 bytes, with zero banned matches in 87 non-title fields. No full unit suite was rerun for the CSS/harness change; no solver, source, hearing or gameplay rules changed.

The new layout regression passes in 8.1 seconds (`artifacts/short-landscape-local-20261015.json`, SHA-256 `b53eb04128f0a9056776cccbb988d4ce0e488cee4b0abe333ddf567fe5d6fc76`). All five caption and ordinary bell-draft regressions pass in 42.7 seconds (`artifacts/short-landscape-regressions-20261015.json`, SHA-256 `306a4636d10c0a3af737318b8f5710a6e012218cbeee199d9c08c94517d7dbc4`). These use local Chrome/SwiftShader with fake audio. Full campaign, save/offline/settings/caption behavior on phones, physical lock/background recovery, sound quality and 60 fps remain separate open work.


## October 15 — fine touch tuning

The pitch control now allows thousandths and provides 44-pixel deeper/sharper buttons. The first Android test failed because secondary-touch button presses did not synthesize clicks while Hum was held. Fine buttons now handle pointer presses directly and keyboard/assistive clicks separately, avoiding a double step. Real native multitouch then passes on both Galaxy S23 FE (Chrome/WebGL2) and iPhone 15 (Safari/WebGPU): all fourteen Listening Room checks, including a 0.001 increase while Hum remains active and exact reversal after release. Every one of the thirteen primary controls fits portrait and landscape. All four portrait/landscape captures were inspected.

Both passing reports match source fingerprint `78e979a0203cdeabba0b3866b4d9b5bacfbbbbccd5e2aade8e5d205e1da5bff9` and standalone room assets `4e5d2b494ab534d42e35e5ae49e781ceafe962bf0cbe2694da747c5d99fe8ae0`, built on dirty base `74e390b`. The authored Chapter 7 gallery is bundled but not traversed by this phone workload. No campaign, 60 fps, subjective listening or lifecycle acceptance is claimed. Android reports 2 underruns after its first clap and 3 in its final stream; iPhone reports 1 after its first clap and 0 in the final stream. Pause/resume counters belong to different output streams and must not be treated as a cumulative decreasing total. All three owned sessions confirm cleanup; the latest-100 audit finds 50 matching jobs, zero active.

| Report | SHA-256 |
| --- | --- |
| `artifacts/room/android-fine-pitch-20261015.json` | `685cfc9f3c15aff8ea9343dc5b5965edef4c83b49a562715be5781c1b63255ac` |
| `artifacts/room/android-fine-pointer-20261015.json` | `fd261813db201f9a155db088183cfe133d379b36da36088d41b82283929ad818` |
| `artifacts/room/iphone-fine-pointer-20261015.json` | `b93d55eb45cc3564da5b360200282d4e72923e1a64e38f41cd2e0bc3185ce111` |
| `artifacts/sauce/fine-pitch-final-audit-20261015.json` | `604fb61b612d06403b7a80c036dc1df3440f3e2393e93de82115a13df5a245c0` |


## October 15 — connection confirmation on the committed build

After the user's connection confirmation, authenticated inventory succeeded and the clean committed runtime e7b725af3845a3be39b8aa0be9eb0aa7145b06f1 was rebuilt. Galaxy S23 FE / Android 16 / Chrome and iPhone 15 / iOS 26.7 / Safari each passed all fourteen existing Listening Room checks. Both reports match source fingerprint ae619058643f7cfaa77c12a5c389ed24f7ffb2beada070ff9fa8ae10a92413d0 and room asset fingerprint 4e5d2b494ab534d42e35e5ae49e781ceafe962bf0cbe2694da747c5d99fe8ae0. Game and harness code were unchanged.

Coverage includes trusted concurrent movement/hum, pitch dragging and fine adjustment while humming, stone pickup/throw, hide/unhide, field response, gesture-started digital audio, coherent pause/resume, orientation and ordinary room completion. All thirteen primary controls fit both orientations: Android 384×699 / 755×298; iPhone 393×695 / 734×393. All four captures were inspected; primary controls remain visible and legible, with prototype art unchanged.

Android recorded 10 audio underruns at the first clap checkpoint and 3 in its final output stream. iPhone recorded 0 at both checkpoints. Both produced nonzero 48 kHz output without a reported output failure. Counters restart with output streams around pause/resume, so these are not cumulative totals. No subjective listening, latency, sustained zero-underrun, campaign/gallery, offline, lock/background or 60 fps acceptance follows. Earlier performance failures remain unchanged.

| Report under artifacts/room | SHA-256 |
| --- | --- |
| android-connection-confirmed-20261015.json | c12c8881d9eb92bbc37f1f142d35aeea2ed601c0ee04e40d60fae8abe5a1fc43 |
| iphone-connection-confirmed-20261015.json | b5d634fada2999f288f917b116cfb55b0a232899322fd6032e7d900c93d7d1ac |

Both sessions confirm cleanup. The final latest-100 inventory finds 52 matching jobs and zero active. Reports, captures, build identity and runner hashes are bound by ignored artifacts/connection-confirmed-evidence-20261015.json. Earlier failed-run evidence remains preserved. Only the room build and these physical-device checks were repeated; no unit or full release suite was rerun for this documentation-only update.
