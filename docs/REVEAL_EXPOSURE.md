# Making received sound visible

October 15, 2026. The display now lifts faint received sound with one bounded exposure curve shared by WebGL2 and WebGPU. The physical simulation, source amplitudes, hearing, mechanisms, recorded inputs and stored reveal history are unchanged. A zero field remains black. This is presentation work, not a change to the sound's reach or a completed art pass.

## Display mapping

Let `e` be the existing three-component reveal texture and `s = e.x + e.y + e.z`. Set `t = min(s, 1)` and display intensity to `sqrt(16*t/(1+15*t))`. Multiply the existing palette mixture by that intensity divided by `max(s, 1e-20)`. This preserves class proportions, maps zero to zero and one to one, and compresses brighter values. Cancellation still happens in the total physical pressure before reveal is calculated. The five-cell sampling, 0.4-second linear-history decay and all material painting remain unchanged; perceived fading changes with the new curve.

The choice follows measured weak hums in the corner candidate: scalar reveal near 0.0035 was almost invisible under the old direct mapping and surface multiplication. At pressure 0.00008, the raw reveal remains 0.0036, while the player-colour display becomes RGB (24,54,60) before the existing surface multiplication. The same received world pressure becomes (60,42,18). This is a uniform display response, not a source-specific boost. Existing brightness, softer-flash and alternate-colour settings still apply afterward.

## Checks and limits

- Actual render-target readback passes eight cases on both local SwiftShader GPU APIs: cancellation, individual player/world colours, addition, partial cancellation, persistence and weak player/world signals. All sixteen final RGB results match the recorded calibration bytes exactly; raw reveal retains its existing error bound. An initial test-helper failure requested overlapping mapped buffer ranges; retaining one mapped range fixes the helper, without changing the display code or tolerances.
- Ordinary held/released hum works on desktop and emulated touch without player movement. Both captures were inspected. The glow is now visible across the Listening Room while controls remain readable. The procedural geometry and actor art are still preliminary.
- Both ordinary-input opening-campaign browser tests complete chapters 1–3, including the stone decoy. Representative desktop and landscape captures were inspected. This does not establish fresh-player comprehension, finished art, all chapters or real-phone behavior.
- Typecheck, lint, production/room builds and source/asset verification pass. The full development bundle is 733,483 bytes, with zero banned matches in 89 non-title text fields. No solver coefficient/state update changed; the full unit, physics and timing suites were not repeated for this display change.

The Android phone attempt is rejected before a session identifier is returned: Sauce reports **zero public-device concurrency**. The subsequent latest-100 job audit finds 54 matching ended jobs and zero active. No iPhone allocation was attempted after this account-wide restriction. Both phones need fresh verification of the new display; earlier passes apply to earlier builds. No account/subscription change was made. Further 60 fps optimization remains deferred.

## Evidence

Local ignored reports: `artifacts/hum-exposure-browser-20261015.json` (two control/capture passes and the original readback-helper failure), `hum-exposure-reveal-fixed-20261015.json` (both GPU backends), `hum-exposure-campaign-20261015.json` (two campaign passes), and `hum-exposure-build-audit-20261015.json`. The physical-device rejection is `artifacts/room/android-hum-exposure-20261015.json`; cleanup inventory is `artifacts/sauce/hum-exposure-allocation-audit-20261015.json`.

Current source fingerprint: `51c3585f44105265a1c06d59d866e436d0ff15566c6faa282c6272c76d0f39b8`. Full assets: `7f14299f5d0487d7b45ce9408011a95627755f21e5f4e5b6cc33e3027ca74697`; room assets: `aed2f5400113b6172342f41ce2018c2cd476a4d2ab2eebadbc938b54c4b7120c`. Saved manifests retain the tested dirty base `dd32a59` rather than claiming a clean milestone run.

Captures are under `docs/shots/`: `hum-exposure-desktop-20261015.png`, `hum-exposure-touch-20261015.png`, `hum-exposure-chapter2-desktop-20261015.png` and `hum-exposure-chapter3-landscape-20261015.png`. `artifacts/hum-exposure-evidence-20261015.json` binds reports, saved build manifests, changed executable files, captures and the associated [corner-filter investigation](CORNER_FILTER.md). Scalar corner illustrations are maximum-over-time diagnostics, not browser captures or simultaneous scenes.
