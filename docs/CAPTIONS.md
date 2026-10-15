# Sound captions

Enable **Sound captions** in **Comfort and sound** before entering or during play. The option starts off, is reachable with keyboard or touch, and is independent of output volume. Captions name **Your sounds**, **Creature sounds** and **Room sounds**, matching the existing three sound colours. A constructive mixture with no sufficiently distinct class reads **Overlapping sounds**. This is a description of received sound groups; it does not claim to identify a specific footstep, shriek, glass break or mechanism event.

## Field boundary and presentation

`SoundCaptions` accepts only the completed sensor block and reads only the player's first two ears. It never receives actor positions, brain state, input commands, mechanism state or emitter identity. The same full solver and source timing continue unchanged whether captions are enabled or disabled. Reflected sound remains associated with its original class; the display does not invent a direct line to its source.

The provisional display uses a 42-substep exponential energy average (50 ms), a total/class RMS floor of 0.0001, and a per-class energy floor of 25% of the total received energy. A weak component buried in a strong mixture is not named; an exactly cancelled total does not produce a cue. When the total clears the floor but no class does, the mixed description remains available. These are presentation choices, not changes to acoustic propagation, monster hearing or a calibrated human audibility model.

**Louder on the left/right** appears only when one ear's class energy exceeds the other by a factor of four. It describes ear balance, not the source's geometric bearing; reflections can change it. Otherwise no directional suffix is shown. Direction updates at most once per 210 simulation samples (250 ms) per active group. Brief cues remain for 588 simulation samples (700 ms) after their last qualifying energy. At most three named groups or one mixed cue appear. Captions do not freeze physical time or synthesize remote sounds.

The high-contrast, noninteractive overlay sits at the bottom of the stage and uses a polite, atomic live region. Text changes only when the description changes. It is absent while quiet or disabled. Pause, blur, suspension, failure and restart clear its presentation history; a later actual field block can produce a fresh cue. Caption expiry follows completed simulation time, while pausing hides it immediately. The display follows completed field delivery, not the audio device's playback clock; output buffering can create a small offset. It remains useful with audio muted.

## Saved preferences

The strict comfort record is now version 2, adding a Boolean `captions` field. Version-1 preferences migrate in memory with captions off while retaining brightness, flash/colour choices, volume and local feedback. Reading alone never rewrites them. An explicit edit saves version 2; older clients already preserve unknown newer records. Version-3-or-newer records remain untouched. Denied storage and quota failures retain session usability. Captions are not part of the physical checkpoint or input replay.

## Verification and remaining work

The maintained unit cases cover class/ear classification, silence, cancellation, mixed-sound suppression/fallback, finite/continuous blocks, ignored non-player sensors, nonmutation, expiry/reset and actual CPU propagation before a received cue. Preference tests cover strict migration and future/corrupt/denied storage. Browser cases use ordinary keyboard or trusted touch controls, muted field audio, player/creature sounds, pump sound without player actions, pause/restart/reload and portrait/landscape layout.

This remains an initial sound-group caption layer. Detailed sound/tell naming must not infer unseen creature intent or use an emission event before sound arrives. Human accessibility review, assistive-technology behavior, recognition of specific key sounds, audio/visual timing on real devices and physical iPhone/Android coverage remain open. Neither M7.2 nor full release acceptance is complete. Further performance optimization remains deferred; no solver or hearing rule is reduced for captions.

Reproduce with `npm test -- tests/unit/sound-captions.test.ts tests/unit/settings.test.ts`, then `npm run build` and `npx playwright test tests/browser/captions.spec.ts tests/browser/settings.spec.ts`. On this PC use the documented explicit fake audio output; these local browser tests do not establish physical audio or real-phone behavior.

## Measured development results — October 14, 2026

All **219 unit tests in 44 files** pass on the final implementation, including seven caption cases and five preference cases. The actual propagation test keeps captions empty before a remote finite burst reaches the player ears, then produces the creature-class cue and later clears it. It uses the common Float32 CPU field, not a fabricated source-arrival event. Synthetic mixture and cancellation cases separately exercise presentation boundaries without modifying game rules.

The first nine caption/settings browser cases pass. A review then adds the constructive-mixture fallback and prevents stale class labels from expanding that fallback beyond one line. The final sixteen-case Chrome/SwiftShader run passes with zero skips/retries/unexpected cases in **176.105 seconds**. It covers desktop/touch chapters 1–3, the bell-chamber draft, captions with muted output, actual pump sound, ordinary pause/restart/reload, portrait/landscape, saved preferences, getter/quota/future/corrupt records, and root/nested offline play. After adding explicit console/page-error collection to the pump case, its focused follow-up also passes in 7.329 seconds. The complete browser suite was not rerun.

Desktop, 390-pixel portrait and 844-pixel landscape captures were inspected. The white captions remain readable on their dark background, fit within the stage and do not cover the controls. The existing room art is still sparse; these screenshots do not establish first-player comprehension or assistive-technology usability. Saved captions remain enabled after reload, while volume-zero tests still produce real nonzero field sound and creature responses. Storage-failure tests also exercise captions during ordinary play.

| Retained report | SHA-256 |
| --- | --- |
| `artifacts/captions-units-confirmed-20261014.json` | `d818e2f773fa91fd539cc0186ae8c33bb4269e7a0a28319e46a45bc357d4a5ca` |
| `artifacts/captions-browser-final-20261014.json` | `a3ec130855431173692e1e281f807cb8f03842481d8328fa59e0ffc535832e20` |
| `artifacts/captions-pump-console-20261014.json` | `8300c8f76e856e11344783b71968ed47577affad6a40013485c95d2ecfa7302b` |

Typecheck/lint/build and source/asset checks pass. Runtime source fingerprint: `e238b6b5f613bff544b6c0861ff55fc53a6ed49c0a019268b510c90d63b47ba8`; asset fingerprint: `3ebf67b9dc695225f80d7d97232851c49836ac424cc5eeee69785d5c1a85d273`. The development build is **643,133 bytes**, including provenance, with zero banned matches across **87 non-title strings**. `artifacts/captions-final-evidence-20261014.json` binds reports, helper/settings/test files and captures. SPEC remains byte-for-byte unchanged.

These checks use fake audio output and software Chrome. There was no real credential read, phone/Colab allocation, physical audio inspection, new hardware measurement or clean cumulative release run. Earlier physical numerical/replay results retain their own scope. The complete campaign and release remain unfinished.
