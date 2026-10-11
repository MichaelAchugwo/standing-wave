# Standing Wave progress

## 2026-10-11 — Implementation planning

**Request:** think deeply and make an implementation plan for the supplied brief.

**Completed preparation:**

- Read the full attachment and inspected `D:\Standing Wave`.
- Confirmed the workspace was empty and was not a Git repository. No workspace or drive-root AGENTS.md was found at the inspected paths.
- Copied the complete attachment verbatim to `docs/SPEC.md`.
- Created the checkbox implementation plan, proposed decision record and this progress log.
- Independently reviewed numerical feasibility, browser/audio architecture and requirement/test consistency.
- Consulted primary technical specifications and official browser/hosting documentation; links are recorded next to the relevant decisions.
- Identified early proof points: CPU gates, independent GPU parity, the complete maximum-domain performance path, deterministic sensor delivery, and useful field-derived stereo.

**Verification performed:**

- Original attachment and SPEC.md SHA-256 both equal `5B92A58EAB84983FF3A7CB60A2281A32379F0495AA9D2857F5FC82BE60C91DBA`.
- Numerical values are planning calculations, not simulation measurements.
- Independent review confirmed grid/CFL/ear-delay/workload arithmetic. Review corrections preserved required items, included auxiliary state in source attribution, rejected benchmark passes from slowed simulation, and kept unheard-player fairness unresolved separately from finite frozen tests.
- No runtime code exists; no installation, build, physics test, browser playtest, GPU benchmark or `npm run verify` has been run.
- No milestone is complete. No Git commit or remote push was made because repository initialization is planned work, not part of this planning-only request.

**Known issues / unresolved decisions:**

- Cumulative milestone verification needs an explicit interpretation of the brief's all-gates requirement before M0 can be declared complete.
- Exact source colors require provenance state beyond one stored scalar; the proposed decomposition must be accepted and benchmarked.
- The finale's no-hunt solution and the frozen-player gate need the recorded contract resolutions before their dependent implementation.
- Field speed versus literal player outrunning remains a design tension.
- Offline reload cannot be guaranteed when persistent storage is denied; active-session play still must work.
- No hardware capability, Safari coverage, target GPU performance or audio quality has been established.
- Full CPU campaign/bot verification may be expensive; M1 includes throughput measurement before scheduling claims.

**Next step, if implementation is requested:** read all four documents, resolve the M0 verification contract, and begin M0.1–M0.3. Preserve the mandatory stops after M3 and M5. Do not interpret this progress entry as permission to begin implementation.

## 2026-10-11 — Private repository setup

**Request:** initialize the project and create a private GitHub repository.

**Completed:**

- Initialized local Git on `main`.
- Created [MichaelAchugwo/standing-wave](https://github.com/MichaelAchugwo/standing-wave) and confirmed GitHub reports `PRIVATE`.
- Configured `origin` with the repository's credential-free HTTPS URL.
- Set repository-local author identity from the authenticated GitHub profile, using its GitHub noreply email.
- Added README, ignore rules and line-ending attributes that preserve the supplied specification verbatim.
- Marked only M0.2 complete; application code, tooling, tests and all milestone acceptance remain outstanding.

**Checks:** reviewed the planned tracked files for credential/confidential-content indicators; no findings. Initial commit and remote synchronization are verified as the final steps of this setup task. No application tests exist yet.

**Next:** resolve M0.1's verification contract and implement M0.3 onward when development is requested. Keep the review stops after M3 and M5.

## 2026-10-11 — Live graphics capability verification

**Request:** verify hardware-accelerated WebGPU in the current development environment.

**Result:** hardware-accelerated WebGPU is unavailable in this environment under the tested default Chrome configuration.

- Tested installed Chrome 154.0.8037.99 in both normal and headless mode with isolated temporary profiles and a loopback HTTP diagnostic page. Neither run used GPU-enabling, blocklist-bypass or software-renderer override flags.
- Both runs reported a secure context and an exposed `navigator.gpu` API, but `navigator.gpu.requestAdapter()` returned `null`.
- Chrome graphics diagnostics reported `webgpu: unavailable_software`, with Microsoft Basic Render Driver as the detected rendering device.
- The planned four-value WebGPU compute/readback test could not run because no adapter was available. It is **environment unavailable**, not passed.
- WebGL2 context creation and `EXT_color_buffer_float` succeeded, but the renderer was ANGLE over Microsoft Basic Render Driver (D3D11), a software path. This does not establish fallback solver correctness or target performance.
- Independent Windows inventory identified an OpenStack virtual machine with basic/remote display adapters and no exposed Intel, AMD or NVIDIA GPU.
- Raw local diagnostics and the temporary probe script are under ignored `artifacts/hardware-probe/`; they are not committed. The initial diagnostic launcher was adjusted for Chrome's relaunch behavior before the two successful capability runs.

**Implication:** tooling, CPU physics and available software-rendered browser tests can proceed here. Hardware WebGPU validation and the target frame-rate gate require a GPU-backed environment. This check does not complete M0.5 or any physics, GPU parity or performance gate.

## 2026-10-11 — SwiftShader WebGPU experiment

**Request:** try the proposed software WebGPU configuration on the existing OVH VPS.

**Result:** WebGPU adapter creation, device creation and a basic compute/readback test passed through SwiftShader in both normal and headless Chrome 154.0.8037.99.

- Launched fresh temporary profiles against a loopback HTTP diagnostic page with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader`; headless mode additionally used `--headless=new`.
- Both adapters reported vendor `google`, architecture `swiftshader`, and `isFallbackAdapter: true`.
- The four-element unsigned integer WGSL operation `x * 3 + 1` returned the expected `[4, 7, 10, 13]`. Both runs had a null validation error and an empty uncaptured-error list.
- Chrome's graphics feature summary still reported `webgpu: unavailable_software`. The actual adapter and compute result establish that the explicit software path works despite that general status.
- Reports are saved locally at `artifacts/hardware-probe/swiftshader-headless-report.json` and `artifacts/hardware-probe/swiftshader-headed-report.json`. These and the temporary diagnostic script remain ignored by Git.
- Normal browser settings and system drivers were unchanged. The isolated browser sessions were closed after testing.

**Implication:** software WebGPU execution is available for functional development here. This small integer compute check does not establish float-field solver correctness, render correctness, CPU/GPU parity, hardware acceleration or 60 fps performance. Hardware gates still require a GPU-backed environment. No milestone acceptance was marked complete.

## 2026-10-11 — Implementation begins; full PC and phone requirement

**Authorization:** implement the plan using SwiftShader for testing. During this work the user required full phone gameplay and selected current midrange Android Chrome/iPhone Safari as the mobile baseline. REQUIREMENTS.md records these changes without changing SPEC.md's original bytes. PLAN now makes touch mandatory by M3 and actual phone release evidence mandatory by M7.

**M0.1:** implemented a 29-gate manifest with preserved thresholds, evidence validation, prerequisites, eight M0 checks and 21 later gates. Scoped verification is explicit; the default release command cannot pass missing features. Software evidence cannot become a target-hardware pass. Contract unit tests challenge invalid measurements, missing coverage and emulated phone evidence; those synthetic tests do not implement physics/gameplay gates.

**Implementation validation so far:** local lint, typecheck, production build, 72 unit tests and eight browser tests pass. WebGPU Float32 compute and WebGL2 Float32 drawing return the expected values. The complete static artifact is 16,695 bytes. The first Playwright run failed its forced WebGPU case because of Playwright's automatic ANGLE flag; removing only that argument restored SwiftShader adapter discovery with the sandbox enabled. A one-line type-import lint issue was also corrected. Failed attempts are not counted as passes.

**Scope:** this is an entry/capability screen and deterministic/tooling foundation, not a playable room. CPU physics, GPU solver parity, field rendering/audio, gameplay, monster and chapters are still unimplemented. Touch tests exercise the foundation screen in Chrome emulation, not real mobile Safari or Android hardware. No Colab runtime or target GPU was used. Clean-checkout validation and task commit identifiers will be recorded below when complete.

### M0 completed implementation and clean-checkout evidence

**Implemented tasks:**

- M0.3: pinned the compatible strict TypeScript/Vite/Vitest/ESLint/Playwright toolchain and lockfile. No runtime library dependencies.
- M0.4–M0.5: procedural entry screen, real Float32 graphics probes, fallback/forced/unsupported behavior, relative static assets and nested hosting.
- M0.6: integer clock, resumable seeded RNG, canonical hashes, strict command/replay/level/material schemas and a built, audited player-text catalog. Seven semantic inputs accommodate both PC and touch; hold/release/cancel prevents accidental throws.
- M0.7: actual command and per-test evidence feed eight foundation gates. The full ledger has 29 gates, including mandatory touch gameplay and physical phone release evidence. The runner rejects stale reports, missing fallback coverage, browser retries/skips, missing audit attachments and source changes during verification.
- M0.8: documented run/deploy/clean-checkout workflows, current browser/device coverage and credits. Reviewed PC and phone screenshots. Enlarged phone text uses relative font sizes; a 200% test checks computed font size, actual text bounds, touch retry and reload recovery.

**Verified code revision:** `0132c71da9d95aff31d6082379d982bcbcbc8718` in the separate local clone `artifacts/clean-checkout-m0-31b68b3/` (directory retains its original creation name; checked-out revision is `0132c71`).

| Check | Actual result |
| --- | --- |
| `npm ci` | Installed 136 packages; npm audit reported 0 vulnerabilities. |
| `npm run verify -- --milestone=M0` | Exit 0; clean checkout; 8 M0 gates passed, 21 future gates not implemented. |
| ESLint / strict TypeScript / build | Passed. |
| Vitest | 72 passed, 0 failed, 0 skipped. |
| Playwright | 8 passed, 0 failed, 0 skipped, 0 retries; Chrome 154.0.8037.99. |
| WebGPU / WebGL2 | Actual Float32 compute/draw readback passed through software adapters; no hardware claim. |
| Runtime console/network | 0 console/page errors, 0 cross-origin requests, 0 failed asset requests in the tested cases. |
| Complete `dist/` | 16,802 bytes; relative static assets; no gameplay/audio assets yet. |
| Phone emulation | Portrait/landscape and 200% text passed; minimum tested button dimension 51 CSS px, no horizontal overflow; touch retry and reload passed. |
| Default `npm run verify` | Exit 1, intentionally incomplete for the same 21 missing future gates; all implemented checks passed again. |
| SPEC provenance / credential scan | Original SHA-256 unchanged; tracked-file credential pattern scan found no matches. |

The initial clean run at `31b68b3` passed before the text-scaling improvement; the final clean run above covers that correction. Local report copies are `artifacts/m0-clean-report.json` and `artifacts/release-incomplete-report.json`. Detailed command logs, fixture/source hashes, browser and unit reports, and bundle inventory are in the clean clone's ignored `artifacts/verification/` run directories. Captures are under ignored `docs/shots/m0-threshold.png` and `docs/shots/m0-phone.png`; they are not Git assets.

**Task commits:** `141211b` contract/phone scope; `200ab74` toolchain; `2fa1958` graphics probes; `01fc995` deterministic foundations; `877d530` responsive screen/browser checks; `c3946cc` verifier/audits; `31b68b3` workflow/credits; `0132c71` enlarged phone text/reentry. This final progress update changes documentation only, not the executable inputs tested above.

**What the player can do:** open the entry screen, check graphics support, retry using mouse/keyboard/touch, and receive an accurate unsupported or potentially-slow message. There is no gameplay button or simulated room yet.

**Known gaps:** physical iPhone/Android, Firefox/Edge/Safari and target-hardware performance are unverified. Full touch controls, mobile audio/lifecycle, offline caching and every physics/gameplay gate remain required work. Colab is researched only; no account or runtime is connected. Source attribution, sound-speed/product tension and the later fairness/finale contracts remain visible in PLAN/DECISIONS.

**Next authorized step:** M1.1, derive the CPU update/energy and freeze analytical fixture measurements before implementing/tuning the CPU solver. Do not begin gameplay before all P1–P6 gates pass. Preserve M3 and M5 user review stops, and the new full-phone requirements throughout.

## 2026-10-11 — Colab CLI installation and live GPU access

The user authorized installation, interactive Google login and H100/G4 access tests, and then specified H100 first for future attempts. Installed official `google-colab-cli==0.7.4` using uv in the existing Ubuntu-24.04 WSL distribution with Python 3.12.3. `colab version` confirmed 0.7.4. Google login was completed by the user in a separate terminal; authentication and runtime metadata remain in the Linux user's home, outside this repository.

Added `tools/colab/probe.py`, a bounded, dependency-free access probe using an existing Torch installation where available. It queries selected NVIDIA identity fields and runs actual Float32 arithmetic on `cuda:0`, with readback of `[-0.625, 0.25, 1.125, 2.375]`. It also inventories existing Vulkan/Chrome support without installing anything. Missing tools and failed calculations never become passes. A local negative-path run returned exit 2 as intended, and a separate agent reviewed the script before allocation.

| Attempt | Observed result |
| --- | --- |
| H100, attempted first | Allocation failed with HTTP 503 Service Unavailable before the script ran. Server assignments afterward matched the pre-test state. This does not establish permanent unavailability or lack of entitlement. |
| G4 | Allocated NVIDIA RTX PRO 6000 Blackwell Server Edition; driver 580.82.07; reported memory 97,887 MiB. |
| G4 CUDA operation | Passed through Torch 2.11.0+cu130 / CUDA 13.0, with exact expected four-value readback; probe exit 0. |
| Remote browser/Vulkan inventory | No Chrome executable in the queried PATH names, no `vulkaninfo`, and no ICD JSON files under `/usr/share/vulkan/icd.d`. These observations do not prove Vulkan is unsupported. WebGPU was not tested. |
| Runtime cleanup | `colab run` omitted `--keep` and reported termination. A fresh server assignment listing confirmed only the unchanged pre-existing runtime remained. No user runtime was stopped. |

The script execution limit was 90 seconds, with shorter subprocess bounds. No dependency or driver installation was made in the remote runtime. No compute was purchased or subscription changed; a short allocated runtime can consume existing compute units. Account balances, credentials, session identifiers and proxy details are not committed. Reproduction commands and the H100-first preference are in `tools/colab/README.md`.

This proves remote G4 GPU access and a small CUDA calculation only. It does not change the M0 game evidence, satisfy any later solver/graphics gate, or prove phone performance. Remote Chrome/Vulkan setup and a real WGSL dispatch remain necessary before claiming hardware WebGPU. The next game implementation step remains M1.1.
