# Echo-hall layout investigation

October 15, 2026. The four-cell absorbent section now passes a fresh 200-case A2 measurement: all bearings resolve and median error is 2.6395 times the unchanged open-room error. The initial screens use retained open ears and remain unqualified; the later fresh-reference run is recorded separately below. This work changes only the fixture's perimeter materials. The detector, source strength and waveform, head motion, corpus, scoring time, solver, cell size, timestep and three Float32 classes remain unchanged. No playable chapter or phone/performance result follows.

## Protocol and controls

The existing frozen corpus contains 200 source positions/headings, seed `0x51a7e`. A 24 Hz, 0.14-second, 0.15-amplitude burst starts at steps 14 and 504. The listener turns 0.65 radians over ticks 18–32; every case scores at tick 53 after 756 physical updates. The reference is the retained, independently converged 640×640 homogeneous solve, with exact relative source/listener geometry. This is the fixed perception-test burst, not a claim about ordinary chapter gameplay.

Candidates retain the original 62-cell-square perimeter inside a 128×128 allocation and 32-cell exterior absorbing halo. Only material assignments on that perimeter change. Moss transmits/absorbs energy under the existing material model; it is not an artificial removal of recorded echoes. Every candidate includes a fresh source-free physical control and checks all five fields for finiteness and zero inactive source planes.

`echo-candidate-fixture.ts` builds and propagates the candidate. `echo-candidates.ts` records exact material maps, all ears/observations, final-field hashes and per-trial journals, guarding source files and HEAD throughout. `echo-candidate-audit.ts` independently consumes the saved ears through production Hearing, recomputes final scoring/coverage/medians, and checks reference/material/summary consistency. It does not independently repropagate the fields or verify final-field hashes/inactive planes. Missing estimates remain null and cannot be counted as large angular errors.

## Completed screens

The first 16 corpus entries are a development screen, with an open median of 0.548673 degrees. Their results are not extrapolated to the complete corpus.

| Perimeter | Missing / 16 | Resolved median error | Ratio to open | Outcome |
| --- | ---: | ---: | ---: | --- |
| All moss | 0 | 0.607035° | 1.1064× | Complete, insufficient confusion |
| North stone; other sides moss | 0 | 1.575820° | 2.8721× | Prefix contrast only |
| North stone with a central 16-cell moss section | 0 | 1.003702° | 1.8293× | Complete, insufficient prefix confusion |
| Broken north wall plus a central south reflector | 1 | 2.065051° | 3.7637× | Incomplete; subset ratio cannot pass |
| North/east stone corner; other sides moss | 6 | 2.446228° | 4.4584× | Incomplete; subset ratio cannot pass |

All five controls remain silent and their final fields remain zero. The saved-ear audit reproduces all 4,320 observations. Five deliberately altered reports—missing trial, changed bearing, changed summary, changed material and changed reference binding—are rejected. An initial runner attempt aborted because its inactive-class guard assumed interleaved storage; the CPU actually stores full component planes. Correcting that diagnostic guard changes no solver state. The failed artifact is retained.

The full **200-case north-wall run fails coverage**: trial 160 has no final bearing and never detects the second burst. Its maximum second-interval power contrast is 9.967961, below the unchanged 10 threshold. Last detection is step 140. The other 199 estimates have median error 2.264774 degrees versus the matched open median 0.628221 degrees, a selected-subset ratio of 3.6051×. This ratio does not pass A2. The complete ear replay reproduces all 10,800 observations. An earlier progress message incorrectly reported no missing cases at 180 completed trials, based on an inspection of only the first 144; this completed result supersedes it.

The full **200-case, 16-cell absorbent-section run also fails**, for a different reason: all bearings resolve and every second burst is detected, but the median is only 0.949930 degrees, a 1.5121× ratio. Its 10,800 saved observations reproduce exactly. This measures the tradeoff: the unbroken wall retains enough reflection but masks one case, while the wide absorbent section removes too much directional confusion.

Both narrower central sections complete 200-case screens. Eight cells (0.625 m, `north-window`) gives no missing bearings but only 1.226302° median error, a **1.9520× failure**. Four cells (0.3125 m, `north-slot`) gives no missing bearings and 1.658204° median error, a **2.6395× screening pass**. Their independent CPU worlds ran concurrently; elapsed times are not performance measurements. Both ear audits reproduce all 10,800 observations each. The success still required the subsequent fresh-reference run before any acceptance measurement.

## Fresh qualification and control

The direction runner now defaults to `north-slot`, while `--hall=legacy-lined` reproduces the original two-reflector hall. It also accepts the named experimental presets for explicit comparisons. The default layout has stone across the north perimeter except for four moss cells in its center; all other perimeter cells are moss. Exact material-map SHA-256: `2986ed8c3e3eacffc94ba7cc331202234124b3f6b2118ab38fac9d19aeb22908`. The chosen map is stored in the direction report; no detector/source/scoring rule is changed for this layout.

The fresh run recomputes both 512×512 and 640×640 open references, all 200 independent translation controls, homogeneous silence, a new echo-layout silence control and all 200 echo worlds. Both references and every open observation are exactly equal to the earlier qualified A1 report. Every new echo ear sample, observation and final-field hash is exactly equal to the independent `north-slot` screen. All guards pass. A1 and A2 pass as individual CPU measurements: open median **0.628221°**, echo median **1.658204°**, ratio **2.639523×**, no unresolved cases, minimum conservative open SNR **57.220179 dB** and zero measured reference discrepancy.

The full all-moss control also resolves every bearing, with median **0.649737°**, just **1.034248×** the open reference. This supports the stone reflector as the cause of the added directional error. The selected layout's maximum error is 17.255119°, its nearest-rank 95th percentile is 10.809932°, and 13/200 trials exceed 10°. These magnitudes do not by themselves establish readable head-turn tells, an ordinary-sound escape, or a playable chapter-five lesson.

The fresh result's 10,800 saved echo observations reproduce independently. The updated auditor also reproduces the historical 148-missing result; failed evidence is not reclassified. Verifier ingestion now requires the audit of the exact report bytes, the full frozen corpus, consistent per-trial coverage/errors and independently recomputed summary/gate values. It still accepts the historical A1-pass/A2-fail result as a completed scientific failure. Seven candidate-report corruption controls are rejected, and unit tests cover stale/failed audits, duplicate or missing trials, changed summaries/control data and false gate labels. The full unit suite passes 232 tests. A clean cumulative verifier was not run; M4.5, A4, gameplay, hardware, audio and performance acceptance remain open.

## Reproduce and retained evidence

Use unused output paths:

```sh
node --import tsx tools/perception/echo-candidates.ts artifacts/perception/direction-qualified-200-20261014.json artifacts/perception/new-echo-screen.json 200 north
node --import tsx tools/perception/echo-candidate-audit.ts artifacts/perception/new-echo-audit.json artifacts/perception/new-echo-screen.json
npm run test:direction -- --out=artifacts/perception/new-qualified-direction.json
npm exec -- tsx tools/perception/echo-analysis.ts artifacts/perception/new-qualified-direction.json artifacts/perception/new-qualified-audit.json
```

Available presets are `moss`, `north`, `north-broken`, `opposed-broken`, `corner`, `north-window` and `north-slot`. Omit presets to run all; a count below 200 is always a development prefix. Output files are exclusive and completed cases are journaled. An execution-completed report can contain failed scientific outcomes; inspect `candidateContrast` and coverage rather than treating exit 0 as gate qualification.

Reports under ignored `artifacts/perception/` include the aborted and corrected `echo-candidates-prefix*-20261015.json`, `echo-corner-prefix-20261015.json`, the full `echo-{north,north-broken,north-window,north-slot,moss}-200-20261015.json` reports and corresponding audits. Negative cases/results are under `echo-audit-negative-final-20261015/`; the earlier five-case run is retained separately.

`direction-slot-qualified-200-20261015.json` is the fresh A1/A2 run (SHA-256 `d9b4f9dc5267dbfdd1fe40880b1605ae135190aecf65a54175abe3af4cc6bf82`). `echo-slot-qualified-audit-20261015.json` is its independent saved-ear replay. `echo-slot-repeat-check-20261015.json` proves exact equality with the historical open references and the independent slot run. `echo-legacy-regression-audit-20261015.json` and `echo-ledger-integration-20261015.json` retain legacy compatibility and actual positive/negative gate ingestion. The measured source fingerprint is `4b394dbd210942588c1fe2d6ec432fa45906441d0884951a9af8d2bd4f5ac1df`, at dirty base `e4c064183b47f5b1a47cfa5fc8653f87722aeec6`. The fresh run takes 391.773 seconds while the independent all-moss control runs alongside it; this is not a speed benchmark.

Production gameplay, hearing, physics and rendering code are unchanged. No browser/GPU/phone or clean cumulative suite was repeated. The complete unit run is `artifacts/echo-layout-units-20261015.json`.

The retained evidence manifest is `artifacts/perception/echo-layout-evidence-20261015.json`: 100 files, SHA-256 `4af5e05807271a73ed935bdfe584218002f48acc6f8fbe66375883e9064d18de`. It binds measured sources, physical reports/journals, audits, negative controls, unit results and verifier integration. Raw artifacts remain ignored by Git; the measured dirty-base provenance above is retained rather than relabeled as a clean commit run.

A subsequent authenticated read-only Sauce inventory check succeeds and finds 54 matching ended jobs, none active, among the latest 100 results (`artifacts/sauce/echo-layout-account-check-20261015.json`). This confirms the saved connection works; it does not resolve the preceding zero-public-device-concurrency allocation rejection. No further phone allocation was attempted.
