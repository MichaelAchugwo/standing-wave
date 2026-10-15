# Accepted changes to the original brief

The original `SPEC.md` remains byte-for-byte intact for provenance. Direct user instructions below override the conflicting original clauses. Read this file with SPEC, PLAN, DECISIONS and PROGRESS when continuing work.

## 2026-10-14 — Continue to completion; defer further performance optimization

The user directed: “keep going till done. if 60fps is not attainable you can stop trying for now.” Continue the complete PC/phone game, including the monster, nine chapters, tests and documentation. The repeated failed full-solver measurements justify setting further 60 fps optimization aside for now. Preserve the physical simulation and the measured failures; do not lower thresholds, mark R3/T2 passed, or claim that impossibility has been proved. This deferral is not permission to cut gameplay or phone functionality.

Treat the instruction to keep going as standing authorization to continue development across the earlier M3/M5 review stops. Still prepare playable milestone builds, captures and candid reviews. Do not invent human playtest feedback or mark incomplete milestones complete merely to advance. The full-release ledger must continue to expose outstanding performance and other evidence requirements.

The saved Sauce Labs DPAPI credential failed during earlier phone attempts, and the user initially chose to reconnect later. On October 15 the user confirmed reconnection through the enlarged native form; authenticated inventory and job audit now succeed in eu-central-1. Resume pending real-phone tests on the current build. Retain each changed-code result separately; older phone passes do not cover new features.

Later on October 15, a new allocation is rejected for zero public-device concurrency while authenticated inventory still works. This is an account-entitlement restriction, not another credential failure. Continue independent development, retain the missing phone verification, and do not purchase capacity or change subscriptions without authorization. The subsequent job audit finds no active matching sessions.

## 2026-10-11 — Full PC and phone support

The user clarified: “the game is supposed to be both pc and phone, phone must work fully.” They selected “Current midrange phones on Android Chrome and iPhone Safari” as the minimum mobile performance class.

- Phones are a required release platform. Touch controls move from optional M8 into M3 and must support every player action, mechanic and chapter.
- Implement movement, sneak, run, clap, sustained hum with pitch adjustment, aimed hold/release throw and interact without a keyboard, mouse, hover, right-click or wheel dependency. Keep seven semantic input groups and ordinary replay commands shared across devices.
- Support usable portrait and landscape layouts, safe areas, simultaneous touches, interrupted pointers and mobile browser lifecycle/audio restrictions. Cancelling an input must not fire an action accidentally.
- Keep the same per-level physics, source timing and gameplay on PC and phones. Rendering may scale resolution/effects. No smaller simulation or simplified phone campaign.
- Mobile tests begin at M0. Emulated touch/layout tests are useful but do not prove actual mobile GPU, browser, audio or performance compatibility. Require real Android Chrome and iPhone Safari playthrough and performance evidence before release.
- The existing 60 fps goal remains; no lower mobile target was authorized. Specific representative phone models and measured rendering resolutions must be recorded when hardware is selected. The PC 1080p/Iris Xe/M1 gate remains independently required.
- Optional M8 now contains microphone input and the editor only.

## 2026-10-11 — Implementation and local test execution

The user authorized starting the implementation plan and using SwiftShader for testing. Isolated local browser tests explicitly select WebGPU SwiftShader and report it as CPU execution. It can establish functional results, including actual compute/readback; it cannot establish hardware acceleration or target-device performance.

Use scoped milestone verification to report progress while preserving the full release ledger. `npm run verify` remains the full-release command and cannot succeed until all required gates exist and pass. `npm run verify -- --milestone=M0` reports M0 checks and visibly retains every future gate as incomplete. A scoped pass must always be named as such, including in clean-checkout evidence; it is never a claim that the original full-release command passed.

## Colab investigation

The user initially asked whether Google AI Ultra's Colab compute could help, then authorized installing the official CLI, interactive login and short H100/G4 access tests. They specified that **H100 must always be tried first**, with G4 afterward. Do not interpret that preference as permission to buy compute or change subscriptions.

Colab CLI 0.7.4 is installed in Ubuntu WSL and authenticated. During the initial CUDA access-probe run, the H100-first allocation attempt returned HTTP 503; a subsequent G4 runtime passed actual CUDA readback. Its identity was NVIDIA RTX PRO 6000 Blackwell Server Edition. That test runtime was released and server state was checked; the pre-existing runtime was preserved at that check. Keep credentials and CLI session files outside Git. See PROGRESS and tools/colab/README.md for evidence and reproduction.

The user subsequently requested complete tests on Colab, online research where useful, and thorough documentation. The remote workflow must run every currently implemented check from a clean committed checkout, preserve failed runs, download and verify evidence, report incomplete release gates honestly, and release only its own runtime. Actual G4 hardware WebGPU compute and WebGL2 float readback have now been observed; see [COLAB_TESTING](COLAB_TESTING.md) and PROGRESS for the exact suite outcomes and startup investigation. CUDA access alone does not establish WebGPU support, and no server GPU substitutes for representative PC/phone performance evidence.

## 2026-10-11 — Investigate GPU throughput before M1

The user asked to test the maximum-grid, three-source-colour performance risk immediately instead of waiting for M2, and to keep documentation updated throughout. Run an isolated feasibility fixture before committing to the M1 layout, preserving the planned grid, timestep and 14 substeps per 60 Hz tick. Compare scalar and three-component work on WebGPU and WebGL2, identify padding costs and timing overhead, and preserve raw results and failures. This exploratory fixture is not the complete solver and cannot pass R1/R2/R3 or T2.

The user requested free real-device cloud options and connected a Sauce Labs trial account for phone testing. Use its available allowance without purchasing or changing subscriptions. Record the actual allocated models, browser/OS versions and trial restrictions; an available trial model does not silently redefine the agreed current-midrange baseline. Keep account credentials outside the repository, close owned test sessions after evidence retrieval, and document any remaining representative hardware gap. See [PERFORMANCE_PREFLIGHT](PERFORMANCE_PREFLIGHT.md), [REAL_DEVICE_TESTING](REAL_DEVICE_TESTING.md), and PROGRESS.


## 2026-10-11 — Optimize both phones without reducing physics or gameplay

The user explicitly requested continued solver optimization to hit 60 fps on both phones, testing the changes and maintaining documentation throughout. This authorizes implementation and measured comparison of mathematically equivalent GPU layouts, fused passes and synchronization strategies. It does not authorize a coarser grid, reduced precision, fewer sound components, dropped substeps, slower simulation, reduced phone gameplay or a lower performance target.

Preserve 704 x 576 cells, Float32 state, three active source components and fourteen acoustic substeps per batch while investigating the bare fixture. Standard acceptance requires at least 60 **completed** batches/s and completion p95 <=16.7 ms on every trial. Preserve failed candidates, numerical checks, exact source revisions and owned-resource cleanup. Passing this isolated fixture still leaves the complete physics, audio, rendering and gameplay pipeline to implement and test on representative PC and phone hardware.
