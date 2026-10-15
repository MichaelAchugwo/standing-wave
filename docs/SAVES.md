# Campaign save and continue

The [chapter-seven draft](CHAPTER7.md) uses the same version-6 world restore for its opened door, placed bell and moving creature. Entering/completing/restarting `?draft=7` does not write the entrance progress record or offer a next-hall link. Draft numbers are separate from progression numbers; the draft cannot unlock unfinished halls.

The [cloak rehearsal](CLOAK.md) uses version-5 complete in-memory world checkpoints for one-use state, remaining simulation time and gain fade. These are separate from the entrance progress record described below; no live field or cloak timer is stored in localStorage.

The [hand-bell rehearsal](HAND_BELL.md) adds version 6 for carried/held/placed ownership, grid anchor and placement step, together with the complete field and ordinary finite strike pulse. It validates the composed collision/material map and reserved world-source cells before exposing the restored world. Held, mid-strike and ringing CPU snapshots are checked against uninterrupted play. These are also in-memory world checkpoints; Continue still stores reached entrances only.

Development after `a3d17c2`, October 14, 2026. The title screen now offers Continue after a chapter entrance has been reached. Continue restores a fresh world at the furthest reached hall entrance, using the existing coherent field/player/monster entry checkpoint. It does not resume arbitrary mid-hall positions or serialize a live GPU field into browser storage.

## Save boundary and data

`src/game/progress.ts` stores one same-origin `localStorage` entry, `standing-wave.progress`. Version 1 contains only `checkpointChapter` and a unique sorted `completedChapters` list. The parser rejects unknown fields, invalid versions, duplicate/out-of-range chapters and completion beyond the saved entrance. No credentials, world snapshots, input recordings or URLs are stored.

Successful chapter initialization records that entrance. Only the ordinary completed-player branch records completion and advances the entrance to the next chapter. Merely opening a chapter URL does not save or mark it completed. Replaying or restarting earlier halls preserves the furthest reached entrance and existing completion. Each write rereads the current stored record to retain sequential updates from another tab; simultaneous competing writes are not transactional or cloud synchronized.

The saved chapter range covers the planned nine chapters. Completing chapter 3 saves entrance 4, but the current build offers chapter 3 until chapter 4 exists. This avoids a dead link while retaining progress for later builds. Menu metadata is separate from the large authored map arrays, so the title page does not load those arrays merely to choose Continue. Forced graphics selection and relative links survive navigation under nested static hosting.

## Failure handling

Storage lookup, reads and writes are guarded. A denied getter/read or exhausted quota cannot stop the game, suppress the next-hall link or claim a successful save. The room displays a short failure message and play continues. Progress is local to the browser profile and site origin; clearing site data removes it, private browsing may discard it, and blocked storage does not persist progress across navigation.

Malformed data is reported without changing it during menu loading. Reaching an entrance can replace that malformed record with valid new progress. Saves marked with a newer version are preserved verbatim and never overwritten by this build; players can still explore. Continue stays hidden unless both a valid save and a working graphics backend are available. A storage event or restored title page refreshes the menu's saved state.

The visible Return to the entrance link leaves a running room through the existing page-hide pause path. Save feedback and this link sit below the play controls, avoiding additional space above the phone game view. Continue and Enter links have at least 44 px touch targets. All added copy comes from the audited string catalog.

## Verification and limits

Five unit tests cover reached-versus-completed state, progression through the currently authored chapters, replay preservation, unavailable-content clamping, schema rejection, read/getter/write failures, newer-version preservation, corrupt-data recovery and owned parsed arrays. They do not simulate physical gameplay.

Before the audio follow-up, strict typechecking, lint and the full **171-test / 32-file** unit suite pass. That development build is 501,092 bytes and the built catalog has zero banned-word matches across 32 non-title fields. Its source fingerprint is `798f8376f952294f75d063246b83e9d258279174b1155107ee03c853fe9246df`; asset fingerprint: `fc6878b3c1a02acdc2f3bb40cd47918f5ae8f84e7df93ea83a1044c802ee3c08`. This is a dirty-tree development measurement after `a3d17c2`, not clean milestone acceptance.

Browser coverage extends the existing ordinary keyboard/touch campaign route: complete Arrival, return to the title, reload, Continue into chapter 2, finish the next two halls and restart without losing recorded progress. Separate browser cases complete Arrival and start chapter 2 with denied storage or quota errors, preserve a newer save while exploring, handle corrupt data and reopen a closed page with saved progress. Seeded-storage cases test menu boundaries; the campaign route separately proves actual gameplay writes the save.

The initial browser run reports 22 passed, one failed and the existing software WebGPU canvas skip. The emulated-phone case requested reload before its touch-triggered navigation completed (`net::ERR_ABORTED`). The test now waits for the destination URL and visible Continue link before reloading. Application code was not changed for this test race. Retained report: `artifacts/progress-browser-navigation-failure-20261014.json`, SHA-256 `487102bf3d2a63bc6ef02be9530d37b97885b4c5b28baa1aba4091c0b8a2ea12`; screenshot and trace remain under `artifacts/progress-browser-20261014/`.

The next run passes the emulated-phone campaign and save cases but stops the desktop route in chapter 2 with the renderer's combined invalid/discontinuous/overflow error. That failure is separate from save handling and is preserved as `artifacts/progress-browser-audio-failure-20261014.json`, SHA-256 `d8522af2b2a9e77badc7e721cff24228b12245241c26e7df64f024c66a831229`; trace and screenshot remain under `artifacts/progress-browser-final-20261014/`. Investigation added bounded producer credit and a deterministic delayed-delivery test, described in [AUDIO_GAMEPLAY.md](AUDIO_GAMEPLAY.md). No save test or ordinary campaign requirement was removed.

With that correction, the full local suite reports **24 passed, one known Windows SwiftShader WebGPU canvas skip**, zero unexpected failures and no retries, in 234.332 seconds. Both desktop and emulated-phone routes complete all three opening chapters through ordinary input, save/reload/Continue, and preserve completion on Restart. Storage getter denial and quota failure still allow chapter 1 completion and chapter 2 entry. Damaged/newer saves and the closed-page/capability cases pass. Portrait and landscape Continue screenshots under `docs/shots/continue-{390,844}.png` were visually inspected: links are legible and separated, targets meet 44 px, and the landscape menu remains reachable by normal scrolling without horizontal overflow.

Report: `artifacts/progress-audio-browser-final-20261014.json`, SHA-256 `bf0ff22bc41e6c4ed0b8a7068b03d5066158c82061d4069848311f53dc707800`. The tested build is 502,693 bytes, source fingerprint `6ec93084ebf328e50ec48c9de9c42cc793d6232641a2fb0a168ba907287bf416`, asset fingerprint `b1e4c87679e83151eb67c4f31dcd25a291bd56d457dbd4be1279c850f0d4ac88`. Typecheck/lint and **174 unit tests / 32 files** pass, with a seven-test audio rerun after improving error diagnostics. No solver, perception, source or gameplay coefficient changed. Browser audio output is explicitly fake; real AudioWorklet processing is exercised, physical output quality is not.

Real Android/iPhone persistence and lifecycle testing remains pending while Sauce reconnection is deferred. The current entry checkpoints are not a substitute for the remaining chapter design, checkpoint spacing/timing review, remapping/accessibility preferences, nine-chapter content, Listening Room unlock or clean cumulative release qualification. Subsequent [comfort and sound persistence](SETTINGS.md) uses a separate versioned record and does not change progression or physical checkpoints.

The later [glass integration](GLASS.md) extends complete in-memory room checkpoints to version 3, including partial exposure, opened materials and both actors on the same effective map. CPU/GPU tests restore during exposure and after opening; ordinary Restart restores the entry window. Local progress storage is unchanged and still saves chapter entrances. No arbitrary-position persistent save is claimed.

The subsequent [Bell Room](BELLS.md) adds version 4 for sound-operated doors, including latched state and the still-updating local energy meter. Door and glass openings compose into one effective material/collision map. Complete CPU restoration before and after door opening reproduces every sampled value and final state. Earlier checkpoint versions remain valid for their original room types; required mechanisms cannot be omitted. Persistent campaign storage remains unchanged.

[Keyboard bindings](KEY_CONTROLS.md) now persist separately at `standing-wave.keys`. Invalid/denied/newer records follow the same explicit-edit/session-only approach as comfort preferences. Binding choices are not part of physical checkpoints or normalized replay inputs. This does not add arbitrary-position persistent world saves.
