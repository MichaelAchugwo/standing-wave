# Sauce Labs real-phone testing

**Latest allocation status, October 15:** authentication still works, but a fresh Android room request is rejected for zero public-device concurrency. The subsequent latest-100 audit finds 54 matching ended jobs and none active. No iPhone retry or account/subscription change was made. Current display changes therefore await fresh phone verification; earlier successes remain valid only for their recorded builds. See [display evidence](../../docs/REVEAL_EXPOSURE.md).

## Quick connect on this PC

Double-click **Standing Wave - Connect Sauce Labs** on the desktop. Click **Open Sauce account settings**, copy the username and access key from **Account > User Settings**, paste them into the window and click **Connect**. Europe (`eu-central-1`) is already selected for this account. The key is masked and cleared from the textbox when the check starts. Wait for the green **Connected** message, then tell Codex **Connected**. Closing without connecting leaves the existing account files alone.

To recreate the shortcut and open the window:

```powershell
pwsh -NoProfile -File tools/sauce/install-connect-shortcut.ps1 -Open
```

The shortcut contains only the PowerShell executable and script path. It opens a native Windows form without a console, keeps the account check off the UI thread, disables repeat submissions while pending, and permits retry after a sanitized failure. After the small-field report on October 15, the window now uses a resizable, scrollable single column with 24-pixel text, full-width input boxes at least 52 pixels tall, and large Connect/Close buttons. It honors Windows DPI awareness, allows maximizing, and scrolls the connection result into view. Blank-form captures were inspected at 500- and 740-pixel client widths; the fields measure 384 and 624 pixels wide on this host. The earlier fixed 500 by 440 layout is superseded. The old terminal helper remains available and now also defaults to Europe.

The shared helper `account.psm1` makes a read-only inventory request with a 45-second timeout and no redirects. It validates the account before saving, confirms a fresh Windows DPAPI encryption/decryption round trip, then replaces the private credential/profile files. It never tries to decrypt the old broken credential during setup. It does not allocate a phone or tunnel. Failed authentication/network requests leave the old files untouched. A later Windows save failure reports failure and requires retry; the two files are not a cross-file atomic transaction.

Offline verification: `pwsh -NoProfile -File tools/sauce/account.tests.ps1` uses synthetic credentials and mocked HTTP in a disposable OS temporary directory. It checks input/region validation, the exact request contract, real DPAPI round trip, encrypted-at-rest output, sanitized request failures, old-file preservation, save failures and temporary-file cleanup. `pwsh -NoProfile -STA -File tools/sauce/connect-window.ps1 -CheckLayout` checks a blank form, both window widths, nonoverlapping bounds, minimum field/font sizes, scrolling and visible connection results, masked/cleared key input, blank-input rejection and asynchronous recovery from an invalid synthetic username. Neither test reads the saved real credential or contacts Sauce. Only this blank test form is captured for layout inspection; the real input window is not captured.

Official guidance checked October 14: [API authentication](https://docs.saucelabs.com/dev/api/) and [username/access-key settings](https://docs.saucelabs.com/dev/test-configuration-options/index.html). The user reconnected on October 15; authenticated inventory and current-build phone control runs now succeed. See the current results below.


The default automated workflow transfers the verified standalone benchmark directly to a physical phone's browser through authenticated WebDriver. It does not publish a website or deploy the repository. An optional private Sauce Connect tunnel supports manual browser testing, subject to Sauce's account-level public-device permission and waiver. Benchmark definitions, durations and interpretation are in [PERFORMANCE_PREFLIGHT.md](../../docs/PERFORMANCE_PREFLIGHT.md). Device selection and provider limitations are in [REAL_DEVICE_TESTING.md](../../docs/REAL_DEVICE_TESTING.md).

For automated testing, complete account connection, build the benchmark, then use the automated helper below. Sauce Connect, the certificate, hosts entry and local server are **optional**, required only for `--delivery=tunnel` or manual tunnel testing. Direct delivery was first verified locally in a real HTTPS context with SwiftShader; actual phone outcomes are recorded separately.

Setup checked **2026-10-11**: the selected account region is `eu-central-1`; tunnel readiness returned HTTP 200, the HTTPS build manifest was retrieved through the restricted local proxy with an explicit trusted certificate, and a CONNECT request to port 8032 was rejected with HTTP 403. These checks establish connectivity and the local port restriction. They do not establish a phone adapter, measured phone performance, or full-game acceptance. Dated phone outcomes belong in [PROGRESS.md](../../docs/PROGRESS.md).

Direct WebDriver delivery subsequently completed a sustained Galaxy S23 FE run; the three-component solver was over budget. See [PERFORMANCE_RESULTS.md](../../docs/PERFORMANCE_RESULTS.md) for all timings and failures. The manifest comparison canonicalizes JSON object keys because WebDriver can reorder them; array order, values and digests must still match. Cleanup success and `completed` status establish delivery/measurement completion, not a budget or full-game pass. Inspect CPU validation, every trial, actual adapter identity and `bareBudgetMet` separately.

If the local process is interrupted before it saves a report, reconcile the exact test by name, creation time and device through Sauce's [real-device job API](https://docs.saucelabs.com/dev/api/rdc/) before allocating another phone. Retain a sanitized failure record. Do not stop unrelated jobs or infer cleanup merely because the local process disappeared. An idle Appium timeout is a setup/transport failure, not a GPU result.

## Optional tunnel files and network boundaries

| File | Purpose |
| --- | --- |
| `connect-account.ps1` | Interactive hidden-key prompt, authenticated read-only inventory check, Windows DPAPI credential storage. |
| `serve.mjs` | Validates and freezes the benchmark build, serves HTTPS on loopback, and provides an exact-destination CONNECT proxy. |
| `start-tunnel.ps1` | Loads the local credential, starts Sauce Connect with restricted routing, and removes credential environment variables on exit. |
| `run-phone.ps1` / `run-phone.mjs` | Automated physical-phone runner; see its status and commands below. |

The request path is:

```text
Physical phone browser on Sauce Labs
  → private Sauce Connect tunnel, standing-wave-preflight
  → local CONNECT proxy, 127.0.0.1:8033
  → HTTPS benchmark server, 127.0.0.1:8443
```

Only `benchmark.standing-wave.test` is selected for tunneling and TLS re-signing. The local proxy accepts exactly `CONNECT benchmark.standing-wave.test:8443` and connects to the fixed loopback port 8443. Other CONNECT destinations and ordinary HTTP proxy requests are denied. The HTTPS server accepts only GET/HEAD for the expected Host header and files in its frozen verified-build map. It does not serve the working tree, private directory or arbitrary paths. The Sauce readiness API separately listens on `127.0.0.1:8032`.

**Keep `--proxy-localhost allow` with the configured upstream proxy. Do not change it to `direct`.** `direct` bypasses the upstream restriction for localhost. Domain allowlists alone do not restrict ports; the exact-destination proxy prevents the custom loopback hostname from exposing another local service. These modes are defined in the [Sauce Connect CLI](https://docs.saucelabs.com/dev/cli/sauce-connect-5/run/); Sauce's [forwarder source](https://github.com/saucelabs/forwarder/blob/main/http_proxy.go) matches domain rules using the request hostname.

## Prerequisites and local private files

Run commands from the repository root in **PowerShell 7 (`pwsh`) on Windows**. The automated wrapper uses modern .NET process argument/environment APIs and is not a Windows PowerShell 5.1 script. Use the repository's Node **24.19.x**, npm **11.17.x**, and lockfile. `node`, `npm`, `openssl` and `curl.exe` must be discoverable in the shell where their commands run. OpenSSL is needed only to create/renew the local certificate. This host currently has Node under `C:\Program Files\nodejs` and OpenSSL under the installed Git tools; a newly opened shell must have the corresponding executable directories on PATH. Do not assume an executable found in an earlier shell is available in a background process.

```powershell
Get-Command pwsh, node, npm, openssl, curl.exe
node --version
npm --version
openssl version
```

Private files live under `%LOCALAPPDATA%\StandingWave\SauceLabs`, outside Git:

| Path relative to that directory | Contents |
| --- | --- |
| `credential.clixml` | Username and a Windows DPAPI-encrypted access key, bound to the creating Windows user/machine. |
| `profile.json` | Selected API region and connection timestamp. |
| `benchmark.key` / `benchmark.pem` | Private TLS key and short-lived local certificate. |
| `tools\sauce-connect.exe` | Pinned Sauce Connect executable. |

Do not copy the credential to another machine or print/decrypt it for diagnostics. Reconnect interactively on the destination instead. Windows DPAPI storage is not a portable credential format.

## One-time setup or certificate renewal

Skip already completed steps on this host. Stop the owned server/tunnel before replacing its executable or certificate.

### Install the pinned Sauce Connect binary

The tested Windows x86_64 version is **5.5.3**. Its ZIP SHA-256 is:

```text
86b58a2ff46fe709ea1953f7ceca2d451744b723cf0d7eb92d323042290de88c
```

The URL and digest come from Sauce's [download table](https://docs.saucelabs.com/secure-connections/sauce-connect-5/installation/) and [5.5.3 checksum manifest](https://saucelabs.com/downloads/sauce-connect/5.5.3/checksums). Keep this version explicit when reproducing the run:

```powershell
$saucePrivateDir = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
$sauceToolDir = Join-Path $saucePrivateDir 'tools'
$sauceZip = Join-Path $saucePrivateDir 'sauce-connect-5.5.3_windows.x86_64.zip'
$null = New-Item -ItemType Directory -Path $sauceToolDir -Force
Invoke-WebRequest -Uri 'https://saucelabs.com/downloads/sauce-connect/5.5.3/sauce-connect-5.5.3_windows.x86_64.zip' -OutFile $sauceZip -TimeoutSec 120
if ((Get-FileHash -LiteralPath $sauceZip -Algorithm SHA256).Hash.ToLowerInvariant() -ne '86b58a2ff46fe709ea1953f7ceca2d451744b723cf0d7eb92d323042290de88c') {
    throw 'Sauce Connect ZIP checksum mismatch.'
}
Expand-Archive -LiteralPath $sauceZip -DestinationPath $sauceToolDir -Force
& (Join-Path $sauceToolDir 'sauce-connect.exe') version
```

Use `sauce-connect.exe` explicitly. Windows already has an unrelated `sc` command; this workflow does not redefine it. See [Sauce's Windows installation guide](https://docs.saucelabs.com/secure-connections/sauce-connect-5/installation/windows/).

### Local hostname and certificate

The host's Windows hosts file, `%SystemRoot%\System32\drivers\etc\hosts`, needs this one entry, added with an elevated editor while preserving existing entries:

```text
127.0.0.1 benchmark.standing-wave.test
```

Use the custom hostname on the phone. Phone localhost refers to the phone itself; Sauce documents the [custom-hostname workaround for physical devices](https://docs.saucelabs.com/secure-connections/sauce-connect-5/guides/localhost-proxying/).

Create a seven-day self-signed certificate containing the hostname as a DNS subject alternative name. This command creates a new unencrypted server key for unattended local serving; keep both files in the private directory. Run it only when initially provisioning or deliberately renewing the stopped service:

```powershell
$saucePrivateDir = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
$null = New-Item -ItemType Directory -Path $saucePrivateDir -Force
openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 7 `
  -keyout (Join-Path $saucePrivateDir 'benchmark.key') `
  -out (Join-Path $saucePrivateDir 'benchmark.pem') `
  -subj '/CN=benchmark.standing-wave.test' `
  -addext 'subjectAltName=DNS:benchmark.standing-wave.test'
if ($LASTEXITCODE -ne 0) { throw 'Certificate creation failed.' }
```

The certificate is supplied to Sauce Connect's `--cacert-file`, which adds trust to that client alongside its normal roots. **Do not install it in the operating system's trust store.** Sauce Connect re-signs the selected origin for the cloud browser. Verify secure context inside the actual phone page; a healthy tunnel or clicking past a certificate warning is not sufficient WebGPU evidence. Renew expired certificates and restart both local processes.

### Connect the account interactively

```powershell
& .\tools\sauce\connect-account.ps1
```

Find the username and access key in Sauce's account settings. Enter the key only into the hidden prompt. Choose the region shown by the dashboard; this account uses **`eu-central-1`**, which is now the default in both helpers. The helper sends an authenticated GET to the inventory endpoint before saving. It does not create a phone session.

The API region is `eu-central-1`; Sauce Connect's corresponding CLI region is `eu-central`. The tunnel helper performs this conversion. API and WebDriver traffic must use the same account region. See [data-center endpoints](https://docs.saucelabs.com/basics/data-center-endpoints/).

## Build, serve and connect

Build the standalone page with the installed pinned dependencies:

```powershell
npm run bench:build
```

This produces `artifacts/perf-preflight/dist/`, including `build-info.json`. The manifest records source and output fingerprints. The server refuses a stale/modified build and freezes verified bytes at startup. Rebuild and restart the server after changing the benchmark or Git HEAD; editing files while it runs does not update its frozen page.

In one terminal, start the HTTPS server and exact-port proxy:

```powershell
$env:SW_SAUCE_PRIVATE_DIR = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
node .\tools\sauce\serve.mjs
```

In a second terminal, start the private tunnel:

```powershell
& .\tools\sauce\start-tunnel.ps1
```

The access key is passed through the child process environment, never as a command argument. HTTP logging is disabled. Do not enable verbose/header logging or dump child-process environments while credentials are loaded. The helper removes its credential environment variables in `finally`.

Check readiness locally; a quiet terminal is expected at the configured error-only log level:

```powershell
curl.exe --silent --show-error --max-time 10 --output NUL --write-out '%{http_code}' 'http://127.0.0.1:8032/readyz'
```

Wait for HTTP **200** before allocating a phone. HTTP 503 means the tunnel is not ready. This is the documented [readiness endpoint](https://docs.saucelabs.com/secure-connections/sauce-connect-5/guides/readiness-checks/).

A local transport check through the exact same upstream proxy, with explicit certificate verification, is:

```powershell
$saucePrivateDir = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
curl.exe --silent --show-error --fail --max-time 15 --noproxy '' `
  --proxy 'http://127.0.0.1:8033' --cacert (Join-Path $saucePrivateDir 'benchmark.pem') `
  'https://benchmark.standing-wave.test:8443/build-info.json'
```

Do not substitute `--insecure`. As a restriction check, the same proxy must reject CONNECT to `benchmark.standing-wave.test:8032`; do not weaken the filter to make that request succeed. These are local transport checks, separate from the phone's origin/adapter checks.

## Manual physical-phone session

In Sauce's **Live → Cross Browser → Mobile Real**, select a trial-eligible physical phone and the `standing-wave-preflight` tunnel. Use:

```text
https://benchmark.standing-wave.test:8443/
```

Choose an actual current-midrange Android/Chrome or iPhone/Safari combination and record its model, OS and browser. An available flagship, emulator or older trial phone does not silently become the required target. Review remaining minutes and trial eligibility before starting. These controls are described in the [official live-browser workflow](https://docs.saucelabs.com/web-apps/live-testing/live-cross-browser-testing/).

Start with Quick diagnostic and confirm the report is retrievable. Check the actual page's secure context, backend/adapter evidence and successful compute/draw/readback. Then select standard duration. One backend and one component-count choice takes **3.5 timed minutes**; both backends with three components take **7 minutes**; the full four-case matrix takes **14 minutes**, plus setup/export. Sauce's real-device trial manual sessions have a ten-minute limit, so split selections while preserving each standard case's three runs of 10 seconds warm-up plus 60 seconds measurement. Provider terms and supporting sources are in [REAL_DEVICE_TESTING.md](../../docs/REAL_DEVICE_TESTING.md).

Keep the page visible and avoid changing device settings mid-run. Export **Download report** before ending the session; where browser downloads cannot be retrieved, the automated helper can read `window.preflightReport()`. Save device-side timing evidence rather than judging the remote video. A quick/partial result cannot replace standard-duration evidence.

## Automated phone helper

The helper uses the remote Appium browser endpoint, separately from the repository's local Chromium/Playwright runner. Do not infer a completed phone test from helper installation. Select a trial-eligible device; tunnel readiness is required only when explicitly selecting `--delivery=tunnel`.

Choose one exact device ID from this region's inventory, replacing the placeholder below. Default mode is **quick**, with both backends and both component counts:

```powershell
pwsh -NoProfile -File .\tools\sauce\run-phone.ps1 `
  --device=ACTUAL_DEVICE_ID_FROM_THIS_REGION `
  --out=artifacts/perf-preflight/sauce-phone-quick.json
```

After checking the quick evidence, a standard three-component run on both backends requests seven timed minutes:

```powershell
pwsh -NoProfile -File .\tools\sauce\run-phone.ps1 `
  --device=ACTUAL_DEVICE_ID_FROM_THIS_REGION --standard `
  --components=3 --backends=webgpu,webgl2 `
  --out=artifacts/perf-preflight/sauce-phone-three-standard.json
```

Use `--backends=webgpu` or `--backends=webgl2` for a single 3.5-minute standard case. Select `--kernel=baseline|fused|temporal|temporal-packed|packed` (one value; default `baseline`). The optimized iPhone measurement uses `--kernel=packed --backends=webgpu --components=3`; the optimized Android measurement uses `--kernel=temporal --backends=webgl2 --components=3`. These preserve all 14 substeps and three components. See the [optimization record](../../docs/SOLVER_OPTIMIZATION.md) for exact revisions, results and failures; do not infer a pass from the selected kernel name. Standard mode defaults to three components; quick mode defaults to one and three. `--platform=Android` or `--platform=iOS` optionally checks that the requested platform agrees with the catalog. `--manifest=...` overrides the expected manifest location, which otherwise is `artifacts/perf-preflight/dist/build-info.json`. Use distinct output filenames for each phone, build and workload to avoid replacing evidence.

The wrapper loads the DPAPI credential into only the Node child's environment and streams sanitized runner output. The runner validates the exact catalog ID and chooses Chrome/UiAutomator2 for Android or Safari/XCUITest for iOS. It requests private jobs with pinned `appium3-2026-10`; the service rejected the older `stable` alias on 2026-10-11. Preserve that failure and recheck supported versions when reproducing later. See [Appium versions](https://docs.saucelabs.com/mobile-apps/automated-testing/appium/appium-versions/).

Default `--delivery=webdriver` opens a fresh `https://example.com/` document on the test phone, replaces its contents with the benchmark body/styles, and executes the unchanged verified built JavaScript through WebDriver. The benchmark manifest fetch is fulfilled from the verified in-memory manifest, and other fetches are rejected. No source is uploaded to the public origin. Reported delivery mode and asset/harness hashes distinguish this fixture from normal website loading. It establishes GPU execution/timing only; it does not test production hosting, asset loading, CSP or the full game's network contract.

Optional `--delivery=tunnel` instead navigates to the fixed private benchmark URL and supplies `sauce:options.tunnelName`. Both modes require a visible secure context and matching build manifest, and preserve actual device/backend metadata. The phone report remains authoritative for whether an adapter and actual GPU workload succeeded. See [Appium real devices](https://docs.saucelabs.com/mobile-apps/automated-testing/appium/real-devices/) and [capability reference](https://docs.saucelabs.com/dev/test-configuration-options/).

### Observed provider setup failures

The initial `stable` Appium selection was rejected before execution; using `appium3-2026-10` resolved that version error. The inventory-listed Galaxy A56 returned “no matching device” for this account; inventory presence does not establish trial entitlement. The trial Galaxy S23 FE request with a tunnel was then rejected because public-device Sauce Connect access was disabled. These attempts are retained as failures, with no benchmark result.

Sauce requires an organization admin to review a waiver before enabling **Account → Organization Management → View Settings → Security → Enable Sauce Connect Proxy/VPN for Public Cloud Devices**. Documentation labels these security settings enterprise-only, so availability must be checked on the actual trial account. Do not accept a waiver automatically or change subscriptions. The direct WebDriver delivery method does not use a tunnel or require that setting. [Organization settings](https://docs.saucelabs.com/basics/acct-team-mgmt/org-settings/)

The script bounds work to **ten minutes wall time**, reserving 30 seconds for cleanup, and rejects requested workloads above 480 nominal timed seconds before allocating. Therefore the 14-minute matrix must be split. Device allocation, navigation, compilation and export consume the same wall budget; seven timed minutes are not a promise of completion if setup is slow. Compact progress is polled every 15 seconds. GPU timings are measured inside the phone; polling latency is not substituted for them.

The output records build matching, case outcomes and cleanup status. `completed`/exit 0 means the requested cases executed and passed their small correctness check with matching provenance; it does **not** assert `bareBudgetMet`. Exit 2 records an incomplete/unavailable case or evidence mismatch; other errors return failure. The runner targets its owned session for DELETE in `finally`, including interrupted/failed runs. Check `cleanup.confirmed`. If allocation times out without returning a session ID, the outcome can be unknown and the helper cannot safely target deletion; inspect this account's test dashboard and end the identifiable owned session before retrying. Do not assume a killed process closed the cloud device.

## Evidence, scope and teardown

Keep raw benchmark reports and setup logs in ignored `artifacts/` subdirectories. Record exact source/build fingerprints, selected phone identity, OS/browser/backend, secure context, selected cases, actual measured durations, failures and instrumentation. Exclude access keys, Authorization headers, credential files, cookies, session dumps and signed artifact URLs. Sanitize any provider capability response before retaining it.

An execution status of `measured` or a successful automation exit does not mean `bareBudgetMet` passed. Inspect the data. Even a passing bare solver does not pass the full game's R3/T2 gates: materials, absorbing boundaries, sources, sensors, drawing, audio, gameplay and complete touch/lifecycle behavior are omitted. The full PC and phone contract remains **60 fps with p95 ≤16.7 ms** and unchanged physics.

After exporting evidence:

1. End the owned phone session in Sauce, or let the automated helper delete that exact session. Confirm it is no longer running; closing a browser tab is not a reliable substitute.
2. Stop the tunnel with Ctrl+C in its terminal, then stop the local server/proxy with Ctrl+C in theirs.
3. For background launches, use the recorded ownership metadata in `artifacts/sauce/processes.json`. Its `tunnel` and `server` fields hold process IDs. Verify each PID still belongs to this launch before stopping it, because PIDs can be reused. The tunnel ID may refer to its PowerShell launcher; identify and stop only its corresponding Sauce Connect child if necessary. Never kill all Node, PowerShell or Sauce processes.
4. Confirm this tunnel is absent/offline in Sauce and the owned listeners on 8032, 8033 and 8443 have closed. Record remaining trial minutes where available.

The current background-launch metadata is an ignored local artifact, not a reusable list of fixed PIDs. Foreground commands above do not create it automatically. A future launcher must record its own returned process IDs and must not overwrite another active launch's metadata.

The encrypted credential can remain locally for subsequent authorized tests. To disconnect permanently, revoke the access key in Sauce and remove only the known private credential/profile files. Remove the single hosts entry and local certificate/key when this workflow is no longer needed, preserving unrelated hosts entries and files. This workflow installs no operating-system trust certificate to remove.


## Full physical solver workload

`--workload=full` selects the separately built production acoustic lab, with all materials, absorbing memory, dynamic sources, per-substep sensors and a 1080p field draw. Build using `npx vite build --config tools/acoustic-lab/vite.config.ts`; default manifest becomes `artifacts/acoustic-lab-build/build-info.json`. This mode requires three components and defaults to the validated single-step `fused` kernel. Its `temporal` option is experimental and failed the first local completion check. The original `--workload=bare` remains the default for reproducing preflight work. See [full integration evidence](../../docs/FULL_SOLVER.md). `solverBudgetMet` reports the added acoustic workload budget, not full gameplay/audio acceptance. Credentials, direct delivery and owned-session cleanup are unchanged.


Full-mode rendering tier: optional `--quality=phone` uses 540 x 960 portrait / 960 x 540 landscape; `--quality=desktop` remains 1920 x 1080. The simulation remains 704 x 576 with all three Float32 components and fourteen updates. Browser return payloads are now JSON strings parsed on the host, avoiding Appium interpretation of application `status`/`error` keys; the full-solver phone runs confirmed this transport correction. Command phase/path and sanitized provider stack diagnostics are retained. Inspect the report rather than treating process exit 0 as a budget pass.

If session creation fails before returning an ID, do not mark `cleanup.confirmed` true or delete a guessed session. Check the authenticated [RDC jobs inventory](https://docs.saucelabs.com/dev/api/rdc/) using the exact test name, device and creation interval; retain only sanitized status/timestamps. A 2026-10-11 Android attempt failed because the provider lacked a ChromeDriver for Chrome 156, despite using its documented October Appium image. That is an unexecuted infrastructure failure, not a solver failure or pass. The subsequent inventory confirmed the job had ended. Do not override mobile browser versions with desktop-only capabilities or silently alter the tested device.

## Controlled full-solver sweeps and cleanup audit

`--workload=full --kernel=sweep --quick --quality=phone` compares the baseline, experimental layouts and the baseline again within one allocation. WebGPU selects fused/narrow/packed/fused; WebGL2 selects fused/regions/scalar/compact-regions/sparse-regions/fused. The runner validates that exact ordered inventory. Sweeps reject standard mode; they are diagnostics, not sustained acceptance. Individual kernels retain standard three-trial support. The dated results and commands are in [FULL_SOLVER_OPTIMIZATION.md](../../docs/FULL_SOLVER_OPTIMIZATION.md).

The normal project build also exposes `/bench.html` for manual testing/export. Direct WebDriver injection still requires `npm run acoustic:build`, its separate single-script/single-style artifact and matching manifest. Do not inject the multi-entry normal build into the existing transport.

Every new attempt receives a unique job name. If session creation returns no identifier, the runner looks for exactly that name in the latest 100 RDC jobs, stops only a unique owned match and checks terminal status plus an end timestamp. A provider can populate `end_time` while a job is still `in progress`; this was observed and regression-tested. No unique match means cleanup remains unconfirmed. The automated recovery path has not yet been exercised by another actual no-ID creation failure; normal cleanup was confirmed on subsequent successful runs.

The additional WebGL-only `--kernel=vector-sweep` runs fused/vector/vector-temporal/fused. Both vector layouts preserve three Float32 attribution classes and every physical update. Their controlled Android diagnostics were slower; neither is the default. Use `--backends=webgl2 --quick` and consult the dated optimization record.

## Prototype physical controls

Build the separate single-bundle room artifact and run one phone at a time:

```powershell
npm run room:build
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=room --device=iPhone_15_free --out=artifacts/room/iphone-controls-new.json
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=room --device=Samsung_Galaxy_S23_FE_free --out=artifacts/room/android-controls-new.json
```

Room mode uses automatic graphics and rejects solver/kernel/quality/component selections and standard timing mode. The default manifest is `artifacts/room-build/build-info.json`, source kind `room-prototype`. Both runner and room-helper hashes are recorded. Build matching is reported even when a subsequent control check fails. Successful execution here means the prototype control sequence passed, not any performance budget.

The helper checks start, hide/unhide, clap-to-field response, gesture-started AudioWorklet digital output, held/released throw and impact, concurrent movement/hum with two trusted touch contacts, held-control release, coherent audio/simulation pause/resume, ordinary touch exit and trusted start/clap/pause clicks. Android uses browser element clicks and W3C touch coordinates. iOS switches temporarily to native context: accessibility element rectangles provide touch centers that include Safari's chrome/viewport offset; button clicks target native accessibility elements. It always restores web context and releases actions. CSS coordinates alone hit incorrect iPhone controls; `nativeWebTap` fixed initial clicks but still mis-targeted a scrolled Pause, so it is not used by the final helper. No DOM-dispatched event substitutes for trusted-touch evidence.

Provider atoms can emit untrusted web clicks. Native taps and coordinate behavior are described in the official [XCUITest capabilities](https://appium.github.io/appium-xcuitest-driver/latest/reference/capabilities/) and [hybrid guide](https://appium.github.io/appium-xcuitest-driver/latest/guides/hybrid/). The guide's WebKit automation session is Simulator-only and was not substituted for physical Safari. Failures and physical results are retained in [ROOM_PROTOTYPE.md](../../docs/ROOM_PROTOTYPE.md) and [AUDIO_GAMEPLAY.md](../../docs/AUDIO_GAMEPLAY.md). Digital audio output does not establish speaker capture or subjective quality. Production network behavior, screen lock, thermal stability, physical pitch/aim/cancel/pickup coverage and complete gameplay remain open.

Run the read-only sanitized inventory with `pwsh -NoProfile -File tools/sauce/audit-jobs.ps1`. Its output covers matching full-solver/room jobs in the latest 100 results, not all account history. The latest 2026-10-12 audio/gameplay inventory found 43 matching jobs and zero active. It prints no credentials or job/session identifiers. Keep raw artifacts ignored and never interpret an ended failed allocation as a solver pass.

Additional controlled candidates: `--kernel=lean-sweep --backends=webgl2` runs fused/lean/fused; `--kernel=rows2-sweep --backends=webgpu` runs fused/rows2/fused. Use `--workload=full --quick --quality=phone`, one exact phone at a time and a fresh report path. All latest budgets failed despite numerical passes; no default was promoted. Maintained build/test commands now avoid the pinned Vite version's optional unbounded Windows mapped-drive lookup on local-drive projects. Use `npm run room:build` / `npm run acoustic:build` rather than bypassing the wrapper.

## Pending October 14 control expansion

Room checks now additionally pick up the landed stone, drag pitch while holding Hum, change native portrait/landscape orientation, check primary target sizes/bounds and capture screenshots. The runner stores screenshots beside the JSON with SHA-256 references and restores the original orientation. These new Appium paths have not yet executed on a phone and may need provider-specific correction.

The latest attempt stopped before allocating a device: `Import-Clixml` raised a DPAPI cryptographic error for the saved credential. The user chose to reconnect later; independent local work continues. When ready, use the desktop **Standing Wave - Connect Sauce Labs** shortcut; its masked-key window defaults to `eu-central-1`. The terminal fallback remains `pwsh -NoProfile -File "D:\Standing Wave\tools\sauce\connect-account.ps1"`. Rebuild with `npm run room:build` before retesting. Do not put the access key in chat, Git or diagnostic output. October 12 results do not validate changed code. No new phone session was allocated by this failed attempt.

The later hand-bell rehearsal adds hold/release placement, cancellation, resident material insertion and world ownership. Local desktop/emulated-touch checks do not qualify these on a physical phone. The existing remote room helper still targets its original room sequence; physical bell placement and the one-time insertion cost need explicit new remote coverage after account reconnection.


## October 15 current control results

The refreshed account successfully ran the expanded thirteen-check sequence on Galaxy S23 FE and iPhone 15. Android exposed a short landscape layout bug, now fixed in the game. The iPhone pitch test now starts its native drag at the current thumb position using the live range value and accessibility rectangle; it does not assign a value or dispatch DOM input. The helper records chosen gesture points/fractions, and each report retains its harness hash. Failed attempts are preserved. Both passing runs match the same game build, and every owned session has confirmed cleanup. [Results, hashes and limits](../../docs/AUDIO_GAMEPLAY.md#october-15--reconnected-physical-device-checks).


October 15 fine-control follow-up: the room workload now has fourteen checks, adding a genuine second-finger fine-pitch press while Hum remains held and exact reversal. Both real phones pass on the updated build; [evidence and scope](../../docs/AUDIO_GAMEPLAY.md#october-15--fine-touch-tuning). The iOS click lookup respects accessible names. The W3C helper can release the fine-tuning finger while retaining Hum; no DOM value assignment or synthetic input is used.


## Focused monster-floor correctness checks

The monster surface diagnostic exercises production actor sources, the full three-class solver, independent CPU/GPU listeners and complete-world restoration. It runs four small controlled motor fixtures without a maximum-grid timing sweep. Build with npm run acoustic:build, then run each phone separately:

~~~powershell
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=monster-floors --backends=webgl2 --device=Samsung_Galaxy_S23_FE_free --out=artifacts/sauce/android-monster-floors-UNIQUE.json
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=monster-floors --backends=webgpu --device=iPhone_15_free --out=artifacts/sauce/iphone-monster-floors-UNIQUE.json
~~~

Use a fresh output filename to retain earlier evidence. This mode requires direct authenticated WebDriver delivery and rejects standard timing, kernel, quality and component overrides. It returns benchmark.checks and correctnessPassed; it does not produce timing trials. Success requires the verified build, matching requested backends, every diagnostic passing and a continuously visible document. Normal session cleanup and bounded job reconciliation still apply; audit-jobs.ps1 includes these jobs. [October 15 results](../../docs/ENCOUNTER.md#surface-dependent-monster-footsteps--october-15) pass on both physical phones. No touch, audio, complete-chapter or performance acceptance is implied.
