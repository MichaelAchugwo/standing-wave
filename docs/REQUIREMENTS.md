# Accepted changes to the original brief

The original `SPEC.md` remains byte-for-byte intact for provenance. Direct user instructions below override the conflicting original clauses. Read this file with SPEC, PLAN, DECISIONS and PROGRESS when continuing work.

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

The user asked whether Google AI Ultra's Colab compute could help. Official documentation supports hardware WebGPU testing in headless Chrome on Colab, making it a possible later testing environment. No Colab account was connected, runtime started, subscription changed, compute purchased or remote test executed. The hardware path still needs live verification and does not substitute for representative PC/phone performance evidence.
