Paste everything from section 0 down into the first message of a new Codex task, in an empty GitHub repo. Pick the strongest model and the highest reasoning setting available. The agent saves the brief into the repo as docs/SPEC.md, so later sessions can pick up where it left off.
• Platform assumption: desktop-first (keyboard and mouse), with phones as a stretch milestone. To make phones a day-one target, edit section 3 and move touch controls into Milestone 3.
• Your two checkpoints: it stops after Milestone 3 (the playable toy) and after Milestone 5 (the first three chapters). Play the build, then reply "go" or give notes.
• If a later session drifts: start it with "Re-read docs/SPEC.md, docs/PLAN.md and docs/PROGRESS.md, then continue from the next unchecked task."
0. Your role and ground rules
You are the lead engineer, game designer and QA for Standing Wave (working title), a browser game. You will build it autonomously across many sessions. Plan, build in vertical slices, test everything, and never claim something works until you have run it.
Before writing any code:
1. Save this entire brief, verbatim, to docs/SPEC.md. It is the source of truth. Re-read it at the start of every session and after any context reset.
2. Create docs/PLAN.md (milestones broken into checkbox tasks), docs/DECISIONS.md (each non-obvious choice, with its reasoning and numbers) and docs/PROGRESS.md (a running log: what was done, how it was verified, what's next, known issues).
3. Start Milestone 0.
Ground rules, non-negotiable:
• The gates in section 9 are the contract. Never delete, weaken, skip or loosen a gate, and never special-case code to pass a test scenario.
• If you believe a gate is wrong, leave it in place. Explain why in DECISIONS.md and flag it in your milestone report.
• A milestone is done only when npm run verify passes on a clean checkout. Record the run summary in PROGRESS.md.
• No silent stubs or placeholder features. Anything unfinished goes under "Known issues" in PROGRESS.md.
• If your environment cannot do something (for example, no WebGPU adapter in headless Chrome), say so. Report the affected tests as skipped with the reason, never as passed.
• Commit after every completed task, with a clear message.
• Propose five player-friendly titles in DECISIONS.md. I will pick one later.
1. The game, as a player sees it
It's pitch black. Every sound you make lights up the world for a moment, but something down here hunts by sound. Clap to see. Tiptoe to hide. Throw a stone to send it the wrong way.
That pitch must be true within the first minute of play. A stranger must understand it without reading anything.
• Setting (develop it, keep the spirit): a drowned monastery cut into a sea cliff. The monks built bells, forests of organ pipes and echoing halls to keep something asleep. It has woken. You came down looking for someone.
• Tone: tense, beautiful, melancholy. Fear comes from sound and anticipation, not gore or jump-scare spam.
• Story: told through the environment and a handful of short found notes. No cutscenes or text walls.
• Length: nine chapters, 60 to 90 minutes for a first playthrough.
2. Under the hood: the sound is real
Sound is a real 2D wave simulation running on the GPU every frame. Every footstep, clap, hum, thrown stone, dripping pipe and monster movement is a source in one shared pressure field.
Nothing about sound is faked or scripted. What the player sees, what the player hears and what the monster hears all come from that one field. Every sound-triggered mechanism (a door, a bell, breaking glass) reads the field too, never a scripted trigger.
Because the world is consistent, players will invent tricks nobody designed, such as bouncing a sound off a wall to lure the monster away. That is the point. The player never needs to understand any of the physics (see section 5).
3. Platform and constraints
• Hosting: static only (itch.io, GitHub Pages, Cloudflare Pages). No server, no accounts, no runtime CDN. Bundle everything so the game works offline after first load.
• Devices: desktop-first, keyboard and mouse, gamepad nice-to-have. Touch and phones are a stretch milestone (M8); make no choice that rules them out.
• Browsers: current Chrome, Edge, Firefox and Safari. WebGPU is the primary path. A WebGL2 fallback runs the same simulation (fragment-shader ping-pong on float render targets). With neither available, show a friendly message.
• Stack: TypeScript (strict), Vite, Vitest, Playwright, ESLint. No heavyweight game engine. Small libraries are fine if justified in DECISIONS.md.
• No cross-origin isolation: don't depend on SharedArrayBuffer, because GitHub Pages can't set the required headers. Feed the AudioWorklet through its MessagePort.
• Storage: wrap all browser storage in try/catch. The game must still run when storage is unavailable.
• Budgets: initial download ≤ 15 MB. First interaction ≤ 5 s on broadband. 60 fps at 1080p on an integrated laptop GPU (Intel Iris Xe or Apple M1 class).
• Assets: visuals are procedural. Any audio or image assets must be original, generated or CC0, and recorded in CREDITS.md.
4. Controls and player verbs
Seven inputs at most, shown once as icons at the start.
Input
Action
WASD
Move. Normal walking makes some noise.
Shift (hold)
Sneak: slow and quiet.
Space (hold)
Run: fast and loud.
Left click
Clap: a sharp burst. Crisp detail nearby, fades fast.
Right click (hold) + mouse wheel
Hum: a steady tone. The wheel slides it from deep to high.
Q (hold, then release)
Throw a carried stone or bottle at the cursor. It makes a decoy sound where it lands.
E
Pick up, hide, interact.
• Deep hums carry far and reach around corners but look blurry. High hums and claps are crisp but short-ranged.
• While humming, a simple needle (no numbers) shows when something nearby starts to rattle.
• Hiding means crouching in moss, curtains or shallow water, which muffles your sounds.
• Later items, at most one per chapter: a muffling cloak (temporarily quieter) and a hand bell (a placeable decoy that rings for a long time).
• Every item works through the simulation. Nothing ever switches sound off.
5. Design rules for normal players
1. No physics words anywhere the player can see: wave, frequency, Hz, resonance, diffraction, interference, band gap, decibel. Use plain words: loud, quiet, deep, sharp, echoey, muffled, rattle. A test enforces this (section 9.4). The game's title is exempt.
2. Teach without text. Each new idea gets one safe room where the player discovers it by doing, the way Portal introduces each idea. No tutorial pop-ups.
3. One new idea per chapter, then combine them.
4. Readable at a glance. The player's sounds, the monster's sounds and world sounds each have a distinct color. Danger always has a tell before it can hurt you.
5. Fast, fair failure. Respawn in ≤ 2 s, with checkpoints ≤ 90 s of play apart. The monster can never catch a player it hasn't heard.
6. A toy first. Clapping in an empty room should already be delightful.
6. Technical design
6.1 Sound simulation
• A 2D scalar acoustic field on a uniform grid with explicit time stepping (for example, a staggered pressure-velocity FDTD scheme). Your choice; justify it in DECISIONS.md.
• Choose cell size, in-game speed of sound and time step so that:
    ◦ the shortest gameplay wavelength spans at least 10 cells;
    ◦ the time step is at most 70% of the stability (CFL) limit;
    ◦ a level can reach about 50 m × 40 m;
    ◦ the frame budget in section 3 holds.
• Starting point: speed of sound 25 to 35 m/s (slowed so players can watch and outrun wavefronts), cells of 5 to 8 cm. Record the arithmetic.
• Simulation resolution is fixed per level and identical on every device. Quality tiers change rendering only, so gameplay never differs between machines.
• Materials, painted per cell: stone (strongly reflective), metal (reflective, rings), moss and curtains (absorbing), water (partly reflective), glass (breakable), open air.
• Map edges absorb outgoing sound (a perfectly matched layer or equivalent). No echoes off the edge of the world.
• Sources: impulses with shaped spectra (clap, footsteps, impacts), a continuous tone with player-controlled pitch (hum), and looping ambience (drips, machinery, wind). Footsteps are louder when running, on metal and in water.
• Bells are resonant cavities: they build up when hummed at their note and keep ringing afterwards. Glass breaks when the local sound level stays above a threshold.
• Fixed timestep, decoupled from rendering. Seeded RNG. No wall-clock time in game logic.
• A CPU reference implementation of the same solver, in Float32 to match the GPU. Tests use it as the correctness oracle.
• Record ear samples (player and monster) on the GPU every substep and read them back once per frame.
6.2 What the player sees
• Darkness by default. Surfaces glow where recent sound energy reached them, fading over 1 to 2 s, so a clap reveals a room briefly.
• Wavefronts are thin, subtle rings colored by source: player pale cyan, monster red-orange, world amber. Each material looks distinct when lit.
• A hidden debug "lab view" on the backtick key: raw field, monster ears and beliefs, frame timings.
• Options: colorblind palettes, reduced flashing, brightness.
6.3 What the player hears
• The world's sound is the field itself, sampled at the player's two ears for stereo.
• In-game frequencies are low, so map them up into the audible range while keeping timing and direction. Frequency shifting, pitch shifting or field-driven synthesis are all acceptable; justify your choice. The intended result is a dark, muffled, eerie bed.
• Crisp local foley sits on top for the player's own actions, so controls feel responsive.
• A click-to-start screen, because browsers block audio until the player interacts, with a headphones recommendation.
• Pause simulation and audio when the tab is hidden.
6.4 The monster
• It is blind. It knows only what reaches its two ears: each tick it receives field samples from two points on its head.
• It never receives the player's position or any other privileged world state. Enforce this in the module structure and with a test.
• Perception:
    ◦ detect sounds against a running noise floor, so loud machinery masks the player naturally;
    ◦ estimate direction from the arrival-time difference between its ears;
    ◦ turn its head to resolve front-back confusion;
    ◦ estimate distance roughly from loudness;
    ◦ remember where it thinks sounds came from, with uncertainty.
• Place the ears far enough apart that the arrival-time difference spans many simulation steps. Record the numbers.
• Behavior: sleep, listen, investigate, hunt, search, return. Each state has a clear audible or visible tell.
• It pathfinds on the walkable grid. Its own movement makes sound, so it lights the world and the player can track it.
• It cannot attack without entering hunt because of something it heard.
6.5 Levels and chapters
• Levels are data (JSON plus per-cell material maps), loaded by both the game and the test runner.
• Every level ships with a recorded solution replay (an input log) that completes it without the monster entering hunt.
• Chapters, one new idea each:
    1. Clap: darkness; clapping reveals the room; find the way out. No monster.
    2. It hears you: the monster appears behind bars. Learn that it reacts to your sounds, then sneak past.
    3. Decoys: throw stones to lure it away.
    4. Deep and sharp: deep hums reach around corners; sharp claps don't.
    5. Echo halls: big echoey chapels confuse it. Use echoes to escape.
    6. Machines: hide your footsteps inside loud machinery.
    7. Bells: hum a bell's note until it rattles and rings, to open doors, shatter glass or ring a distraction across the map.
    8. The pipe forest: a lattice of pipes swallows the dull thud of your footsteps but lets the monster's shriek through.
    9. Finale: use everything to ring the great bell's note and put it back to sleep while it hunts you.
• The Milestone 3 sandbox stays in the game as an unlockable "Listening Room".
7. Milestones
Work through these in order. Two of them end with a checkpoint where you stop and wait for me.
1. M0 Foundations: repo, tooling, docs, and npm run verify (lint, typecheck, unit tests, physics gates, Playwright). Capability detection for WebGPU, WebGL2 or neither. A deployable static build.
2. M1 Physics core: the CPU reference solver and every gate in 9.1. No gameplay until these pass.
3. M2 GPU: the WebGPU solver, the WebGL2 fallback, the parity gates, a /bench.html benchmark page and quality tiers.
4. M3 The toy: darkness rendering, movement, clap, hum, throw, the audio pipeline and click-to-start, all in the Listening Room. Checkpoint: stop and give me a playable build, a short screen capture and an honest self-review against section 5. Wait for my go-ahead.
5. M4 The monster: perception, behavior and the gates in 9.2.
6. M5 Vertical slice: chapters 1 to 3 complete, with solution replays and the gates in 9.3. Checkpoint: stop for my review.
7. M6 Content: chapters 4 to 9, including bells, the pipe forest and the finale.
8. M7 Polish: menus, settings, save and continue, accessibility options, captions for key sounds, a performance pass on the lowest tier, bundle size, credits.
9. M8 Stretch, only after M7 is green: touch controls for phones; an optional microphone mode (clap or shush into your mic, permission requested, never required, audio never leaves the device); a level editor with levels shared as URL links.
At the end of every milestone, report what the player can now do, the gate results, screenshots or captures saved under docs/shots/, known issues and what's next.
8. Self-play testing
Use Playwright to play the game in a real browser. Run the solution replays, record screenshots and short videos, and fail on any console error.
Look at your own screenshots and critique them like a demanding art director before calling a milestone done. For every new room, ask: would a first-time player know what to do within 60 seconds, without text?
9. Gates
Every gate is automated and runs in npm run verify.
9.1 Physics (CPU reference)
• Wave speed: a pulse with peak wavelength ≥ 20 cells travels within 1% of the configured speed, along an axis and along a diagonal.
• Double slit: the first two interference maxima match sin θ = mλ/d within 3%, measured on an arc at least 10× the slit spacing away.
• Pipe forest: a square lattice of rigid pipes with spacing a, at least 6 rows deep, shows a transmission dip. Its center is within ±20% of the frequency whose wavelength is 2a. It is at least 10 dB deeper than transmission at 0.6× that frequency.
• Absorbing edges: under 1% of incident energy reflects back, at normal and 45° incidence.
• Stability: in a closed rigid box with no absorption, total energy drifts under 1% over 100,000 steps, with no upward trend. No NaN values, ever (asserted in debug builds).
• Materials: normal-incidence amplitude reflection is ≥ 0.9 for stone and ≤ 0.3 for moss. Document every measured value.
9.2 Monster perception (scripted scenarios on the CPU reference)
• Open room: with no echoes and one source ≥ 10 dB above the noise floor, median direction error is ≤ 10° over 200 trials.
• Echo hall: median direction error is at least twice the open-room value, so echoes genuinely confuse it.
• Masking: a footstep detected in silence goes undetected next to a loud machine.
• Pipe forest: a sound at the dip frequency behind the lattice goes undetected. The same sound at 0.6× that frequency is detected.
• Honesty: an architecture test proves perception and behavior code never import or receive the player's position or other privileged state.
9.3 Gameplay
• Every level's solution replay completes the level without the monster entering hunt.
• A reckless bot (full speed, clapping every second) is caught in at least 90% of 100 seeded runs of chapters 2 to 9.
• A frozen bot that never moves or makes a sound is never caught.
• Replays are deterministic on the CPU reference: the same seed and inputs give the same final state hash.
9.4 Platform
• GPU-CPU parity: after 1,000 steps of a standard scene, the maximum difference is ≤ 0.1% of peak amplitude, for WebGPU and WebGL2 separately. With no adapter in the test environment, report skipped with the reason.
• Performance: /bench.html reports simulation and render time per frame, with a pass or fail against 60 fps (p95 frame time ≤ 16.7 ms). Run it in your environment and record the numbers; I will run it on target hardware.
• Banned words: built UI strings and level text contain none of the words listed in section 5.
• Size and network: bundle ≤ 15 MB, and no runtime network requests except same-origin assets.
• Console: zero console errors in a full Playwright run of chapters 1 to 3, extended to every chapter once M6 lands.
10. Definition of done
• Every gate is green, and chapters 1 to 9 are playable start to finish.
• A first-time player can start within 10 seconds of the page loading, without reading anything.
• npm run build produces a static dist/ ready for itch.io, GitHub Pages or Cloudflare Pages.
• A README with controls, how to run and how to deploy; CREDITS.md; all four docs current.
Start now with Milestone 0. Before writing code, fill in PLAN.md and record your first decisions in DECISIONS.md.