# Direction and echo qualification

Updated October 15, 2026. A fresh 200-case CPU run now passes both individual direction measurements. Open-room median error remains **0.628221°**; the north-reflector layout with a four-cell absorbent section produces **1.658204°**, a **2.639523×** ratio, with no missing bearings. Both large open references and every open observation match the historical run exactly. The detector, sounds, corpus, head turn, scoring time and physics remain unchanged. [ECHO_LAYOUTS.md](ECHO_LAYOUTS.md) records the geometry experiments, failures, all-moss control, repeatability and audited ingestion. Clean cumulative verification and a playable echo chapel remain unfinished.

The historical October 14 lined-hall result below remains failed, with 148 missing estimates. It is available through `--hall=legacy-lined` and is not overwritten or reclassified by the new layout.

Subsequent [full-world transfer tests](CHAPTER5.md) do not establish an escape mechanic: 42 ordinary-source worlds with the actual moving creature produce at most 0.103627 m paired path separation and unchanged closest approach. The scripted A2 result remains valid for its fixed protocol; ordinary head-turn/listening behavior still needs work.

## Why the old open room was insufficient

The original diagnostic used a 96 × 96 field with a 16-cell halo. Its low angular error alone did not establish the required echo-free conditions. `boundary-run.ts` compares every retained ear sample against fresh 512 × 512 and 640 × 640 homogeneous fields. The large references have no absorbing halo; their boundaries are sufficiently distant for this fixed 756-step interval, as checked by numerical convergence at every sampled ear.

Both large fields produce bit-identical Float32 ear recordings for all 200 paths. The original small field differs from the larger reference by up to **1.0115137% difference energy / reference energy**, at trial 117, exceeding the frozen 1% diagnostic bound. The failed small-room result is retained. This is an ear-signal discrepancy, not reflected flux and not a replacement for P4's incidence tests.

## Frozen protocol

`tools/perception/direction-reference.ts` retains the original 200 positions/headings, seed `0x51a7e`, source-cell rounding, 24 Hz / 0.14-second / 0.15-amplitude bursts at steps 14 and 504, and head turn of 0.65 radians over ticks 18–32. Score at tick 53 after 756 original acoustic updates. Every physical solve retains three components and all five Float32 fields at 840 Hz. Corpus SHA-256 is `b4ffc4a35968bea205940cfe2ed88cf2d4e1f3027bb8b8001fcb56720b0a1e7e`.

Homogeneous air permits an integer translation of source and listener. One centered source in each large field supplies 200 passive ear trajectories with exactly the same relative geometry. Sampling does not alter the field. Preserve the original Float32 subcell weights by translating the coordinates without rounding them again at the larger origin. A unit test demonstrates that the second rounding would change interpolation weights.

The fresh full run executes 200 additional independent short solves at the original source cells. Every nonzero ear trace agrees exactly with the translated reference through step 60, before the local stencil can carry a wall return to the ears. A separate 756-step source-free solve leaves every field and sampled ear exactly zero. Reference convergence must be below 1e-8 relative difference energy; the observed value is zero for every trial.

The first 14 physical steps precede source onset and measure exactly zero noise. The SNR calculation conservatively uses the larger of that measured RMS and the detector's minimum floor (`absoluteRms / sqrt(contrastPower)`). Signal is peak ear-block RMS before the head turn. This gives a finite lower bound relative to measured silence; it is not a calibrated real-world sound level. All raw ears, per-tick observations, true bearings and errors are retained.

## Historical lined-hall failure

The diagnostic candidate preserves the original hall dimensions and source/listener schedule, with stone horizontal walls and moss vertical walls. A 128 × 128 allocation with 32-cell exterior halo adds padding; all local positions translate by 16 cells. The original fully rigid hall and its 190 missing estimates remain in the earlier diagnostic report. Neither the detector nor the scoring instant was adjusted.

The 12-case cached-reference prefix missed eight echo estimates. The subsequent fresh full run missed **148/200**. Its 52 resolved estimates have median error **4.989373 degrees**, or **7.942066** times the open median. That ratio describes a selected subset and cannot pass A2. Missing or ambiguous estimates remain null, never fabricated 180-degree errors. That completed run returns exit 1 while retaining the independently passing A1 result; the new default uses the separately measured reflector layout.

## Verification and provenance

The full run took **356.179 seconds** on Windows 10.0.26100 x64, Node 24.19.0, CPU reference. Source/HEAD guards passed. Source fingerprint: `4d53a59e34d383b295286b878da902a387839b9220e79cefb0a8579e543b2aa8`. The later report-ingestion helper, npm audit command and masking scope-text correction do not change the measured physics or direction fixture.

| Ignored artifact | SHA-256 |
| --- | --- |
| `artifacts/perception/open-boundary-20261014.json` | `0a431f3e92d5ec898bc6a477f528f193029a55657d6d59bd1a81898ac0160f9d` |
| `artifacts/perception/direction-lined-prefix-20261014.json` | `3daa03017b5c26d5e4edf78ff83a84f9c7943f596901d8fe62439c0286ad4c31` |
| `artifacts/perception/direction-qualified-200-20261014.json` | `16b08d1bc8b12caeb069f6b962acfcf0f68b1b3c2d46975fc5590f908f7b6b1c` |

The cumulative verifier now executes direction, masking and the independent masking audit. It accepts a completed direction process with exit 1 only when the complete ledger actually contains a failed gate. Incomplete execution, cached references, prefixes, duplicate IDs, unresolved passing cases and exit/result disagreement are rejected. Masking ingestion requires eight trials, 32 audited arms, 15,360 replayed observations, matching report SHA-256 and successful positive/negative controls. The ordinary gate graph still enforces P1/P4 before A1 and A1 before A3. No prior report is silently imported into a fresh verification run.

Development ingestion was exercised against the actual fresh direction report and previously audited masking report, producing A1 passed / A2 failed / A3 passed as **individual measurements**. A new audit replays the historical masking ears successfully through the added npm command. This integration check is not a fresh masking simulation or a clean cumulative acceptance run. The earlier complete physics/browsers/GPU evidence retains its dated scope; no new phone or performance result is claimed.

## Reproduction and next work

Run `npm run test:direction -- --out=artifacts/perception/new-direction.json` for fresh references and the full corpus using `north-slot`. Add `--hall=legacy-lined` to reproduce the historical two-reflector hall, or choose an explicit named preset from ECHO_LAYOUTS. Output paths must be unused; completed trials are journaled, and source changes invalidate execution. `--trials=12` or `--reference=path` are development aids and cannot qualify A1/A2. A failed A2 makes the command exit 1 even when A1 passes. The optional boundary comparison requires the exact retained original diagnostic report and validates its checksum.

Run `npm exec -- tsx tools/perception/echo-analysis.ts <direction-report.json> <unused-audit.json>` to independently replay all 10,800 saved echo observations. The cumulative verifier now runs this audit automatically and binds it to the exact report bytes. Ingestion checks every frozen trial, resolved/error consistency, controls, medians, ratio, gate labels and audit coverage; malformed or incomplete evidence cannot become a passing gate. The actual new report ingests as A1/A2 passed, while the audited legacy report still ingests as A1 passed/A2 failed. These ingestion checks are separate from a full cumulative verification run.

Run `npm run test:masking -- --out=artifacts/perception/new-masking.json`, then `npm run test:masking:audit -- artifacts/perception/new-masking.json`. Run `npm run verify` on stable inputs to execute these alongside the other implemented gates. A clean milestone claim still requires the documented clean-checkout workflow.

Next: integrate a measured reflector into chapter five and test actual moving-creature decisions, ordinary sounds, readable tells and escape. Finish lattice hearing, useful machinery encounters, the remaining chapters and cumulative qualification. A5 already has its separate standalone fixture. Sauce authentication works, but the latest phone allocation was rejected for zero public-device capacity. Further 60 fps optimization remains deferred, with the target and failed full-solver results unchanged.

## Retained-ears analysis — later October 14

`echo-analysis.ts` independently replays all 10,800 recorded echo observations and reproduces them exactly. Of the 148 missing final estimates, 147 never detect the second burst, have expired recent detections and never resolve a bearing. The remaining trial, index 49, detects through step 602 and has an earlier resolved bearing, but no resolved estimate at the fixed final score. Its last detection is 154 steps old and its maximum second-interval power/noise contrast is 11.11746. This distinction prevents attributing every missing result to the same cause.

Artifact: `artifacts/perception/echo-analysis-lined-20261014.json`, SHA-256 `6feab160cfbccdc604d5437b441d1e6e53bdf8fd26453c5b53638bbea0ec708e`. Run `node --import tsx tools/perception/echo-analysis.ts direction-report.json unused-analysis.json` to reproduce the analysis with the unchanged hearing implementation. This is saved-ear replay, not a fresh solve or a detector fix. That historical A2 result remains failed. The next independent qualification, [A5's information boundary](HONESTY.md), now has a standalone passing fixture; clean cumulative verification and A4 remain pending.

The October 15 auditor retains compatibility with that report and reproduces its 148 missing cases exactly. For the new layout it reproduces 200 resolved bearings instead. The latest source, report hashes, experimental controls and remaining scope limits are in [ECHO_LAYOUTS.md](ECHO_LAYOUTS.md).
