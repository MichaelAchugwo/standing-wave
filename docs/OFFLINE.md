# Offline play and safe updates

The full production build saves all bundled game assets and its build record after the first successful connected visit. The entrance and room pages show **Ready to play offline on this browser** only after the worker confirms every required entry is present. Wait for that message before disconnecting. A fresh offline visit can start the game, load the authored rooms and use locally saved Continue progress. No account or installation prompt is required.

This applies to `npm run build` and its complete `dist/`, served over HTTPS or localhost. Vite development mode and the separate diagnostic/phone-transfer builds do not register this worker. Opening `index.html` as a `file:` URL is not supported. Hosting inside a restricted or third-party iframe may deny workers or persistent storage; test the actual host before promising offline availability there. An open, downloaded game can still run if persistence is denied, but an offline reload cannot be guaranteed. Browser eviction, private browsing and cleared site data can remove retained files. Reconnect and revisit to recover them; the status must become ready again.

## Release consistency

`tools/offline/build.ts` generates `sw.js` from the complete built-file inventory. The source fingerprint includes the worker template and generator. Each downloaded asset must match its expected SHA-256, and the build record must match both the source fingerprint and the asset list. Installation fails if a file is missing, corrupted, redirected or belongs to a different build. The generated worker itself is recorded in normal build provenance; the browser manages its retained script. `build-info.json` is cached explicitly because room startup needs it.

Each installation uses a cache prefix containing its exact origin and directory, followed by a digest of both the source fingerprint and emitted asset hashes. Source identity alone is insufficient: two builds with identical source files but different outputs must not share an active cache. Only known, bundled GET paths are intercepted; room/entry query parameters select gameplay using the cached HTML, while unrelated paths, non-GET requests and other origins remain ordinary requests. A root deployment and a nested deployment have separate caches. Activation removes only older versions belonging to that installation.

Updates install in the background and wait until all existing game tabs close. The UI reports a saved update and explains how to use it. There is no forced reload or mid-session replacement. A failed update removes its incomplete new cache and leaves the active version intact. Missing active-cache entries fall back to the network; readiness checks can refill the same verified release after eviction, but never replace it with mismatched newer files. Storage exceptions and a bounded readiness timeout produce an unavailable message without blocking play.

This follows the browser's [service-worker waiting lifecycle](https://web.dev/articles/service-worker-lifecycle) and [install/activate/cache behavior](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers), checked October 14, 2026. Deploy all of `dist/` together and serve `sw.js` with revalidation/no-cache rather than an immutable long-lived header. Relative worker/asset URLs support a nested mount; no hosting-specific response headers beyond normal secure static serving are required. Production has been served from Vercel since October 15 ([VERCEL.md](VERCEL.md)).

## Executed development checks

Six focused Chrome/SwiftShader cases pass with explicit fake audio output:

- Root desktop and nested 390×844 emulated-touch cold visits with the network disabled and HTTP cache disabled. Both complete chapter 1 through ordinary controls, retain Continue, and start every remaining shipped chapter/prototype including audio/field initialization. They do not play every room to completion offline.
- A throwing worker-access getter leaves online chapter startup functional.
- A deliberately corrupted update fails installation and preserves the old release. A subsequent complete update stays waiting across two tabs, becomes active after they close, and loads offline. Another installation's cache and an unrelated application cache survive cleanup. The final fixture deliberately gives all releases the same source fingerprint and different emitted HTML, verifying that asset identity separates caches too.
- CacheStorage denial inside an actual browser worker rejects first installation, reports unavailable and preserves ordinary online room startup.
- Removing one retained file makes readiness unavailable offline; reconnecting and reloading restores the verified complete cache, followed by another successful offline reload.

The first three-case run and the intermediate five-case run also passed and remain retained. Lint caught an unused declared worker global, which was removed. Strict typecheck/lint and a fresh full run of all 201 unit tests pass. The complete browser run finishes with 54 passed, three failed and the existing software WebGPU canvas skip. Each failure is an ambiguous `getByRole('status')` assertion after adding the second live status; the expected capability text and compute results are present. The tests now target `#status` explicitly without changing expected results, timeouts or numerical assertions. The report and original failure traces remain retained. The later reruns and final results are recorded below. These are local software-browser checks, not real Android/iPhone storage/lifecycle, audible output or performance acceptance. M7.3 remains open pending those devices and embedded-host verification.

The desktop and portrait captures are retained at `docs/shots/offline-desktop-20261014.png` and `docs/shots/offline-touch-20261014.png`. Layout was inspected; the initial desktop capture identified dimming of the status behind the decorative overlay. The status now sits above that artwork. Initial captures are preserved under `artifacts/offline-*-before-contrast-20261014.png`; final captures were inspected and the status is readable in both layouts.

The 20-case follow-up passes nineteen cases, including all six offline cases and the three corrected selectors, but exposes an existing startup-race harness assumption: a service-worker response can bypass page-level network routing. The test waits for a route callback that never occurs, rather than delaying initialization. Its report and trace are preserved. It now waits for a ready cache and holds the game's own build-record fetch before either cache or network handling; the same blur, zero-step, suspended-audio and explicit-resume assertions remain intact. All fourteen corrected foundations cases then pass in 59.7 seconds.

The presentation-follow-up build is 558,926 bytes including provenance, with zero banned matches in 71 non-title catalog fields. Its source fingerprint is `01348a31109319059bb5f8d322fecdcc4ce0db0831ea1895e2f0fbd2d23ffb3e` and asset fingerprint is `9bdff3db4f79b1bce5ae4272d36d59423b6938419095baaa2b74e8571fc9e579`. The full-run build preceded the CSS-only status stacking correction. Final review then tightened cache identity to include emitted asset hashes, retaining all earlier evidence and rerunning offline/foundations coverage against deliberately identical-source releases. No full-suite all-green or clean cumulative release claim follows from combining these runs.

Reproduce after `npm run build` with `npx playwright test tests/browser/offline.spec.ts tests/browser/offline-update.spec.ts`. On this VPS set `SW_AUDIO_OUTPUT=fake`; the ordinary test profile explicitly uses SwiftShader. The update test serves real bundled assets with synthetic version markers and fault injection on an ephemeral loopback port. It does not alter production builds, contact a public service or use account credentials.

| Ignored evidence | SHA-256 |
| --- | --- |
| `artifacts/offline-initial-browser-20261014.json` | `99b956ce1b547a618a3f8757ecd1bf7e6fcae6b34c3e55cc3e73d44ea555cd62` |
| `artifacts/offline-lifecycle-first-20261014.json` | `f20b262dd3800334d04925c557aa9a3ca02a4a44ed4bd3842afec3d88d53cb57` |
| `artifacts/offline-focused-browser-20261014.json` | `919332859caad7725865df4c63c20015a46e06faf956bb82aea36a1ff0615bb5` |
| `artifacts/offline-build-info-20261014.json` | `a804f84e949976af9f866557cde4a1472cf90e85631ce711fcbc384f291a78f3` |
| `artifacts/offline-full-first-20261014.json` | `86c92d39db25ddff5e3e5ed5850738aa1cd1d5c4aca0effe97394760a6bf964d` |
| `artifacts/offline-followup-first-20261014.json` | `3ec25d5f634360e3cdbccfc12f7bf6435817755aa20a6c3a6858febea6a2db85` |
| `artifacts/offline-final-build-info-20261014.json` | `6dddc1cbfae0eb4f762e9202f28df7a439cafd5b10ffba12b3e427c569f95a74` |
| `artifacts/offline-unit-20261014.json` | `a76383635e39459c75781cbb02c9f1a906de591b04c8bc5859c416b4f6fcb261` |

The final cache-version correction builds to 558,999 bytes, with zero banned matches across 71 non-title strings. Source: `078a476861131395734148ac35124903e95131728e70e0f788355694c68b2b75`; assets: `ae9067197ce726857be376e0e67cf5709df66e7bd733edb8974cb82b47f39894`. A fresh 201-test unit run, strict typecheck and lint pass. The complete full-suite record remains the earlier 54-pass/three-selector-failure/one-skip run, not a new clean cumulative milestone.

| Further ignored evidence | SHA-256 |
| --- | --- |
| `artifacts/offline-foundations-corrected-20261014.json` | `6b13ebf93e73061e5cb71e46a32541047a2cba5486013b462699152a158a51e1` |
| `artifacts/offline-final-unit-20261014.json` | `c086ff4422976d9fdd6f793ec8c7dc5eef5b4ba9a40e9fdbe5b7392aa6981eb5` |
| `artifacts/offline-hardened-build-info-20261014.json` | `5af4f31675b95b8ccf33718320c0bc6ca38a9394193331f103ff767776f63788` |

All **20 final offline/foundations browser cases pass**, with no skips or retries, in 99.076 seconds. This includes the identical-source/different-assets update fixture and the cached startup-race test. Final report: `artifacts/offline-final-browser-20261014.json`, SHA-256 `cab7a58e81c4fd258d1487ae07acccd695de91390503e26962e7f26795e49468`. The remaining earlier full-suite skip and full-release/platform limitations remain explicit.

The later carried-bell integration adds `?handbell=1` to offline room coverage. Both cold-start desktop/touch cases and all three worker-update cases pass in `artifacts/hand-bell-full-browser-20261014.json`, alongside denied-worker access and the foundations lifecycle checks. [HAND_BELL](HAND_BELL.md) records the final build/report hashes and the two unrelated menu-count failures with passing follow-up. Actual iOS/Android offline validation remains pending.
