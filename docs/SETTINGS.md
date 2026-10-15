# Comfort and sound preferences

October 15 follow-up: the underlying field presentation now uses a [uniform exposure curve](REVEAL_EXPOSURE.md) to make faint received light visible. The same saved brightness, softening and colour settings apply after that mapping. Physics and stored reveal remain unchanged; current real-phone confirmation awaits available Sauce concurrency.

October 14, 2026. The room's **Comfort and sound** panel now remembers brightness, softer flashes, alternate colours, output volume, extra local clap/step feedback and [sound captions](CAPTIONS.md). It is available before entering and during play, with keyboard and touch controls. Defaults preserve the previous presentation: brightness 1, the original colours, no softening, output gain 0.65 and local feedback enabled.

These are presentation preferences. Brightness/colour adjustments remain a CSS filter on the field canvas. Volume changes the shared output gain after field-audio rendering and local feedback. Turning off extra feedback suppresses only the existing local synthesized clap/step overlay. Every acoustic source, physical update, ear sample and monster decision still runs when output is muted. No preference changes the solver's resolution, rate, material coefficients or hearing threshold.

The separate [Keyboard controls](KEY_CONTROLS.md) panel now saves main/secondary key bindings, rejects conflicts and restores defaults. Its record is independent of these comfort preferences and world checkpoints. Opening it pauses play and cancels held input, including unfinished throws.

## Persistence and lifecycle

`src/game/settings.ts` now owns the strict version-2 record at `standing-wave.settings`, separate from campaign progress and complete physical checkpoints. It validates every field and owns returned objects. The default record is immutable. Version-1 data migrates in memory with captions off, preserving every prior preference. No storage write occurs just from loading a page: a user change is required.

Storage lookup, reads and writes are guarded. Failed storage leaves changes active in the current page and displays that they could not be saved. Invalid records load defaults and are replaced only after an explicit preference change. A newer-version record remains untouched; preferences still work for the current page. Every write rechecks the stored version and refuses known newer formats. Within one version, the last explicit save wins; cross-tab live synchronization and atomic multi-tab transactions are not implemented.

The current preferences survive room restart and pause/resume because they are independent of world restoration. Recreated audio graphs use the saved output level immediately; active graphs ramp volume changes over 20 ms. Replaced field canvases retain their CSS filter. Loading another chapter or reloading the page reads the stored preferences again. Storage denial cannot promise persistence across reloads.

## Verification scope

Unit coverage checks range/schema rejection, saved-value ownership, default preservation, corrupt/future records and getter/read/quota failures. Browser coverage uses ordinary keyboard or trusted touch input to change the controls, reload and recreate the room/audio graph. With volume zero and extra feedback disabled, a real field clap must still produce nonzero ear samples and make the chapter-2 creature respond; the audio renderer must continue consuming nonzero samples. Re-enabling feedback must create the actual local oscillator. The tests observe the real output GainNode's value, not just the slider label.

The browser suite uses desktop Chrome/SwiftShader and touch-emulated Chrome, with explicit fake audio output on this VPS. These checks cannot establish speaker loudness, perceived click quality, real Android/iPhone lifecycle behavior or accessibility for individual users. Sauce reconnected on October 15; settings-specific real-phone testing remains pending. The sound-group caption layer is implemented; specific key-sound recognition, human accessibility review and further platform work remain unfinished. See CAPTIONS for its current evidence, separately from the historical results below.

Run the focused checks with `npm test -- tests/unit/settings.test.ts` and, after `npm run build`, `npx playwright test tests/browser/settings.spec.ts`. The usual browser environment/port and explicit fake-output selection are described in AUDIO_GAMEPLAY and SAVES. This feature is not a complete M7 or release qualification.

## Measured development results

Strict typecheck/lint, build and **179 unit tests in 34 files** pass. The full browser suite passes **30 tests with one known Windows SwiftShader WebGPU canvas-presentation skip**, no unexpected failures or retries. This includes both ordinary three-chapter playthroughs, audio backpressure/recovery, output mute without muting the world, real local-feedback toggling, persistence and storage failures.

Screenshot review then identified undersized checkbox-label touch areas. The final CSS gives every comfort label and its disclosure summary at least a 44-pixel target, without changing the physical world or audio code. A focused six-test browser rerun passes after this change, checking all targets and horizontal bounds at 390×844 and 844×390, plus both input modes and storage/lifecycle cases. The full suite was not repeated after this isolated presentation adjustment. Both final full-page captures were inspected: labels and sliders fit without horizontal clipping, and the panel remains reachable through normal scrolling. Captures are retained under `docs/shots/preferences-touch-{390,844}-20261014.png`.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/settings-browser-20261014.json | `4065f7476ec4a7649fa36a5d3cdac9c509e057790704009c07fd112340bf3dff` |
| artifacts/settings-touch-final-20261014.json | `fad7d3471fe94a33a15bd8c9533aa9130ba89470a2c222856e9f0479542f042d` |
| artifacts/settings-build-audit-20261014.json | `09c6382b353795c01d16eae8cb8832118687fa77faa3aa846c682cb08f5db01e` |
| artifacts/settings-final-build-audit-20261014.json | `257dba55c3deb5d4b6dac0ca031adc51e349e09bbd4aaef2ab8fa17a8824790c` |

Both builds are development builds based on `956107926163c88b40323e3ce7982419225e7c73`, with changes recorded by their manifests. The full-suite build is 506,267 bytes, source fingerprint `ce682b1bc4fde9bd5eec6698f0c4ba83f185d60c297e8e33fcc6335c6d7f865d`, asset fingerprint `127f764345cbac7a7a8a236c8308aca39af9a53083a0868d4473386e47d1b43a`. The final targeted build is 506,403 bytes, source fingerprint `7745bb26a5cd75323180718b6820e6d64244449cfc3ec86cd96f24a694add607`, asset fingerprint `da12ed08bcdbc4679c2427b3e5e1ec8230ca1c8848ba75c5af2d0b73fba70817`. Both catalog audits find zero banned matches across 36 non-title string fields. No clean cumulative release, hardware performance or real-phone result is claimed.


October 15 tuning follow-up: Deep / sharp now supports thousandth steps, with large minus/plus controls for a little deeper/sharper adjustment. Direct pointer handling lets a second finger tune while Hum stays held; keyboard activation remains supported. Both real-phone Listening Room runs pass the added fine-tuning check and portrait/landscape bounds. [Exact evidence and remaining limits](AUDIO_GAMEPLAY.md#october-15--fine-touch-tuning). This is a transient input control, not a new stored preference.
