# Deep and sharp: chapter 4 investigation

Updated October 15, 2026. **Chapter 4 remains outside the campaign.** The original candidate is navigable, but its measured hearing behavior does not support the intended lesson. The later eleven-expansion geometry now supports a separate [playable folded-passage draft](CHAPTER4.md), with the intended contrast in a full moving-creature world and a completed ordinary-input CPU solution. Discovery, pacing, broad robustness and chapter acceptance remain open. The playable campaign still contains chapters 1–3. No solver, source strength, hearing threshold or gameplay rule changed during these experiments.

SPEC section 6.5 requires deep hums to reach around corners where sharp claps do not. A normalized transmission advantage alone does not establish that experience: the actual clap has a different amplitude, duration and spectrum from a held hum. Comparing two hum pitches also does not replace the clap requirement.

The [October 15 short-expansion investigation](CORNER_FILTER.md) records the first repeated five-receiver deep/clap hearing contrast, four failed alternatives and the remaining visibility/gameplay limitations.

## Reproduce

From the repository root, choose unused output filenames:

```sh
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-edge.json edge
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-dogleg.json dogleg
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-bends.json three-bends
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-authored.json chapter4
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-spectrum.json chapter4 sweep
node --import tsx tools/gameplay/chapter4-layout.ts artifacts/gameplay/new-draft.json
```

The generator validates the explicit material/floor map and refuses to overwrite an existing file. Its reproduced draft is byte-identical to the checked-in candidate: SHA-256 `701395a2d05c1ec06e07e05e102f239b929c9c459e981bcedf6c162ea2ac86ad`.

Each sound/control arm creates a fresh full three-component Float32 CPU field. `PlayerSimulation` supplies ordinary hum/clap sources; there is no substitute test waveform. Every arm executes 180 ticks / 2,520 physical updates at the unchanged spacing, sample rate and 14 updates per tick. Hums start on tick 0 and stop on tick 120, retaining their real ramp and tail; claps occur on tick 0. The standard pair is 6 versus 32 Hz. The sweep adds 8, 10, 12, 14 and 16 Hz.

Five stationary listeners receive total left/right pressure through the production `Hearing` class. Complete commands, injected sources, ear samples, observations and final field hashes are retained. Matched wall/control source hashes must agree and quiet controls must have exactly zero energy and detections. Source/HEAD guards run after every arm; fields are checked finite at the end, not after every update. Results are explicitly `qualified: false` diagnostics, outside release acceptance.

Bare fixtures use an absorbing halo and one, two or three alternating stone barriers. Source position is cell (56.5, 56.5). Listeners use x=108.5, 148.5 or 180.5 respectively, at y=40.5, 48.5, 56.5, 64.5 and 72.5. The authored 224×128 candidate adds outer stone/moss boundaries, a player-only alcove and a narrow final corridor. Its listeners lie along y=56.5 at x=174.5, 177.5, 180.5, 183.5 and 186.5. Its control removes only the three internal bend walls; the alcove and corridor remain. Different fixture results must not be treated as matched controls for one another.

## Results and interpretation

Counts below are heard ticks over the full three seconds, in listener order. They are not durations of pursuit or moving-monster behavior.

| Fixture | Deep hum | Sharp hum | Actual clap | Low/high normalized transmission advantage |
| --- | --- | --- | --- | --- |
| One edge | 6, 6, 3, 3, 7 | 1, 1, 3, 4, 5 | 5, 5, 4, 5, 5 | 4.05–12.82 dB |
| Two bends | 5, 3, 2, 3, 4 | 2, 0, 0, 0, 1 | 5, 5, 5, 5, 7 | −1.39–11.17 dB |
| Three bare bends | 0, 2, 2, 2, 0 | 0, 0, 0, 0, 0 | 9, 8, 8, 7, 7 | 5.33–17.04 dB |
| Authored candidate | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 7, 5, 6, 4, 2 | −7.11 to −0.89 dB |

For each sound, transmission is summed squared ear pressure behind the barrier divided by its own matched control energy. The final column is 10 log10(deep transmission / sharp transmission), not an absolute audibility ratio between the two sources. Claps remain detected at every tested position in every fixture. The three bare bends offer a low/high hum distinction at three central positions, but that distinction disappears when the actual enclosure, alcove and corridor are present.

The authored seven-pitch sweep completes all 18 worlds. **None of its 35 hum/listener combinations produces a detection.** Claps reproduce the standard result. Independent replay of saved ears reproduces all **16,200** observations exactly and independently recomputes their block RMS. At several pitches the signal exceeds the absolute threshold, but every hum stays below the required RMS/background ratio sqrt(10), approximately 3.1623. The largest hum ratio is 3.0981; clap maxima at the five positions are 3.6486, 3.7693, 4.6706, 3.9198 and 3.3528.

This establishes why the existing detector rejects these recordings. It does not establish that its adaptive background rule is wrong, nor authorize weakening the contrast threshold. `minWindow` delays bearing estimation, not the initial heard decision; it is not the cause of the missing detections. Further work must separately examine geometry, source spectrum and perceptual behavior before changing any shared rule. Actual field reveal and human listening also need measurement; a detector count alone cannot prove the intended visual lesson.

## Candidate and checks

`src/content/chapters/chapter-4-draft.json` is not imported by the campaign. A clearance-aware route test proves the player can leave the alcove and reach the exit, the monster can reach the exit but cannot enter the alcove, and all five listener bodies/ears fit the final corridor. It also requires `loadChapter(4)` to remain unavailable. This is topology coverage, not an ordinary-input gameplay solution.

Strict typecheck/lint and **175 unit tests / 33 files** pass. The draft needs a useful physical contrast, safe discovery, an ordinary-input no-hunt solution, a meaningful counterfactual, moving-monster/fairness checks and desktop/touch browser coverage before promotion. No new browser, GPU, phone, Colab, human listening or performance result is claimed. The user deferred Sauce reconnect; further 60 fps optimization remains deferred under the standing instruction.

## Evidence and provenance

All five physical runs completed with source/HEAD guards at base commit `028ac5c562d7fde9f7acbb408d97fd90d8250c7e`. Raw reports are retained locally under ignored `artifacts/gameplay/`; hashes make their identity explicit. They are not shipped assets.

| Report filename | SHA-256 |
| --- | --- |
| deep-corner-edge-20261014.json | `df00d48cbd4a8f32611e1b6cbc7b4b280c7b192decdea281dfe421672a763a3c` |
| deep-corner-dogleg-20261014.json | `2c4511921bb693cfeeee64197f23d7a8e653ab812a98c68978dfbafa92674acc` |
| deep-corner-three-bends-20261014.json | `542dffa7f6338390c632eba4bc3cedfc2a94fe2df38df2beb1d8e605ee14ba5b` |
| deep-corner-authored-20261014.json | `95da952d4f2aa7302de9a91a9cfcfa218367df27362be0f3cac612331e146902` |
| deep-corner-authored-sweep-20261014.json | `cd93545e99dc6c6f0802b9d80e55a3d912026d0b0697c79f846373e881288408` |
| deep-corner-hearing-audit-20261014.json | `2efc514f028ceeaef3482e7fc30a00f147bb409580be1f68f5c52ef42039f686` |

Source fingerprints in order: edge `35f4aff743c2a7c929cb30e0b3b7b680623a2f53de6b16612ccdd2cef104b457`; dogleg/three-bends `c6cd63c915d8a18df2b6afcfd7e5d995d6f4d9d4da414fd5ac5f41727d38234c`; authored standard `3ba51b783f187befd5ce0e1ced67ee22d02e6b81409f269bfda0ce0a3b164810`; authored sweep `aaef4f3ed4c6c5c7ec968d8db6b3bdfb04e7125a4682e5418151dde2d0c7d57f`. These reflect successive diagnostic-tool additions. The generator's optional output path was added after the final physical run and reproduced the same draft bytes. Sweep execution took 166,474.3235 ms; this CPU diagnostic duration is not a gameplay frame-rate measurement.

## Enclosure controls — subsequent investigation

The next comparison separates the safe alcove's opening from the final corridor. `corner-enclosures.ts` generates three explicit unshipped candidates: replace the alcove's right wall with six-cell air openings separated by stone bars; remove the final corridor's two horizontal walls; or apply both changes. All three bend walls, source/receiver locations, outer boundary and actual player sources remain fixed. These controls change geometry only. The original draft remains unchanged.

```sh
node --import tsx tools/gameplay/corner-enclosures.ts artifacts/gameplay/new-enclosures
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-bars.json chapter4 standard artifacts/gameplay/new-enclosures/bars.json
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-open-final.json chapter4 standard artifacts/gameplay/new-enclosures/no-corridor.json
node --import tsx tools/gameplay/deep-corner.ts artifacts/gameplay/new-both.json chapter4 standard artifacts/gameplay/new-enclosures/bars-no-corridor.json
```

The runner additionally validates the fixed grid/halo/spawn, hashes candidate file bytes and guards them after each arm, including candidates outside Git. Each layout again receives eight fresh full three-component worlds with unchanged sources and silence controls.

| Change | Deep heard ticks | Sharp heard ticks | Clap heard ticks |
| --- | --- | --- | --- |
| Bars only | 2, 2, 2, 0, 0 | 0, 0, 0, 0, 0 | 8, 8, 7, 7, 5 |
| Remove final corridor only | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 4, 4, 7, 4, 6 |
| Both changes | 3, 2, 1, 1, 0 | 0, 0, 0, 0, 0 | 8, 7, 8, 3, 6 |

Replacing the alcove aperture restores some deep detections; removing the corridor alone does not. Combining both reaches four listener positions. Every layout still detects claps at every position, so none satisfies the intended lesson. Independent replay reproduces all **21,600** saved observations exactly. No source or detector change is justified by these controls alone.

A separate direct-Fourier calculation matches the recorded clap samples (canonicalizing signed zero for JSON) and integrates squared magnitude with trapezoids on a 0.1 Hz grid. The original clap puts **0.0200074%** of its 0–420 Hz source power below 10 Hz. Four- and six-cycle hypothetical bursts reduce that fraction, but were not adopted or propagated. The small source fraction makes leakage alone an uncertain explanation, not a ruled-out mechanism: the room's transfer response also matters. The initial strict sample comparison failed only because JSON represents the final negative zero as zero; the corrected comparison preserves all nonzero values.

All three physical runs completed under commit `956107926163c88b40323e3ce7982419225e7c73`, source fingerprint `54bda4580b7be9e344435c813d5143581699a5238f53495b577734cfea57e7cf`. Local ignored evidence:

| Report | SHA-256 |
| --- | --- |
| artifacts/gameplay/deep-corner-bars-20261014.json | `adff1e52fb71f1bebcb20dfaf8774c3f0ac30073a21b09a65f7f0c6b7baa0ecc` |
| artifacts/gameplay/deep-corner-no-corridor-20261014.json | `37ed58111fc62a016c9f2c5826509d67815e73f41e49f84d92112b11a0897080` |
| artifacts/gameplay/deep-corner-bars-no-corridor-20261014.json | `21c8236be67693908a2eac38ff7b73632fd9ae2062e21153e724ef9dd4f4832d` |

Each report records its candidate path/hash. Generated candidates are not campaign assets. The source-spectrum report and reproduction script are `artifacts/gameplay/clap-spectrum-20261014.json` and `clap-spectrum-analysis-20261014.mjs`; saved-ear replay is `corner-enclosures-audit-20261014.json`. Spectrum report SHA-256: `d1e57128f5c3625ae7eb2a03a1a7149e0c8fcd86d0536773648e66a048634e2c`; replay report: `96f0badcf4314c9457126fa12cbcd4d466847f1477342420c62d042904a6ab5d`. All three variants reproduce byte-for-byte after the generator is updated to create missing parent directories. All remain unqualified diagnostics. Next chapter work must measure a useful spatial/temporal reveal and auditory contrast in actual geometry, then demonstrate ordinary-input play; detecting a low hum alone is insufficient.

## Enclosed expansion controls — after the Bell Room

At base commit `2359600e6d77997acb48b1df532fc522310576f3`, seven more full-field diagnostics test six chamber layouts plus a seven-pitch sweep. Every physical arm finishes with source/HEAD guards intact. All retain the original player sounds, hearing thresholds, material coefficients, cell size, three Float32 components and 840 updates/second. None supports promoting chapter 4.

`corner-chambers.ts` builds the geometry. The large enclosure is 224 by 128 with halo 16, rigid outer walls and one inner moss layer. Three full-height baffles at x=80,112,144 have alternating openings centered at y=88,40,88. The first comparison varies only opening width: 8, 12 or 16 cells. Source and five listening positions match the earlier bare three-bend fixture. The matched control removes the internal baffles while retaining the same outer enclosure. Unlike the earlier authored draft, these rooms have no player alcove or final corridor.

A second eight-cell layout adds two existing moss cells on each face of every solid baffle segment. Its matched control removes these linings together with the internal barriers. The compact pair instead uses 112 by 80 cells, halo 8, baffles at x=40,56,72 and opening centers y=56,24,56. Its source is at (16.5,40.5) cells and receivers at x=88.5, y=24.5,32.5,40.5,48.5,56.5. This changes physical room extent, not cell resolution or device-specific physics. The compact results are separate comparisons, not matched controls for the larger room.

| Layout | Deep heard ticks | Sharp heard ticks | Actual clap heard ticks |
| --- | --- | --- | --- |
| Eight-cell openings | 0,0,1,0,0 | 0,0,0,0,0 | 2,2,4,6,5 |
| Twelve-cell openings | 2,2,2,1,0 | 0,0,0,0,0 | 8,9,8,9,7 |
| Sixteen-cell openings | 2,1,2,2,0 | 0,0,0,0,0 | 9,6,4,6,7 |
| Eight-cell openings, moss faces | 0,0,0,0,0 | 0,0,0,0,0 | 0,0,0,0,0 |
| Compact eight-cell openings | 0,1,0,2,5 | 0,0,0,0,0 | 10,13,12,8,10 |
| Compact with moss faces | 0,0,0,0,0 | 0,0,0,0,0 | 0,2,3,3,3 |

The large eight-cell layout reaches a 19.26 dB normalized deep/sharp transmission advantage at its central receiver, yet the actual clap remains detected. Its seven-pitch sweep has no hum pitch detected at all five receivers: the strongest coverage is 10 Hz, with counts 5,0,4,4,2. The moss-lined large room suppresses both sounds; deep peaks fall to approximately 1.95–2.25e-6, well below the absolute hearing threshold. That is a failed positive control, not a successful sound filter. Shortening the room does not restore the required contrast. All silent controls remain exactly zero.

The production reveal code is unchanged. These recordings do not measure a useful visible reveal, human listening, moving-monster behavior or an ordinary-input chapter solution. The failed layouts remain diagnostic geometry and are not imported by the game. Further work should investigate a physically useful source/enclosure response and actual visual contrast, rather than treating relative transmission or absence of all detections as success. No shared source strength or hearing rule is changed on this evidence.

### Reproduce and audit

Run `node --import tsx tools/gameplay/deep-corner.ts <unused-output.json> <layout> [standard|sweep]`. The new layout names are `chambers8`, `chambers12`, `chambers16`, `chambers8moss`, `chambers8compact` and `chambers8compactmoss`. Each standard run has eight fresh worlds; the sweep has eighteen. Complete geometry arrays and hashes accompany the new records, in addition to source increments, ear samples and observations. As before, finite-field checks occur at the end of each arm, not after every physical update. The initial generator typecheck required an explicit loop-variable annotation; subsequent typecheck and lint pass.

The maintained `node --import tsx tools/perception/corner-audit.ts <unused-audit.json> <report.json> [...]` replays saved ears through production hearing, independently recomputes every 14-sample RMS, checks source hashes/matched pairs and reconstructs each new geometry. It records its own/runtime fingerprints and rejects changes during its run. The final audit reproduces all **59,400 observations and RMS values** from **66 fresh physical worlds** across seven reports. The audit itself performs no new propagation. Five deliberately corrupted copies are rejected: incomplete status, changed ear sample, changed heard decision, changed geometry and changed source hash. Original measurements are preserved.

| Ignored report | SHA-256 |
| --- | --- |
| artifacts/gameplay/deep-chambers8-20261014.json | `5c19bb8b0a5c3154513600e1076d89bab5e905b2938304e260118fae1ed8cd53` |
| artifacts/gameplay/deep-chambers12-20261014.json | `6eec9540398d51b76116b7e6df930d8ef9a0628086f690db92409a1427c524ee` |
| artifacts/gameplay/deep-chambers16-20261014.json | `87e04b68e3e007382ff1ef3e068d4015ab8eeb3023d97c3643efe4f9514d4c16` |
| artifacts/gameplay/deep-chambers8moss-20261014.json | `07e30417de3cee2c11d8f56aefb684d6641a7c27516c5453718b45e9e31bfa28` |
| artifacts/gameplay/deep-chambers8-sweep-20261014.json | `d512255a2061ae77e972498f7451bfb2034f3f4c526aa9b7611df8614a9d2519` |
| artifacts/gameplay/deep-chambers8compact-20261014.json | `960b9a71ca8f51b7c16653c1b50f025f81a939718405f607afb19e33e273f1d6` |
| artifacts/gameplay/deep-chambers8compactmoss-20261014.json | `19bf316dbc30d628543ed168e0e4bd3cc119211de67128daf0e1d0fd23f64109` |
| artifacts/gameplay/deep-chambers-complete-audit-20261014.json | `fac2ce434af7fcd7e1eaa51a4a2e95f1469f5f3d519e58866c3f1f5d3143f148` |
| artifacts/gameplay/corner-audit-negative-20261014.json | `08fd20fd183acd2a4f14cf6c7dae1fddfb32f3030fc0e43efaad463ba03848b3` |

The first three runs share source fingerprint `f2acb6581d47a3fe33cd2ccf365a48d508f2e902eeb7a329886074fffacdf1f7`; moss/sweep use `b2c2e7dc3c4b84e83c708275a5256c3cf769b2026ec3d04643aa982e86618ef8`; the compact pair uses `bfe6ed3e8f16f295d16aeddc7099683de33b8b235d5babd98fc66ba8d8df25d0`. These differences reflect diagnostic-tool additions between completed runs. All share the unchanged production implementation. CPU wall times of 23–144 seconds describe diagnostic execution, not gameplay performance.
