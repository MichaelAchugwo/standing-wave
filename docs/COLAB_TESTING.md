# Colab GPU testing for Standing Wave

Colab is an additional development and verification environment. It lets the
project run a real Linux Chrome browser against a remote NVIDIA GPU while the
Windows OVH development VPS continues to use SwiftShader locally. The game
itself does not require Colab, Google login, a subscription, or a remote GPU.
Its shipped simulation and rendering must run in each player's browser.

This guide explains the setup, what the evidence proves, and how to reproduce
and clean up a run. The executable command sequence and wrapper examples are in
[the Colab runbook](../tools/colab/README.md). The acceptance rules remain in
[VERIFICATION](VERIFICATION.md), with the user's platform requirements in
[REQUIREMENTS](REQUIREMENTS.md). Historical findings and exact accepted run
revisions belong in [PROGRESS](PROGRESS.md); this guide does not supersede them.

## Current status: implemented checks passed; release incomplete

The separate full-size bare-solver preflight also completed all 12 standard trials on G4. Its [performance record](PERFORMANCE_RESULTS.md) preserves timings, source identity, archive verification and runtime cleanup. It is independent of the M0 suite below and passes no additional release gate. Use [`run-preflight.py`](../tools/colab/run-preflight.py) with the [preflight runbook](../tools/colab/README.md#bare-solver-performance-preflight) to reproduce it.

The following is the state of the investigation on **2026-10-11**. Preserve
unsuccessful attempts when recording the final result.

| Observation | Meaning |
| --- | --- |
| Official Colab CLI 0.7.4 installed and authenticated in Ubuntu WSL | The local client can access the user's Colab account. Credentials remain outside the repository. |
| H100 allocation attempts returned HTTP 503 | Those attempts could not allocate the requested runtime. This does not prove permanent unavailability or lack of entitlement. |
| G4 allocated an NVIDIA RTX PRO 6000 Blackwell Server Edition | Remote GPU access was observed, with NVIDIA driver 580.82.07. The actual device identity matters more than the requested accelerator label. |
| Small Torch CUDA Float32 calculation passed | The allocated GPU executed and returned the expected calculation. This alone does not establish WebGPU. |
| Provisioning detected NVIDIA Vulkan 1.4.312 and installed Chrome 155 | The runtime has the components needed to investigate browser GPU execution. Enumeration alone is not a successful draw or compute dispatch. |
| Initial hardware browser attempts reported no WebGPU adapter and a WebGL2 context loss | The first browser results failed despite NVIDIA device enumeration. They must not be counted as hardware passes. |
| At revision `43a4d09`, the M0 browser invocation passed 7/8 tests; the subsequent full-release invocation's browser portion passed 8/8 | This mixed result remains unsuccessful. The successful second browser portion does not erase the first failure, complete M0 acceptance for that run, or establish a full-release pass. |
| With an authenticated Xvfb display, 30 subsequent browser diagnostic trials passed | Each trial used a fresh HOME and browser; NVIDIA identity, numerical results and the diagnostic error/crash assertions passed. These trials support the display setup correction, but do not replace full clean-checkout verification. |
| Clean revision `77d97bc370fd82739ce0737b01f5670e5bf73565`, using the Xvfb runner | M0 passed; full-release verification passed all eight implemented gates and remained incomplete for 21 future gates. Both invocations passed 72 unit tests and all eight browser tests, with zero skips/retries. |
| Final evidence downloaded and verified | Archive SHA-256 and all 55 manifest entries matched; source was clean before and after execution. The task-owned runtime was stopped, and the final account inventory showed zero active assignments. |

The accepted run used Chrome **155.0.8059.39**, Node **24.19.0**, npm **11.17.0**
and NVIDIA driver **580.82.07**. WebGPU identified `nvidia / blackwell` with
`isFallbackAdapter: false`; WebGL2 identified NVIDIA through ANGLE/Vulkan.
Both returned the expected Float32 values. All browser audit arrays were empty,
and every before/after GPU process crash count was zero.

Retained archive: `artifacts/colab/xvfb-hardware-evidence.tar.gz`.
SHA-256: `8cc46f37e05f45760f56631e571b40d6c1a83f9aa7ee1753da9541d824e4b07f`.
Extracted reports: `artifacts/colab/xvfb-hardware/evidence/`.
See [PROGRESS](PROGRESS.md) for the unsuccessful attempts and complete result
record. This establishes current foundation coverage on this allocated VM;
future game gates and physical-device acceptance remain outstanding.

## Where work runs

| Component | Location and responsibility |
| --- | --- |
| Local repository | Source, lockfile, tests and documentation on the Windows development host. |
| Colab CLI | Ubuntu-24.04 under WSL; handles interactive account authentication, runtime allocation, file transfer, execution and release. |
| Remote toolchain | `/content/standing-wave-toolchain` inside the disposable Colab runtime; contains pinned Node/npm, matching private NVIDIA graphics libraries and provisioning evidence. |
| Remote verification checkout | A fresh directory created from an uploaded Git bundle at an explicitly requested full commit SHA. Tests do not use an uncommitted developer checkout. |
| Browser | Installed Google Chrome, launched by Playwright against the project's local static test server. The browser and the NVIDIA GPU run together in Colab. |
| X11 display | An authenticated Xvfb instance supplies a virtual display for each hardware suite. Chrome remains headless, and the tested rendering/compute adapter must still be NVIDIA. |
| Retained evidence | Downloaded to ignored local `artifacts/colab/` before releasing the remote runtime. A concise reviewed result is committed as documentation. |

There is no GPU passthrough from Colab into the Windows VPS. Sending a Python
script through the CLI executes that script remotely; it does not turn local
Chrome or a player's phone into an NVIDIA-backed browser. Remote results also
do not test shipping iPhone Safari, Android drivers, touchscreen hardware or
mobile audio behavior.

The official CLI currently supports Linux/macOS, so the Windows host uses WSL.
Do not replace this with an unrelated package named similarly to Colab.
[Official CLI repository](https://github.com/googlecolab/google-colab-cli)

## Reproduction and runtime lifecycle

### 1. Prepare source and authentication locally

Use the subscribed Google account when signing in. The existing installation
can be checked from PowerShell:

```powershell
wsl -d Ubuntu-24.04 -- /home/michael/.local/bin/colab version
```

In the WSL terminal:

```sh
~/.local/bin/colab --auth oauth2 sessions
~/.local/bin/colab usage
```

If authentication is needed, complete Google's interactive flow yourself.
Enter a returned code only into that login terminal. `colab auth` is a separate
VM-side Google Cloud authentication command; it is not needed for these tests.
Do not paste account tokens, OAuth codes, credential files or session metadata
into the repository, test scripts or reports.

Review and commit the intended changes before preparing a bundle:

```sh
cd '/mnt/d/Standing Wave'
test -z "$(git status --porcelain)"
mkdir -p artifacts/colab
sw_commit=$(git rev-parse HEAD)
git bundle create artifacts/colab/standing-wave.bundle HEAD
```

The bundle carries committed repository history reachable from `HEAD`, not
ignored local test captures or the working tree. Keep it private and inspect
tracked source/history for secrets before transfer. Uploading it avoids giving
the remote VM a GitHub token or access to the developer's Git configuration.

### 2. Try H100 first; use G4 after an unsuccessful H100 attempt

The user explicitly requires **H100 first**, then G4. Use a unique task-owned
session name and record the existing assignment list before allocation.
Neither a paid plan nor an accelerator flag guarantees that hardware is
available at that moment. Read the actual NVIDIA device identity after an
allocation. [Colab resource availability](https://research.google.com/colaboratory/faq.html)

For the short access-only probe:

```sh
~/.local/bin/colab run -s UNIQUE_H100_NAME --gpu H100 --timeout 90 tools/colab/probe.py
~/.local/bin/colab sessions
# If the H100 attempt was unsuccessful and its cleanup is verified:
~/.local/bin/colab run -s UNIQUE_G4_NAME --gpu G4 --timeout 90 tools/colab/probe.py
~/.local/bin/colab sessions
```

`probe.py` installs nothing. It reports selected NVIDIA identity fields, tests
existing Torch CUDA arithmetic, and inventories existing Vulkan/Chrome tools.
`colab run` owns the short job's lifecycle and attempts release afterward;
omit `--keep`. A missing Torch installation or `vulkaninfo` executable is not
evidence that the GPU or Vulkan itself is unsupported.

For complete implemented-suite verification, use the named `colab new` session
workflow in the [runbook](../tools/colab/README.md#complete-implemented-suites-on-colab).
It includes local wrappers, explicit source identity, evidence download and an
EXIT cleanup handler. Do not use an ephemeral `colab run` provisioning job and
expect its files to survive automatic runtime release.

### 3. Provision the test environment

Upload `provision.py` to the task-owned runtime and execute it with its explicit
`--colab` acknowledgement. The current script requires Linux x86_64, root,
an existing `/content`, and exactly NVIDIA driver **580.82.07**. It refuses a
different driver version; adapting that case requires reviewing the matching
archive, checksums and libraries first. These guards reduce accidental use on
the local machine; `--colab` remains an explicit acknowledgement by the caller.

The [provisioner](../tools/colab/provision.py) does the following:

1. Installs generic Vulkan/browser support dependencies, including `xvfb` and
   `xauth`, with
   `apt-get --no-install-recommends`. It first simulates each install and rejects
   planned removals and NVIDIA/CUDA/kernel package changes.
2. Downloads Google Chrome's stable Linux `.deb` from Google's HTTPS host.
   Chrome stable is not version-pinned: record the actual version and package
   SHA-256 from every run instead of assuming future runs use Chrome 155.
3. Downloads Node **24.19.0**, checks its pinned SHA-256, extracts it under the
   private prefix and verifies the bundled npm **11.17.0**.
4. Downloads the exact NVIDIA **580.82.07** archive, verifies its pinned SHA-256,
   and runs only its **`--extract-only`** action. It never executes the contained
   `nvidia-installer`.
5. Copies an explicit graphics-userspace library set into the private prefix,
   creates SONAME aliases from `readelf`, and rewrites the shipped Vulkan ICD
   manifest to point at the private `libEGL_nvidia` implementation.
6. Runs `vulkaninfo --summary`, retains selected device/driver fields, requires
   an NVIDIA device and checks that the installed driver version is unchanged.

No NVIDIA kernel module, firmware, CUDA driver, system graphics library or
system ICD is replaced by the private extraction. There is no reboot step.
NVIDIA documents both the [extract-only behavior](https://download.nvidia.com/XFree86/Linux-x86_64/580.82.07/README/installdriver.html)
and [EGL/GLX Vulkan ICD implementations](https://download.nvidia.com/XFree86/Linux-x86_64/580.82.07/README/installedcomponents.html).

The generated files are:

| File | Contents |
| --- | --- |
| `/content/standing-wave-toolchain/env.json` | `PATH_PREFIX`, `LD_LIBRARY_PATH_PREFIX`, `VK_DRIVER_FILES`, `VK_ICD_FILENAMES` and `CHROME_PATH`; deliberately selected toolchain settings, not an environment dump. |
| `/content/standing-wave-toolchain/provision-report.json` | Verified Node/npm versions, actual Chrome version, archive/package hashes, copied library names and filtered Vulkan device fields. |

The test wrapper prepends the path prefixes and supplies the two ICD variables
to its child process. It does not persist them into the developer's normal
shell or browser profile. Chromium is selected through Playwright's installed
`chrome` channel. Vulkan enumeration is still only a setup check; the browser
tests must perform actual work.

### 4. Run both verification scopes

The [remote runner](../tools/colab/run-tests.py) allocates no runtime and performs
no login. Its caller supplies the uploaded Git bundle, requested full commit,
toolchain environment and owned output directory. It checks out that exact
commit, verifies a clean tree, checks Node/npm, and runs:

```sh
npm ci --no-audit --no-fund
npm run verify -- --milestone=M0
npm run verify
```

The second verifier command is the **full-release ledger**. Running it during
M0 is intentional: future gates must remain visible and incomplete. The remote
runner preserves its original exit code rather than translating missing work
into a release pass.

For hardware verification, each verifier invocation is wrapped in a fresh
authenticated display:

```sh
xvfb-run -a -s '-screen 0 1440x1000x24' npm run verify -- --milestone=M0
xvfb-run -a -s '-screen 0 1440x1000x24' npm run verify
```

`xvfb-run` creates the display and X authentication context for its command;
both `DISPLAY` and `XAUTHORITY` must reach Chrome. Xvfb supplies the virtual
display infrastructure, not a substitute GPU. The existing NVIDIA adapter,
software-rejection and actual-computation assertions remain in force. Chrome
stays headless. No application graphics warm-up, arbitrary sleeps or browser
test retries are added. The final clean run with this correction passed every
implemented check in both invocations; the future release gates remain incomplete.

Each suite gets a separate evidence snapshot. Logs and test reports from the
first scope are retained before the next invocation can overwrite ordinary
latest-report files. The runner uses a fresh HOME, isolated npm configuration
and an allowlist of inherited graphics/runtime variables. Git hooks and global
Git configuration are excluded. It checks source cleanliness again afterward.

Commands have time limits. The runner terminates its own child process groups
after completion or timeout. This process cleanup does **not** release the
Colab VM; runtime release remains the caller's responsibility.

### 5. Download evidence, validate it, then release

Download the archive even when a test fails. Inspect its `evidence/summary.json`
directly, compare its `requested_commit` with the requested full SHA, and
compare the downloaded archive SHA-256 with the runner's printed hash. The
runbook includes a bounded archive-summary reader so validation does not require
extracting an untrusted archive.

CLI 0.7.4 was observed returning shell exit 0 after a remote Python exception.
Therefore CLI completion, a printed traceback, or an outer wrapper's shell
status alone is insufficient. Use the structured runner outcome and retained
verifier reports. Missing evidence fails the workflow.

Stop only the exact session created for this attempt:

```sh
~/.local/bin/colab stop -s EXACT_TASK_OWNED_SESSION
~/.local/bin/colab sessions
~/.local/bin/colab usage
```

Verify that the assignment is absent and pre-existing runtimes remain
untouched. If a command is interrupted or cleanup fails, reconcile the server
assignment list and complete release before another GPU attempt. Preserve
failure evidence first when the runtime remains reachable. Never rely on
closing a terminal or notebook tab to release the resource. These tests may
consume existing compute units; this workflow does not authorize purchases or
subscription changes.

## Browser profiles and startup evidence

The [Playwright configuration](../playwright.config.ts) exposes three explicit
profiles:

| Profile | Purpose and interpretation |
| --- | --- |
| `swiftshader` | Default local software-WebGPU tests. Successful work is CPU execution and does not satisfy hardware performance requirements. |
| `colab-hardware` | Linux Chrome with GPU enabled, ANGLE Vulkan, Vulkan compositing, disabled Vulkan surface creation and experimental WebGPU enabled. Tests require an NVIDIA hardware path. |
| `colab-swiftshader` | A separate Linux software run for diagnosis/comparison. Keep its evidence separate from hardware runs. |

The hardware switches follow [Chromium's headless GPU guidance](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/gpu/using-gpu-hardware-in-headless-chrome.md)
and the [Chrome Colab guide](https://developer.chrome.com/docs/web-platform/webgpu/colab-headless).
The latter's old hardcoded NVIDIA package version is not the installation recipe
for this runtime; the checked-in provisioner matches the actual driver instead.

Colab runs as root. The runner requires explicit `--colab-no-sandbox` to set
`SW_COLAB_NO_SANDBOX=1`; the Playwright configuration restricts this opt-out to
the Linux Colab profiles. Use it only for this isolated runtime and known local
project content. Local desktop browser tests retain the sandbox.

At `43a4d09`, the hardware fixture performs one CDP `SystemInfo.getInfo` request
before creating a test page. It asserts an NVIDIA renderer, excludes recognized
software renderers, and requires a GPU process crash count of zero. After each
test it records another snapshot and checks the same conditions. The
`gpu-startup` attachment contains both snapshots. This is a GPU feature-information
barrier, not a hidden application graphics warm-up or a retry policy.

### Display correction and diagnostic trial boundaries

The corrected diagnostic matrix used an authenticated Xvfb display. Three
configurations each ran five WebGPU and five WebGL2 trials: the baseline CDP
startup barrier, a blank-page screenshot before the test, and headed Chrome.
All **30/30** passed their numerical and NVIDIA identity checks, with no GPU
process crashes or software fallbacks observed by the diagnostic assertions.
The selected full-suite configuration retains the baseline startup barrier
and headless Chrome; neither the blank screenshot nor headed mode is required
by the reproduction workflow.

Every trial created a fresh HOME and browser, but all trials used the **same
allocated Colab VM**. They test fresh browser/user-directory startup under that
environment, not 30 independent VM allocations or a universally cold physical
GPU. They do not establish a failure probability of zero or prove that every
future Colab image will behave identically.

The first matrix omitted `XAUTHORITY`, producing X11 authorization failures.
It is retained under ignored `cold-matrix-first` artifacts and excluded from
acceptance evidence; it is not relabeled as passing. The corrected diagnostic
evidence is identified by SHA-256:

```text
6c3cfc25fb0e97e971c502bfb8e04fce2a4b988b22f6c6fc7261bed5a42395e7
```

The matrix supports the authenticated Xvfb setup. The subsequent clean run at
`77d97bc370fd82739ce0737b01f5670e5bf73565` passed both invocations' implemented
checks. The recorded earlier failures remain separate evidence.

There is one Playwright worker and zero retries. A startup-related failure
remains a failed run until its cause is addressed and a new clean run supplies
evidence. Do not add sleeps, repeated adapter requests, automatic retries or
relaxed hardware assertions merely to obtain a favorable result. Any justified
change must be documented and tested at a new explicit revision.

## What a result proves

| Evidence | Establishes | Does not establish |
| --- | --- | --- |
| `nvidia-smi` device identity | A driver-visible assigned GPU | Successful computation, Vulkan or WebGPU |
| CUDA Float32 readback | The tested CUDA operation executed and returned the expected values | Browser API correctness or browser acceleration |
| NVIDIA `vulkaninfo` output | Vulkan loader/driver enumeration works in that child environment | Shader execution, Chrome compatibility or presentation |
| WebGPU adapter creation | An adapter is exposed to the page | Successful dispatch, numerical accuracy or hardware performance |
| M0 WebGPU test | Real Float32 WGSL dispatch/readback with expected values; hardware profile also verifies NVIDIA/non-fallback identity | A physics solver, CPU/GPU solver parity, complete game rendering or 60 fps |
| M0 WebGL2 test | Float framebuffer support, actual shader draw, completion and numerical readback | The future fallback solver or complete phone gameplay |
| Phone viewport/touch emulation | Tested layout, target size, text scaling and entry-screen interactions | Physical Android/iPhone performance, Safari behavior or complete touch controls |

Both browser numerical probes compute `x * 0.5 + 0.125` on
`[-1.5, 0.25, 2, 4.5]` and expect `[-0.625, 0.25, 1.125, 2.375]`. The hardware
WebGPU test additionally rejects a software classification or fallback adapter
and requires NVIDIA identity. Browser audits require no console/page errors,
cross-origin runtime requests or failed asset requests in the exercised cases.

## Read the runner outcome without inflating its scope

The runner keeps two different conclusions in `evidence/summary.json`:

- **`implemented_checks_passed`** is true only when the M0 scope passed and the
  release invocation either passed or was incomplete solely because future
  gates remain unimplemented. An implemented test failure cannot qualify.
- **`complete_release_passed`** additionally requires the full-release scope to
  pass. It remains false while required future work or acceptance evidence is
  missing, even if the runner exits 0 for all currently implemented checks.

Each scope records its `status`, original `verifier_exit_code`, gate counts,
failed gates and problems. The runner validates report schema, requested
commit, clean-checkout identity, required-gate outcomes and acceptance flags.
An unexpected verifier exit code, missing report, source mutation, timeout or
contradictory result is a failure.

The current game is at **M0 foundations**. Its release manifest has 29 gates;
the M0 scope requires F1–F6, U1 and U2. The remaining 21 future gates are not
implemented. Full-suite execution means running every **currently implemented**
check and reporting that unfinished ledger honestly. It does not mean the
planned physics, audio, AI, campaign, replay or performance gates have run.

## Phone and target-PC acceptance remain mandatory

The user requires full PC and phone gameplay, including current midrange
Android Chrome and iPhone Safari. Colab has no exemption from these accepted
requirements:

- All seven gameplay input groups and all nine chapters must work on phones.
  Current M0 touch tests cover the entry screen only.
- Representative physical Android and iPhone models must be named and tested
  with real browser/OS versions, audio gestures and interruption recovery,
  background pause/resume, orientation changes and complete playthroughs.
- The same per-level physics, timestep, sources and gameplay must run on PC and
  phones. Rendering resolution/effects may adapt; a coarser simulation or
  shortened phone campaign is not allowed.
- The 60 fps target remains, with the existing p95 frame-time threshold of
  16.7 ms. Declared benchmarks require 10 seconds of warm-up, 60 seconds of
  measurement and three runs. They must preserve the simulation rate.
- Iris Xe/M1-class PC evidence and the PC 1080p performance requirement remain
  separate from a powerful Colab server GPU's measurements.

Playwright's mobile emulation cannot satisfy T2. Desktop WebKit is also not
shipping iPhone Safari. See [the verification contract](VERIFICATION.md) for
the exact required evidence and gate status rules.

## Evidence files and handling

The downloaded archive contains `evidence/summary.json`, command logs and
metadata, separate `m0/` and `release/` snapshots, verifier reports, unit and
Playwright reports, and captured screenshots/failure traces where generated.
Its `manifest.json` records the size and SHA-256 of each other evidence file;
the archive itself has a separately printed SHA-256. The manifest does not
contain a self-hash. Missing artifacts must remain visible rather than being
replaced with a previous run's files.

Raw reports, traces, screenshots, bundles, temporary wrappers and provisioning
outputs belong in ignored local artifact directories. They may contain
development source or machine-specific details and should be reviewed before
sharing. Do not commit OAuth state, account balances, runtime/session dumps,
proxy URLs, access tokens, inherited environment dumps or generated media.
Tests need neither Google Drive mounting nor GitHub credentials in the VM.
Pass the ephemeral `XAUTHORITY` file path to the test process as required, but
do not archive or commit its authentication cookie file.

A final committed summary should name the tested revision, environment and
browser profile; list both scope outcomes; identify actual GPU/browser/driver
versions; explain preserved failures and fixes; point to local evidence; and
record verified cleanup. Keep pending claims pending until the retained
evidence supports them.

## Troubleshooting order

1. **Allocation failure:** record the accelerator and service error, inspect
   assignments, and distinguish temporary capacity failure from an actual
   account-entitlement diagnosis. Follow H100-first ordering and cleanup.
2. **Provisioning rejection:** check the observed driver and platform. Do not
   bypass the exact-version guard or install a different kernel driver to make
   the script proceed.
3. **No NVIDIA Vulkan device:** inspect the private ICD path, child library
   search path, exact-version files and dependencies. A missing utility and a
   failing Vulkan driver are different outcomes.
4. **Adapter missing or context lost:** retain browser stderr, capability
   attachments and startup/crash snapshots. NVIDIA enumeration is insufficient.
   Diagnose library loading, initialization and device errors before changing
   flags or source. In the hardware workflow, also check that authenticated
   Xvfb is running and both `DISPLAY` and `XAUTHORITY` are preserved; the earlier
   unauthenticated matrix failed before it could establish browser capability.
5. **Later invocation succeeds:** retain both results. Fix and reverify any
   startup reliability issue; do not discard the earlier failure or merge the
   most favorable individual outcomes into a fictional passing run.
6. **CLI status disagrees with remote results:** use the runner summary and
   verifier artifacts, not the outer CLI exit code. Missing evidence is failure.
7. **Interrupted test or download:** inspect assignments, retrieve available
   evidence, stop the exact owned runtime and verify server state. Preserve
   unrelated sessions.

The final clean run passed the implemented checks with the authenticated virtual
display. Hardware capability, scoped foundation verification, complete release
acceptance and physical-phone readiness continue to be reported separately.
