# Acoustic monster development

Started 2026-10-14 after `fe4e01b`. This is M4 implementation, not a finished opponent, accepted perception corpus or campaign. M3 review and performance gaps remain visible.

## Boundary and fair contact

Perception accepts exactly fourteen total-field samples per ear, the first physical step and the monster's own pose. Behavior additionally accepts a copied, data-only reply to its own numbered route request. Runtime checks reject extra fields, accessors, callbacks, nonfinite values, wrong intervals and mutable shared sample storage. Static geometry routing receives only a requested origin and acoustic-belief destination; it has no player/entity list. Module dependency and counterfactual checks complement the runtime boundary.

The world, which already resolves physical contact, applies a separate fairness veto. A hearing receipt requires a detected total-field signal and a player-attribution contribution above the same absolute/noise-relative threshold **at the actual monster ears**. Receipt age is limited to eight physical seconds. Catching also requires contact and the brain's hunt attack intent after its 0.35-second tell. The receipt is never returned to the brain, navigation or perception. Changing hidden player state while holding ears/own pose/navigation replies fixed must leave every AI output unchanged; damage adjudication may differ because the veto intentionally protects an unheard player.

This resolves D09 without an idle-bot exemption or claiming that a blind listener can identify an emitter from indistinguishable sound. A world-sound hunt may approach a silent player, but cannot catch that player without a qualifying physical receipt. A decoy emitted by a player's item belongs to that player's existing attribution class. No source-event list, distance shortcut, input flag or bot identity can create a receipt. The initial implementation tests this policy separately; actual GPU ear-attribution delivery and contact integration are still required before playable damage or G3 acceptance.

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

Architecture, synthetic delay/ambiguity tests and counterfactual behavior tests are useful independent checks; they are not substitutes for A1–A4. The current checkpoint schema must be extended with complete hearing/behavior/RNG/navigation/fairness state before the monster enters saved gameplay.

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
