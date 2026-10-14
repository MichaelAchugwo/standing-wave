# Physical ambient sources

Later October 14: the separate [Pump Hall](MACHINE_ROOM.md) now combines physical machinery, full creature behavior, cloak use and an ordinary playable exit. Six matched full-room controls show later footsteps detected without the pump and masked beside it, while retaining startup reactions and self-noise behavior. Both quiet and pump routes are currently easy to finish; this does not complete chapter 6 or replace the frozen A3 fixture below.

Development after `870000a`, October 14, 2026. The Listening Room now has a dripping pipe. The same source scheduler supports continuous machinery for later authored halls. Chapters 1–3 and the separate listener encounter currently have no authored ambience. This does not complete the machine chapter or qualify masking gate A3.

`src/world/ambient.ts` validates and compiles at most 64 sources per map. IDs must be unique; source cells must be inside the physical domain, outside stone and the absorbing halo. Amplitude is finite and bounded to [0, 1]. Drips specify integer first step, repeat period and duration, plus a positive frequency no higher than 38.4 Hz. Their Hann bursts use the existing source routine. The source is silent between bursts.

Machinery uses a one-second repeating table containing 7, 11, 17, 23, 31 and 37 Hz tones with deterministic phases from the authored seed. A one-second raised-cosine startup avoids a sudden full-amplitude start. The tone sum is normalized by the number of tones. It is a provisional motor sound, not spectrally flat noise. Windowing and Float32 rounding can produce spectral tails; neither source claims strict band limitation. No external audio asset or new dependency is used.

## Integration and restore

`AmbientBackend` adds sources to component 2 at each original physical substep. The full solver still runs all five fields, three classes and fourteen updates per gameplay tick with unchanged coefficients and precision. Player ears, monster total ears, world attribution, reveal and audio all receive the propagated field through their existing paths. There is no separate remote sound playback or emitter hint to perception.

Source phase is a pure function of the backend's completed step counter. Pausing stops it. A failed tick cannot commit a separate ambient clock. Restoring the field step and the same content hash reconstructs the same phase, including partway through a burst or machine startup. No new mutable state or checkpoint version is needed for these fixed schedules. Future switches, breakable pipes and interactive machinery must add their state explicitly; this implementation does not cover them.

Both prototypes include their world-source arrays in replay/checkpoint content hashes. The quiet room emits a 24 Hz, 126-step, amplitude 0.012 drip every 1,260 steps from cell 1,564. The encounter overrides the inherited source list with an empty list. Its physics is unchanged but its explicit authored content hash changes. The campaign loader accepts an optional source list without changing existing chapter hashes. Browser gameplay, ordinary CPU solutions, bot trials and full CPU/GPU encounter comparisons share the wrapper.

The numerical GPU fixture separately supplies CPU increments and routes GPU increments through the wrapper. Each original 1,000-step scene now includes a repeating drip and machine, all total/class sensors and final fields. Its middle restore also checks ambient phase across restoration. GPU source timing is not inferred from CPU output.

## Contact rounding correction

A new regression reproduced deeper body penetration when a restored tangent had a 5e-10 m overlap, within the existing checkpoint tolerance. The old clamp accepted another 0.01 m inward move. The corrected axis clamp prevents further inward motion and permits retreat without projecting the body backwards. Tests cover both axes, both sides and shallow/tangential contact, alongside the original crossing and opposed-body checks. Speeds, radii, capture permission, tell timing and solver physics remain unchanged.

## Development checks

Strict typecheck, lint, production/lab builds and 152 unit tests across 26 files pass. The new tests validate source ownership/invalid content, repeated phases, zero player/monster pressure from world-only sources, exact restored field/sensor continuation and submission failure. The first waveform test failed because omitted zero increments normalize negative zero; the corrected assertion normalizes only exact zero and retains exact comparison for every nonzero sample.

Both local software GPU backends pass the expanded numerical suite. All three ambient scenes measure zero differences in fields, total ears and class ears. The unchanged independent Chapter 3 comparison still finishes with matching decisions/body positions and maximum relative field error 6.07763e-8. Chrome is 155.0.8059.40 on Windows 10.0.26100; WebGPU is offscreen SwiftShader, WebGL2 is ANGLE/Microsoft Basic Render Driver. Fixture fingerprint: `b08c52eeefab2233bcd5f01b848d761abad3cb7f538b5e0c612a3f6507188e9f`. The later browser-only class-peak diagnostics do not change solver/source arithmetic.

The first full browser run recorded 18 passes, one known presentation skip and one restart assertion failure. It expected zero total pressure after restart; the new pipe correctly produced 0.0000513944. The revised test checks exact zero player/monster contributions alongside positive world pressure and worklet output, then requires positive player pressure from the post-recovery clap. This preserves the clearing check without treating ambience as clap evidence. The failed report and trace remain preserved.

Local evidence, SHA-256:

| Artifact | SHA-256 |
| --- | --- |
| `artifacts/acoustic-lab/ambient-20261014/verification.json` | `35a8db61ae9e2a823c2573bbafbff57839eb804359ef458fca0dd4249a739669` |
| `artifacts/acoustic-lab/ambient-20261014/webgpu-parity.json` | `72e1dbffa60338a88e6de9c757f0d13ed5d30760a69352ee63d348ac6b8bc22b` |
| `artifacts/acoustic-lab/ambient-20261014/webgl2-parity.json` | `b11ea223632a9d742853504afe551b376918e29d36fb3b2da381be68f4d4a52a` |
| `artifacts/gameplay/ambient-browser-20261014.json` (failed restart assertion) | `ef0bfb9ccbe9136cad51d39d445e57a51bea249e36d2d48d8c33e2bad2a1465f` |
| `artifacts/gameplay/ambient-restart-failure-20261014.zip` | `5f7cb755c83d75cfa113e8444c794f4f6d2272e1feb253db727b9af466f50a19` |
| `artifacts/gameplay/ambient-browser-final-20261014.json` | `b34fbd8b81d956a36f1577c5672c72501a187bd5c966e4e461d508597d0a15dd` |
| `artifacts/gameplay/ambient-solutions-20261014.json` | `6e9f1353264e6e2858c78f8cf56a26e211025245a43d09961abef355511e8404` |
| `artifacts/gameplay/ambient-contact-reckless-20261014.json` | `f9309fda4f7016b26419c5ddd6c8643ba601ffe582d64da7cde2e7ac77f0a31b` |
| `artifacts/gameplay/ambient-contact-frozen-20261014.json` | `c5e712956a102b1fadf3dc19d4306c3efbc21cf669ac4c1143cdf8c2bfc0b70f` |

The final full browser run passes 19 tests with one existing Windows software WebGPU canvas skip, no unexpected failures or retries. Desktop and touch-only Chrome emulation complete all three chapters; the pipe reaches readback and worklet without player input; restart and genuine context-loss recovery pass the class-specific checks. The inspected `docs/shots/room-ambient-20261014.png` shows faint amber wall reveal, the player marker and usable controls. The pipe has no finished visual prop yet, and brightness/readability still need human review. Audio output is explicitly fake and cannot establish audible quality.

All five exposed levels complete their ordinary solutions without hunt/capture in two fresh CPU processes each. Final hashes match. The quiet room changes to `62d374a058ff593f348836b7b3a29f9072e7aa8dab7d5eb2022981e6a7aaea86`; the encounter changes to `04e489815f25672ece0297c98525de16031639a9e398aef4aacc374967655dcb`. All three chapter hashes remain identical to the preceding revision. Fixture fingerprint: `db002d6fe74a1307d4908a25f51a3d410e7d21b574f9c50058db6b82e22c0cd5`.

The first ten frozen reckless seeds per eligible chapter all end in capture: 10/10 in Chapter 2 and 10/10 in Chapter 3. This is a bounded regression, not a new 100-seed claim. Nineteen final hashes equal the preceding full corpus; Chapter 2 seed index 6 has a changed complete hash after the contact correction, with identical retained traces and the same capture tick 203. A separate fresh-process repeat reproduces its new hash exactly (`6c588280dfba7f7172b13f4b822f3a654c0a53563b1cfdd82254d1329ee20a7e`), saved in `artifacts/gameplay/ambient-contact-seed6-repeat-20261014.json`. The report does not contain full old field buffers, so it cannot localize the old/new hash difference. Current source guard fingerprint: `1f576eb3b1a18f54eadf6a8f0e949901b6b1e75da0686e6ff3f2882775bc7a70`.

All four thirty-second silent-player diagnostics pass, with zero capture, movement, player ear pressure and receipts. World-driven challenges still produce 897 hunt ticks / 230 contact ticks in Chapter 2 and 1,677 / 1,190 in Chapter 3, matching the preceding metrics. These chapters retain empty authored schedules; the world challenge uses its explicit diagnostic pulse. This does not cover future live machinery or every checkpoint. Source guards pass. The physical-phone connection remains unavailable and reconnection is deferred by the user. No clean milestone, target performance, masking acceptance or full frozen-ambient corpus is claimed.

Subsequent work measures [the same ordinary footstep alone and beside the machine](MASKING.md) with the unchanged detector. All eight fixed phase trials meet the physical candidate criteria, with an independent saved-ear replay audit. A3 still awaits A1 qualification; no machine chapter or real-phone behavior is inferred. Remaining work includes perception qualification, authored halls, interactive mechanisms, saved progression and actual phone/audio acceptance.

## Reproduce

Run `npm run test -- --maxWorkers=1`, `npm run typecheck`, `npm run lint`, `npm run build` and `npm run acoustic:build`. Then run `npm run test:gpu -- --out=artifacts/acoustic-lab/new-ambient-run/verification.json` and `npm run test:gameplay -- --out=artifacts/gameplay/new-ambient-solutions.json`. Use unused output names to preserve previous evidence. The GPU runner uses the built lab and explicitly labels software/offscreen execution.

For the Windows browser checks, set `$env:SW_AUDIO_OUTPUT='fake'` and `$env:SW_BROWSER_PORT='4178'`, then run `npm run test:browser`. The normal preview can remain on 4173. Fake output is a test workaround for this host's stalled Remote Audio clock, not a user playback setting. For bounded bot regression use `npm run test:bots -- --trials=10 --out=artifacts/gameplay/new-contact-reckless.json`, followed by `npm run test:bots -- --trials=1 --modes=frozen-entry,frozen-world --out=artifacts/gameplay/new-contact-frozen.json`. Keep source and Git HEAD fixed while bot trials run.
