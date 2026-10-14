# Credits and provenance

Arrival, Behind the bars and Fallen stones use original authored per-cell geometry/material/floor maps and original short inscription text. No external level, visual or audio asset was used for the opening halls.

All current visual elements are original procedural CSS, Canvas/GPU drawing and an original hand-authored SVG. The current build uses local system fonts and no downloaded imagery, audio, remote fonts or runtime libraries. Room audio is original synthesis: the simulated stereo ear pressure modulates a carrier in the AudioWorklet, with separate short synthesized feedback for the player's own clap and footsteps. No recorded sound asset is used.

The seeded RNG implements xoshiro128** 1.1, based on the public-domain reference by David Blackman and Sebastiano Vigna: https://prng.di.unimi.it/xoshiro128starstar.c . The TypeScript implementation is checked against the reference sequence. The repository uses its own deterministic seed mixer, recorded in the implementation.

The listener silhouette is original procedural Canvas drawing. Its footsteps and state-change sounds use original Hann-windowed tone sources injected into the physical field; they are heard through the same player-ear synthesis, with no recorded or downloaded monster audio.

The pipe and machinery source tables are original synthesis. Drips use the existing Hann burst; the motor combines six fixed tones with seeded phases and a smooth startup. They enter the world field and use the same stereo ear/audio path. The phase seed uses the explicitly recorded 32-bit linear recurrence in `src/world/ambient.ts`, independently of the gameplay RNG. No recorded ambient media is used.

The Bell Room, its metal-filled cavity and door geometry are original authored content. Its ringing is stored acoustic field energy excited by the player's normal hum, rendered through the existing stereo pressure synthesis. No bell recording, downloaded image or additional sound-generation library is used. Glass and metal surface marks are original Canvas drawing.

Development tools are pinned in `package-lock.json`: TypeScript, Vite, Vitest, ESLint/typescript-eslint, Playwright, tsx and type definitions. These tools are not runtime CDN dependencies. Their upstream licenses remain in installed package metadata; review licenses when adding dependencies or distributing material from them.

Before introducing any image/audio asset, record its author, source URL or generation provenance, license and modifications here. Accept only original, generated or CC0 media under the project brief. Keep generated captures, confidential evidence, credentials and session data out of Git.
