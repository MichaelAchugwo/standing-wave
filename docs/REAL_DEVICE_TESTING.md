# Real Android and iPhone testing

**October 15, latest status:** a fresh Android room allocation is rejected for zero public-device concurrency. Authenticated job inventory still works and finds 54 matching ended jobs, none active, in its latest 100 results. No iPhone retry or subscription change was made. The [new display exposure](REVEAL_EXPOSURE.md) remains unverified on real phones; earlier successful runs cover their recorded builds only.

Research checked **2026-10-11**. The required targets remain current midrange Android phones running Chrome and current midrange iPhones running Safari. Exact models must be selected from actual available hardware and justified at the test date; a provider's default flagship is not automatically representative.

The user connected **Sauce Labs' no-card trial**, and the early physical-phone benchmark ran on Galaxy S23 FE and iPhone 15. Original measurements are in [PERFORMANCE_RESULTS.md](PERFORMANCE_RESULTS.md); subsequent kernel changes and sustained/failed phone tests are in [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md). These trial devices do not establish the complete agreed midrange class. **AWS Device Farm** offers substantially more trial time with additional account and Appium setup. **TestMu AI** offers small recurring free live sessions suitable for capability checks. Those alternatives were researched only; no account or test session was created there.

## Free options and their limits

| Provider | Published free offer | Real browser/device scope and practical use |
| --- | --- | --- |
| Sauce Labs | One **28-day trial**, **60 combined automated/live minutes**, no credit card. | Physical Android and iOS devices are included. Trial inventory is a subset identified by a Trial flag, with one real-device test at a time and a ten-minute manual-session limit. Split the workload into short sessions. [Signup](https://saucelabs.com/sign-up), [trial restrictions](https://docs.saucelabs.com/mobile-apps/mobile-faq/) |
| TestMu AI, formerly LambdaTest | Recurring **five live sessions per month**, **two minutes each**, no credit card. | Real iPhones and Android phones, one concurrent session. Useful for quick diagnostics; real-device automation is paid. Its separate free desktop/virtual automation allowances must not be counted as physical-phone automation time. [Real-device plan](https://www.testmuai.com/real-device-cloud/) |
| BrowserStack | Trial FAQ lists **60 Automate minutes**. Live has 30 minutes total but **one minute per device**. | Automate supports real Android Chrome and iOS Safari. The manual limit is too short for a standard measurement. Actual trial inventory/entitlements need checking; the inspected official trial/signup pages do not state a card requirement. [Trial FAQ](https://www.browserstack.com/support/faq/plans-pricing/plans/what-do-i-get-with-a-free-trial), [Android](https://www.browserstack.com/docs/automate/playwright/playwright-android/nodejs), [iOS](https://www.browserstack.com/docs/automate/playwright/playwright-ios/nodejs) |
| AWS Device Farm | **1,000 device-minutes once**, currently a limited-time increase from the standard 250-minute trial. Usage beyond the allowance is billed. | Real Android Chrome and iOS Safari web testing through Appium. The largest allowance here, but requires an appropriate AWS account and explicit tracking of remaining minutes. [Pricing](https://aws.amazon.com/device-farm/pricing/), [Appium web sessions](https://docs.aws.amazon.com/devicefarm/latest/developerguide/appium-endpoint-interaction.html) |

AWS's new simplified no-card signup does **not** include Device Farm. Its [unsupported-services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html) names Device Farm. Starting through that route requires upgrading to the Paid plan before activating advanced features; alternatively, [advanced signup](https://docs.aws.amazon.com/accounts/latest/reference/getting-started.html) requires a valid payment method. Free Device Farm minutes do not mean unlimited free use. [Account options](https://aws.amazon.com/resources/create-account/)

These offers can change. Confirm the displayed allowance, expiry, available OS versions, session caps, and charging behavior before launching tests. Do not create replacement accounts to replenish trials.

## Run the existing browser benchmark

The standalone implementation is in `tools/perf-preflight/`. From the repository root, with its pinned dependencies installed:

```sh
npm run bench:build
npm run bench:serve
```

The build produces `artifacts/perf-preflight/dist/`; the preview server listens on `http://127.0.0.1:4175`. Serve that built directory unchanged through a trusted HTTPS staging origin or a provider's private-network tunnel. The page is standalone and can be opened directly in a real phone browser; installing a native APK or IPA is unnecessary. `bench:run` is the existing local/Colab Chromium runner, not a cloud-phone integration.

In the page, enter the actual phone/provider/OS in **Device / provider / OS**, select a backend and component count, and choose **Run selected workload**. Keep the page visible. Use **Download report** to export `standing-wave-gpu-preflight.json`; where the cloud UI cannot retrieve browser downloads, an automation adapter can read the serializable `window.preflightReport()` result. Verify export works before consuming the whole trial. **Stop after this GPU batch** retains partial results, which must remain labeled partial.

Standard mode uses three runs of ten seconds warming up plus sixty seconds measuring:

| Selection | Timed work per phone, excluding initialization/readback/export |
| --- | --- |
| Both backends, both one- and three-component fields | `2 × 2 × 3 × 70 s` = **14 minutes** |
| Both backends, three-component field only | `2 × 1 × 3 × 70 s` = **7 minutes** |
| One backend, one component-count selection | `1 × 1 × 3 × 70 s` = **3.5 minutes** |
| Quick diagnostic | One-second warm-up plus two-second measurement per selected case; **not a standard benchmark** |

For a ten-minute manual-session cap, one backend/component selection leaves useful setup and export time. For TestMu's two-minute sessions, use Quick diagnostic first. Five short sessions cannot establish the full standard matrix; shortened measurements must not be presented as satisfying the required duration.

The fixture runs a **704 × 576 pressure/velocity solver**, with **14 acoustic substeps and 28 passes per batch**, comparing one field with three packed colour components. It first performs a small CPU comparison and actual GPU readback. It reports CPU submission time, GPU-completed wall time, optional GPU timestamps, percentiles, completed batch throughput, state checks, and device metadata. Its loops are uncapped serial GPU batches, **not requestAnimationFrame presentation timing**. `bareBudgetMet` is only this fixture's feasibility result.

The fixture omits absorbing-boundary auxiliary state, material edits/coefficients, source injection, sensors, field/scene drawing, audio, and gameplay. A pass cannot establish the full game's 60 fps performance, GPU parity release gates, or T2 acceptance. A failure is useful evidence that the bare workload already exceeds the tested budget; retain the selected configuration and measured data.

## Secure origin and actual GPU evidence

Use a **trusted HTTPS URL** on cloud devices and confirm `window.isSecureContext === true` inside the target page. A private encrypted tunnel is a transport mechanism, not proof of a secure page origin. BrowserStack documents Safari rewriting localhost URLs to `http://bs-local.com`; that should not be assumed suitable for WebGPU. Certificate-warning bypass is also not sufficient evidence. [BrowserStack Local](https://www.browserstack.com/docs/automate/playwright/local-testing/introduction), [Safari localhost behavior](https://www.browserstack.com/docs/automate/selenium/manage-incoming-connections)

For every selected phone, record the provider's physical-device identity, OS and installed browser versions, URL origin/secure-context result, and GPU metadata where exposed. Request an adapter/device and execute the workload/readback. Test WebGL2 separately, including required float render-target behavior. Do not infer WebGPU availability from `navigator.gpu`, a device listing, or a smooth remote video alone. Software renderer/fallback evidence stays software evidence; missing or privacy-redacted renderer identity stays unconfirmed.

WebKit shipped WebGPU in **Safari 26.0 on iOS**. Select an actual compatible iPhone/OS/browser combination for that backend and still run the adapter and workload probes: browser-version support does not guarantee a particular cloud session exposes a usable adapter. Older Safari coverage should exercise the WebGL2 fallback. [WebKit release notes](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)

Run measurements inside the phone page, record visibility and actual configuration, and reduce remote streaming/logging overhead where possible. Record any remaining instrumentation. The remote stream's apparent frame rate and automation command latency are not the game's frame time. BrowserStack explicitly documents overhead from video, network logs, tunnels, and command execution. [Automation overhead](https://www.browserstack.com/docs/automate/playwright/time-performance-optimisation)

## Browser automation and interaction limitations

The project's Playwright is pinned to **1.64.0**. BrowserStack's published matrix currently ends at 1.62; its newest row explicitly naming Android is 1.59. Version 1.64 compatibility is therefore **not documented**, rather than proven impossible. A future cloud adapter must verify compatibility and, if necessary, use a separately pinned supported client instead of silently changing the project toolchain. [Supported versions](https://www.browserstack.com/docs/automate/playwright/browsers-and-os)

BrowserStack iOS supports `page.evaluate()`, but allows only one page/context per session. Its `touchscreen.tap()` produces an untrusted click, `bringToFront()` is a no-op, and request events omit subresources. Do not use those behaviors to claim real audio activation, background/resume, or complete network auditing. Its `ignoreHTTPSErrors` reference supports only `false` by default. Our Linux/NVIDIA CDP fixture cannot serve as an iPhone fixture. [iOS API limits](https://www.browserstack.com/docs/automate/playwright/references/supported-ios-commands)

For Sauce, use **Live → Cross Browser → Mobile Real**, select a physical device and enter the benchmark URL. Appium mobile-web capabilities use Chrome on Android and Safari on iOS; native-app uploads and their instrumentation features are separate. [Live browser workflow](https://docs.saucelabs.com/web-apps/live-testing/live-cross-browser-testing/), [browser capabilities](https://docs.saucelabs.com/dev/test-configuration-options/index.html)

The repository includes a [Sauce operator runbook](../tools/sauce/README.md), encrypted account setup and a WebDriver helper that transfers the verified benchmark directly into a fresh HTTPS browser context, then retrieves device-side reports. This default method publishes no website and tests GPU execution rather than production hosting. The optional benchmark-only HTTPS server/private tunnel is retained for manual testing. Actual trial execution rejected public-device tunnel access pending an admin waiver; successful tunnel readiness alone did not establish permission to use it with phones. Dated outcomes remain in PROGRESS and the performance record.

Provider app features must not be generalized to browser games:

- Sauce's audio-capture documentation explicitly excludes **Android website audio testing**, despite supporting native Android app audio. It cannot by itself close our Android audible-quality gate. [Audio scope](https://docs.saucelabs.com/mobile-apps/features/audio-capture/)
- BrowserStack Live documents browser audio streaming on specific Android combinations and iOS 13.4+ with ReplayKit enabled. Verify the selected device's eligibility. Streaming supports listening checks, not a guaranteed measurement of stereo fidelity, acoustic latency, or worklet underruns. [Browser audio streaming](https://www.browserstack.com/docs/live/media/audio-streaming)
- BrowserStack's documented multi-touch tool belongs to **App Live**. Its iOS Live curved-gesture workaround executes after the operator releases the gesture. Neither establishes responsive simultaneous held controls for this game. [App Live multi-touch](https://www.browserstack.com/docs/app-live/advanced-features/multi-touch-gestures), [iOS Live gesture limitations](https://www.browserstack.com/support/faq/live/features-live/why-cant-i-seem-to-execute-non-straight-gestures-on-the-ios-platform-in-live-app-live-like-i-can-on-android)

Actual touch sequences, pointer cancellation, audio start from a trusted gesture, interruptions, orientation, and background/resume still need explicit real-device evidence. DOM-dispatched synthetic events are functional tests, not physical-input acceptance.

## Owned Android phone through USB

An owned Android phone has no cloud test-minute quota and is valuable for long measurements and hands-on controls/audio. It must connect to a computer physically accessible to the user; the OVH VM does not acquire USB access merely because the desktop is controlled remotely.

On that computer, serve the benchmark, enable Android developer options/USB debugging, approve the computer on the phone, and open desktop Chrome's `chrome://inspect/#devices`. Configure USB port forwarding from device port **4175** to host **localhost:4175**, then open `http://localhost:4175` in the phone's Chrome. Confirm secure context and GPU execution in that page. Disable screencasting while measuring; use the physical touchscreen and speakers for input/audio checks. Remove debugging authorization when finished if the computer should no longer have access. [Chrome remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging/), [USB port forwarding](https://developer.chrome.com/docs/devtools/remote-debugging/local-server/)

## Evidence and remaining acceptance

Keep exported raw reports, exact build revision/hash, selected cases, failures, device/OS/browser identity, source-origin details, and measurement conditions in the ignored `artifacts/` evidence area. Keep account credentials, access keys, tunnel tokens, cookies, and signed artifact URLs out of reports and Git. End owned device sessions and tunnels after downloading evidence; record remaining trial allowance where available.

This research has not passed physical-phone **T2**. The preflight also cannot pass T2 even when run successfully on real hardware. Release still requires both representative phone classes to complete all nine chapters and seven verbs, with identical physics, measured 60 fps / p95 ≤16.7 ms, audio/lifecycle acceptance, and device-specific evidence. Desktop mobile emulation, SwiftShader, Colab G4, and cloud marketing claims cannot substitute. See [REQUIREMENTS](REQUIREMENTS.md) and [VERIFICATION](VERIFICATION.md).

## Current full-solver device evidence — 2026-10-12

The Sauce workflow has now executed the full acoustic parity corpus and maximum-grid source/sensor/drawing workload on a physical iPhone 15 with Safari/WebGPU and Galaxy S23 FE with Chrome/WebGL2. Same-allocation baseline/candidate/baseline sweeps avoid confusing provider browser-version differences with code improvements. All numerical cases passed; every short full-solver timing budget failed. Exact results, report hashes, browser/OS metadata discrepancies and cleanup are in [FULL_SOLVER_OPTIMIZATION.md](FULL_SOLVER_OPTIMIZATION.md).

This does not qualify all current-midrange devices, iPhone WebGL fallback, Android WebGPU, complete touch/audio gameplay or lifecycle/thermal behavior. The normal build's `/bench.html` exports developer evidence; the cloud runner uses the separate acoustic build. Final bounded RDC inventory found 26 matching owned full-solver jobs and zero active. Terminal status and an end timestamp are both required: the provider was observed populating an end timestamp while a failed-creation job was still running. Use the maintained read-only `tools/sauce/audit-jobs.ps1` and keep secrets/raw identifiers outside Git.

## Prototype input evidence — 2026-10-12

The project now has a small developer room and a bounded `--workload=room` physical-device harness. It requires simultaneous trusted movement/hum touches, release clearing, sensor response, hide/unhide, a held/released throw, gesture-started AudioWorklet digital output, coherent audio/simulation pause/resume and an ordinary touch exit. Galaxy S23 FE Chrome/WebGL2 and iPhone 15 Safari/WebGPU have both passed the current checks. Consult [ROOM_PROTOTYPE.md](ROOM_PROTOTYPE.md) and [AUDIO_GAMEPLAY.md](AUDIO_GAMEPLAY.md) for successful/failed attempts, hashes and coverage limits; [the Sauce runbook](../tools/sauce/README.md) gives reproduction commands. Nonzero worklet output is not speaker capture or subjective listening. Audio underruns, full physical input/lifecycle coverage and maximum-grid performance remain open.

On physical iPhone, W3C action coordinates initially used CSS viewport positions as native screen positions and hit the wrong controls. Native accessibility element rectangles corrected this; native button targeting also avoided a misdirected scrolled click. Default Safari WebDriver atoms emitted untrusted clicks, so merely invoking `/click` was insufficient evidence. The final harness checks event trust and never substitutes page-dispatched events for physical touch. Official [XCUITest hybrid documentation](https://appium.github.io/appium-xcuitest-driver/latest/guides/hybrid/) describes the atoms/native distinction; its WebKit automation session support is Simulator-only and is not physical-phone evidence.

These are prototype integration checks with direct authenticated WebDriver delivery. They do not establish production hosting, audio output, all controls, background/lock recovery, sustained thermal behavior, representative midrange coverage or full-size 60 fps. Full solver performance remains failed on both tested phones.

## Easier local account reconnection — October 14

The [Sauce runbook](../tools/sauce/README.md#quick-connect-on-this-pc) now starts with a desktop shortcut and native masked-key connection window. Europe is preselected; a settings link, asynchronous check and clear success/failure status replace the need to type a terminal command. The shared helper verifies an inventory GET, then saves a fresh DPAPI credential outside Git. Offline mock/DPAPI checks and an inspected blank-form smoke test pass, including this PC's narrow desktop layout. No existing private credential was read, no real account request was made during these tests, and no new phone session was allocated. The user still needs to enter the account details in the private window.


## Reconnected current-build controls — October 15

The enlarged native connection form now uses wide inputs, larger type and scrolling. The user connected successfully, and authenticated inventory resumed. On the current runtime, Galaxy S23 FE / Android 16 / Chrome / WebGL2 and iPhone 15 / iOS 26.7 / Safari / WebGPU each pass thirteen Listening Room checks, including pickup, concurrent hum/pitch, real orientation changes, layout and normal exit. An Android landscape overflow and iPhone test-gesture failure were retained and corrected in separate follow-ups. [AUDIO_GAMEPLAY](AUDIO_GAMEPLAY.md#october-15--reconnected-physical-device-checks) records exact hashes, screenshot review, two final audio underruns on each phone and remaining scope.

Every allocation has confirmed cleanup, and the latest-100 audit finds 47 matching jobs with none active. These are current small-room control/audio checks, not campaign, deployment/offline, lock recovery or timing acceptance. Reconnection no longer blocks the remaining phone tests.


October 15 fine-control follow-up: the room workload now has fourteen checks, adding a genuine second-finger fine-pitch press while Hum remains held and exact reversal. Both real phones pass on the updated build; [evidence and scope](AUDIO_GAMEPLAY.md#october-15--fine-touch-tuning). The iOS click lookup respects accessible names. The W3C helper can release the fine-tuning finger while retaining Hum; no DOM value assignment or synthetic input is used.


The subsequent connection-confirmation run on clean commit e7b725a repeats all fourteen Listening Room checks successfully on each phone. Its final inventory finds 52 matching jobs and zero active; [audio and evidence details](AUDIO_GAMEPLAY.md#october-15--connection-confirmation-on-the-committed-build) preserve Android underruns and the limited acceptance scope.


## Monster surface sources — October 15

The focused monster-floor workload now passes on Galaxy S23 FE Chrome/WebGL2 and iPhone 15 Safari/WebGPU. Four controlled source fixtures and eight complete-world restores per phone match CPU within the unchanged 0.001 relative error limit, with exact motor/capture outcomes. Both reports match source/assets and confirm cleanup; the final bounded audit finds 54 matching jobs, zero active. [Encounter evidence](ENCOUNTER.md#surface-dependent-monster-footsteps--october-15) records exact errors, hashes and reproduction scope. This diagnostic does not run the touchscreen, audio, campaign route or timing benchmark.
