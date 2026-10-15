# Short-expansion candidate for chapter 4

October 15, 2026. **Stationary hearing contrast measured; chapter remains unshipped.** Four candidates fail. A seven-chamber variant carries the ordinary deep hum to all five receivers while the actual clap remains undetected. The matched passage without expansions carries both. No production physics, source, hearing, rendering or chapter asset changed. See [earlier failures](DEEP_SHARP.md).

## Protocol

`tools/perception/corner-filter.ts` runs eight fresh full three-class Float32 CPU worlds: silence, deep hum, sharp hum and actual clap, with and without side expansions. Each runs 240 ticks / 3,360 physical updates; hum stops at tick 120. Cell spacing remains 5/64 m, sound speed 30 m/s and sampling 840 Hz. No substitute waveform or action-specific range is used.

The 128×96 map has halo 8. A six-cell passage connects two bends and end rooms. Neck/chamber lengths are three cells. Seven expansions start at x=33; shorter variants start at x=39. The seventh extends toward the inlet without touching the outlet bend. Moss variants use one existing moss layer around end-room/passage air where x<36 or x>=84; the central filter stays rigid. Each matched control removes only expansions and retains the same lining rule. Different counts/widths/linings are separate candidates, not matched controls for one another.

Source: (20.5,72.5) cells. Receivers: x=101.5, y=18.5,20.5,22.5,24.5,26.5, with ordinary 0.75 m ear spacing. Source/listener clearance and a static player route are checked. This is not an input solution or a moving-monster test. All geometry stays outside the absorbing halo.

An initial lossless one-dimensional transfer-matrix screen used the method described by [Antraoui et al., expansion-chamber analysis](https://www.nature.com/articles/s41598-024-85002-x). Substituting two-dimensional width for cross-sectional area and weighting by the production clap spectrum are our screening approximations. They omit higher modes, finite point sources, bends and hearing. The strongest selected prediction, four 30-cell-wide chambers with about 30.6 dB normalized deep/clap advantage, failed in the full solver. The analytical screen is not physical acceptance evidence.

## Results

Counts are heard ticks in receiver order, not pursuit durations.

| Expansions × width; lining | Deep | Actual clap | Proposed stationary contrast |
| --- | --- | --- | --- |
| 4×30; rigid | 10,10,10,10,10 | 15,16,14,14,14 | No |
| 6×12; moss | 5,5,5,5,5 | 1,1,0,0,0 | No |
| 6×14; moss | 5,5,5,5,5 | 6,6,6,6,6 | No |
| 5×12; moss | 5,5,5,5,5 | 3,1,1,1,1 | No |
| 7×12; moss | 5,5,5,5,5 | 0,0,0,0,0 | Yes, repeated exactly |

Moss-lined controls detect deep for five ticks at every receiver and clap for 10,11,11,8,8 ticks. Sharp hums are undetected in both arms of the moss variants. All silence controls are exactly zero. No receiver was removed or threshold changed to obtain the seven-chamber result. Its deep detections occur on ticks 22–26; the adaptive detector does not continuously report a held tone as new sound.

The candidate's maximum clap block RMS ranges from 1.95e-5 to 2.21e-5. Some exceed the absolute floor but not the adaptive contrast threshold. Absence of detection does not mean zero transmission. Deep maximum scalar reveal is only 0.00342–0.00347 at these probes, versus 0.00148–0.00193 for clap. This evaluates the five-cell reveal formula after each tick; it is not a rendered image or proof of useful illumination. Spatial/source-position robustness, moving listeners, useful visual/auditory contrast, safe discovery and ordinary-input gameplay remain required before integration.

## Reproduction and audit

```sh
node --import tsx tools/perception/corner-filter.ts artifacts/perception/new-filter.json 7 12 moss
node --import tsx tools/perception/corner-filter-audit.ts artifacts/perception/new-filter-audit.json artifacts/perception/new-filter.json
```

Both commands refuse existing outputs. The physical runner guards source files and HEAD after each arm; records include geometry, route, commands, injected sources, ears, observations, scalar reveal and final field hashes. Finiteness is checked at each arm's end; inactive pressure classes must be zero. The auditor independently reconstructs geometry, replays saved ears through production hearing, recomputes block RMS and checks summaries. It does not repropagate fields or validate light from retained field snapshots, which are not recorded.

Six runs (five candidates plus a fresh-process repeat) complete with guards intact at base `0b583701001e483663a11d019ccc3c8bc189c07c`. All **57,600** hearing observations reproduce exactly. Eight altered-report checks reject missing listeners, changed energy/observations/geometry/lesson/summary and changed source encoding/amplitude. The repeat matches all saved arm data and final field hashes. Typecheck/lint pass. No unit, GPU, browser, phone, human-listening or performance suite was rerun for this diagnostic-only change. Every report remains `qualified: false`.

| Ignored file under artifacts/perception/ | SHA-256 |
| --- | --- |
| corner-filter-4x30-rigid-20261015.json | `ad155b7671f2ab935beb32216874df5dcbbba85fe2e51eb12c1a2ce81292baa3` |
| corner-filter-6x12-moss-20261015.json | `722c939636e6d088f0332bb6ef881797a4f83d72c5217687628e5413a6db7d8e` |
| corner-filter-6x14-moss-20261015.json | `8f1908e5f60409f2cebeecb84efc3f6653f7dd060308e863622dbe7a8b5be947` |
| corner-filter-5x12-moss-20261015.json | `e84b76b8ab3d8d827dc505c6ca2726bebc1b026aa44f433f05de50919d45a31c` |
| corner-filter-7x12-moss-20261015.json | `ee70755be5ca4ce0e869b62ebee4ae0c940a8ee246a2ce539f98e53d78ee9800` |
| corner-filter-7x12-moss-repeat-20261015.json | `ecfcbb198e42d7dfd305bd03012f8bcee6251e49d0012f724337f0e8d2b9fd57` |
| corner-filter-complete-audit-20261015.json | `2e37d56148f2471ef3d755735b544dbb4c149d7cfe03a44cc0b5ac0a924392ed` |
| corner-filter-repeat-check-20261015.json | `bfa0a19d2def63ea1950ac41e45b4ad2daf4a53af9aa3e114d146cbfa4a4bb6c` |

Each physical report and the complete audit retain exact source fingerprints. Differences reflect diagnostic parameter support and the auditor addition; production code is unchanged. `corner-filter-evidence-20261015.json` binds tool/report bytes, negative checks and the ignored analytical screen. The screen report is `artifacts/chapter4-transfer-screen-20261015.json`, SHA-256 `fd12630bd933787379f48a06d45c218dff7ccc7708941e381d5b231dce794757`. Failed candidates remain preserved.
