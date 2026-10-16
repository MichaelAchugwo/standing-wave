# Standing Wave

A browser stealth game where sound briefly reveals a dark, drowned monastery—and attracts something that hunts by listening.

Monster footsteps now respond to authored floor surfaces and retain the planted surface through complete-world restoration. [Focused checks](docs/ENCOUNTER.md#surface-dependent-monster-footsteps--october-15) pass on both local GPU backends and physical Android/iPhone devices; full campaign and performance acceptance remain open.

## Status

The [chapter-five draft](docs/CHAPTER5.md), a guarded echo chapel, is available at `room.html?draft=5`: a sound at the east gap draws the guard out of its choir corridor, so the player can slip up the quiet west aisle. Reckless bot runners are caught in 93 of 100 seeds with no escapes. This remains a development draft outside campaign progression; complete chapter and device acceptance are unfinished. To host a pushed build for your own phone, follow [Vercel phone playtests](docs/VERCEL.md).

The creature now [holds two head angles while listening](docs/MONSTER_LISTENING.md), allowing the ordinary second clap to resolve direction at all seven tested positions. That change's 42-world comparison reproduces 15,120 brain decisions; all 235 unit tests, 22 paired CPU level replays and both standard software GPU comparisons pass in its recorded regression. The chapter-three solution waits 0.8 seconds longer for the decoy to clear the passage. Reckless bots are caught in 100/100 trials per opening danger chapter, and four silent-player controls remain uncaught. The small echo fixture's paired paths differ by at most 0.105 m; the subsequent large hall above provides a stronger interaction. Real-phone verification of this behavior remains pending.

Weak received sounds now use a [uniform display exposure curve](docs/REVEAL_EXPOSURE.md), with local GPU readback and ordinary desktop/touch opening routes verified. The longer corner candidate is now a playable [folded-passage draft](docs/CHAPTER4.md), opened with `room.html?draft=4`: deep humming wakes the distant creature while a clap leaves it asleep. Its authored solution and exported desktop/touch routes complete in paired CPU runs without hunts/captures; both local GPU backends also pass independent full-world and restore checks. Full chapter acceptance remains open. Sauce credentials work, but the latest public-phone allocation was rejected for zero concurrency, so this draft has no real-phone pass.

Three opening chapters are playable, with a blind listening creature, physical stone distractions and field-derived stereo audio. The Listening Room also exposes all seven input groups, throwing/pickup, hiding, a pressure-driven rattle and a physical dripping pipe. The latest full unit run passed 300 tests (merged `main` at `1b0cd70`, October 16); chapter-four and direction checks retain their separate evidence and limitations. The Listening Room prototypes now include [pressure-driven glass](docs/GLASS.md), shared collision/navigation updates and complete world checkpoints. The authored glass route matches the CPU on both software GPU backends; keyboard/touch demonstrations and the earlier shipped-level exit replays pass. The earlier Bell Room full regression passed 40 tests with one known software WebGPU canvas skip. [Save and Continue](docs/SAVES.md) remembers reached hall entrances, and audio delivery waits for consumer capacity without dropping field samples. [Comfort and sound preferences](docs/SETTINGS.md) persist brightness, colours, output volume and local feedback; six focused browser checks also pass after enlarging their touch targets. [Direction and echoes](docs/DIRECTION.md) now resolve all 200 fixed trials in fresh measurements: 0.628° open median and 1.658° echo median, a 2.64× ratio. The [reflector-layout record](docs/ECHO_LAYOUTS.md) preserves failed candidates and the required saved-ear audit; playable chapel behavior remains unfinished. [Physical masking](docs/MASKING.md) detects the same ordinary footstep alone and masks it beside machinery in all eight phases, with independent ear replay. The [information-boundary fixture](docs/HONESTY.md) also passes 5,200 paired brain-state comparisons and positive hearing controls. These measurements enter the verifier; clean cumulative qualification remains pending. [Ambient development](docs/AMBIENT.md) and [danger/fairness diagnostics](docs/BOT_TESTING.md) retain exact evidence and limits. Real-phone validation of these changes remains pending.

The separate [Bell Room](docs/BELLS.md), linked from the Listening Room or opened with `room.html?bell=1`, adds a passive ringing cavity and a sound-operated door. Its ordinary CPU solution opens the passage and exits; silent/detuned controls stay blocked, and complete restoration reproduces every sample and final field. The earlier six-room/chapter replay matrix matched across fresh processes. The earlier Bell Room full regression passed 40 tests with one known software WebGPU display skip; both Bell Room playthroughs pass again after the final navigation and touch-target changes. This is a safe prototype for later campaign integration, not a completed chapter 7.

[Keyboard controls](docs/KEY_CONTROLS.md) now offers saved main/secondary bindings, conflict recovery and defaults. Opening/editing the panel pauses play and cancels unfinished throws. Keyboard clap, pitch adjustment and pause supplement the existing mouse/touch controls; all use the same physical commands. All eleven final remapping, focus, campaign and glass browser checks pass after removing closed-panel option overhead. The preceding full run retained four timeouts; its failures and the targeted follow-up are documented.

The [hand-bell rehearsal](docs/HAND_BELL.md), linked as **Try the hand bell** or opened at `room.html?handbell=1`, adds a placed passive ringing item. Hold Q or **Place bell**, aim at nearby clear floor and release. Its one finite strike enters the same field heard by the player; the cavity continues ringing after the source ends. Cancellation and blocked placement keep it carried. Placement updates collision and the resident GPU field, and version-6 world snapshots retain item ownership and ringing. The safe rehearsal has no creature. A separate measured encounter draws the listener toward its strike, although sustained attention to free ringing remains unproven.

The [chapter-seven chamber and gallery](docs/CHAPTER7.md), opened with `room.html?draft=7`, connects an enclosed ringing cavity and sound-operated door to a glass gallery, with a carried bell and moving listener in one physical world. Ordinary desktop/touch routes open the pane, exit and restart, and their exported inputs reproduce on CPU without hunts/captures. In browser runs the touch route passes since the contact slide; the desktop route usually fails because the hunting creature's cry can break the gallery glass first ([CHAPTER7.md](docs/CHAPTER7.md)). Both software GPU backends pass the full-world numerical/decision comparison and four restores. The earlier first-chamber reports remain separate. It is a draft outside Continue and the chapters 1–3 progression; the rest of chapter 7 and intervening chapters remain unfinished.

[Sound captions](docs/CAPTIONS.md) can now be enabled in **Comfort and sound**. They describe player, creature and room sounds from the actual player-ear samples, including which ear hears more. They work with output muted, clear on pause/restart, and retain the preference across reloads. Old comfort settings migrate without losing their values. Specific sound recognition and human/real-phone accessibility review remain open.

The CPU reference previously passed all six physics gates from a clean M1 checkout. The latest clean cumulative ledger remains the earlier 117-unit/13-browser/18-gate result, separate from subsequent development checks; M3 and release acceptance remain incomplete. Perception qualification, audio polish, full lifecycle/fairness coverage and chapters 4–9 still need work. Further 60 fps optimization is deferred under the October 14 user instruction; failed performance gates remain visible. Full PC and phone gameplay is required; current midrange Android Chrome and iPhone Safari are the mobile baseline.

The original three-colour GPU layout missed the bare-solver budget on both tested phones. Optimization now passes three sustained trials on each tested phone: iPhone 15 WebGPU at 72.5–72.8 batches/s and 16 ms p95, and Galaxy S23 FE WebGL2 at 73.2–74.7 batches/s and 14.4–15.4 ms p95. Physics and the 60 fps target are unchanged. See the [optimization evidence](docs/SOLVER_OPTIMIZATION.md) and preserved [baseline results](docs/PERFORMANCE_RESULTS.md). Full-game performance and representative device coverage remain unproven.

The dated October 12 **full physical solver** and moving-player/ear comparisons passed on both real phones, but the latest short optimization candidates still miss budget: iPhone WebGPU rows2 at 62.843 completed batches/s / 18 ms p95; Android WebGL2 lean at 23.949 / 47.9 ms. Same-allocation baseline bookends remain in the reports; defaults are unchanged. The normal build includes `/bench.html` and `/room.html`. Those real-phone room tests exercised audio activation, touch interactions and ordinary completion; audio underruns remained. They do not qualify the later monster/campaign changes. M2 target performance and complete gameplay remain open. See the [dated optimization results](docs/FULL_SOLVER_OPTIMIZATION.md) and [audio/gameplay record](docs/AUDIO_GAMEPLAY.md).

The [temporary cloak](docs/CLOAK.md) is available through **Try the cloak** in the quiet room. It muffles new player sounds for ten simulation seconds, supports keyboard/touch use, and restores with the complete room checkpoint. The [Pump Hall prototype](docs/MACHINE_ROOM.md), available through **Try the pump hall**, now combines the cloak, machinery and a freely moving creature with ordinary keyboard/touch play and complete restoration. Eight focused browser checks and sixteen paired CPU exit replays pass. Matched controls demonstrate masked footsteps, but escape is also possible with the pump off; the chapter-six challenge is still unfinished.

The October 15 [physical-phone follow-up](docs/AUDIO_GAMEPLAY.md#october-15--fine-touch-tuning) now passes fourteen Listening Room checks on Galaxy S23 FE and iPhone 15, including actual touch pickup, simultaneous hum/pitch, fine adjustment with a second finger, portrait/landscape controls, audio pause/resume and ordinary exit. It fixes an Android short-landscape overflow and corrects an iPhone test gesture. Full campaign, offline/settings/captions, audible quality and 60 fps acceptance remain open.

## Project documents

Chapter 4's original failed geometry remains in the [investigation record](docs/DEEP_SHARP.md). The separate [folded-passage draft](docs/CHAPTER4.md) now demonstrates the contrast with a moving creature; it remains outside campaign progression while discovery, pacing and acceptance are unfinished.

Six additional enclosure layouts and a pitch sweep also fail that lesson. Their 66 full physical worlds and independent replay of 59,400 hearing observations are documented; production sources, hearing rules and the playable campaign remain unchanged.

The [authored opening](docs/CAMPAIGN.md) starts from the title screen: Arrival leads to Behind the bars and [Fallen stones](docs/DECOYS.md). The third hall uses a physical stone decoy to free a passage; actors can no longer walk through each other. All three chapters and all three prototypes have ordinary-input solutions. The [listener test encounter](docs/ENCOUNTER.md) remains at `/room.html?encounter=1`. Perception qualification, later chapters, full campaign fairness and real-phone acceptance remain unfinished. The Windows software WebGPU presentation limitation is retained separately from numerical parity.

- [Specification](docs/SPEC.md): the original brief, preserved verbatim.
- [Implementation plan](docs/PLAN.md): milestone tasks, architecture, acceptance gates and review checkpoints.
- [Decisions](docs/DECISIONS.md): proposed technical choices, calculations, sources and open questions.
- [Progress](docs/PROGRESS.md): completed work, verification and next steps.
- [Accepted requirements](docs/REQUIREMENTS.md): later user instructions, including full phone support, take precedence over the original desktop-first brief.
- [Verification](docs/VERIFICATION.md): exact gates, evidence and scoped reporting.
- [Colab testing](docs/COLAB_TESTING.md): remote GPU setup, evidence, limitations and troubleshooting, with an [operator runbook](tools/colab/README.md).
- [Early GPU feasibility](docs/PERFORMANCE_PREFLIGHT.md): a full-size bare-solver benchmark before M1, with explicit performance limits.
- [Measured performance](docs/PERFORMANCE_RESULTS.md): dated G4 and physical-phone evidence, failures, cleanup and unresolved target coverage.
- [Full GPU integration](docs/FULL_SOLVER.md): production solver, parity, complete acoustic workload and limitations.
- [Listening Room review](docs/LISTENING_ROOM_REVIEW.md): playable scope, local captures and assessment against the six design rules.
- [Room prototype](docs/ROOM_PROTOTYPE.md): implemented controls, player-to-field pipeline, physical-phone checks and unfinished gameplay.
- [Audio and gameplay](docs/AUDIO_GAMEPLAY.md): moving ears, DSP, input/exit evidence, audio failures and remaining coverage.
- [Monster development](docs/MONSTER.md): isolated acoustic hearing/behavior, fairness contract, physical diagnostics and integration gaps.
- [Playable encounter](docs/ENCOUNTER.md): ordinary gameplay, integrated checkpoint/replay evidence, respawn and current limitations.
- [Campaign opening](docs/CAMPAIGN.md): authored maps, normal progression, input replays and remaining chapter/platform work.
- [Decoy chapter](docs/DECOYS.md): physical actor contact, the stone/no-throw comparison and full CPU/GPU encounter checks.
- [Danger and fairness diagnostics](docs/BOT_TESTING.md): fixed reckless seeds, silent-player challenges, the revised shared hall and retained failures.
- [Physical ambience](docs/AMBIENT.md): authored drips, provisional machinery, phase restoration and numerical/browser evidence.
- [Machine masking](docs/MASKING.md): four matched physical controls, ordinary footsteps, eight machine phases and independent ear/decision replay.
- [Direction qualification](docs/DIRECTION.md): fresh 200-case open-room measurements, boundary controls, retained echo failures and cumulative ledger integration.
- [Monster information boundary](docs/HONESTY.md): dependency audit, rejected payload channels and paired production-adapter states with positive hearing controls.
- [Lattice hearing](docs/LATTICE_HEARING.md): retained open-layout failures and a corridor candidate validated with fresh point-source solves; gameplay qualification remains pending.
- [Physics reference](docs/PHYSICS.md): update order, materials, absorbing halo, conservation and measurement definitions.
- [Solver optimization](docs/SOLVER_OPTIMIZATION.md): preserving the physical update while investigating layout and pass cost on both phones.
- [Real device testing](docs/REAL_DEVICE_TESTING.md): Android/iPhone testing routes, free cloud trials, secure origins and remaining coverage.

## Run and test

Use Node **24.19.0** and npm **11.17.0** (also pinned in `.node-version` and package metadata):

```sh
npm ci
npm run dev
```

Open the loopback URL printed by Vite, then choose **Enter the monastery**. `?backend=webgpu`, `?backend=webgl2` and `?backend=none` force diagnostic paths; an available selected graphics backend follows the campaign link. Ordinary browsing uses automatic selection. On this Windows VPS use WebGL2 for canvas presentation. Run `npm run build` and `npm run preview` for gameplay with its required build manifest.

```sh
npm run verify -- --milestone=M0
npm run verify
```

The first command checks the cumulative foundations scope. The second checks the full release and currently **fails as expected** because target performance, audio and gameplay gates remain outstanding. CPU physics and local GPU parity now pass. Both report the whole contract; missing work never becomes a pass or a hidden skip. Reports and command logs are under ignored `artifacts/verification/`.

Browser verification uses installed Google Chrome through Playwright, an isolated profile, the Chrome sandbox and the authorized SwiftShader WebGPU flags. Playwright's automatic `--enable-unsafe-swiftshader` ANGLE override is excluded because it conflicts with WebGPU adapter discovery on this tested Windows installation. This does not modify normal Chrome settings. A software result is not hardware/performance evidence. On a fresh machine, install Google Chrome and run `npx playwright install ffmpeg` before browser verification; FFmpeg records the ordinary gameplay test. Other browsers and real phones remain required later coverage, not inferred from Chrome emulation.

Individual commands: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:browser`. The browser suite serves the production build at the root and `/nested/standing-wave/`; it also checks storage denial, unavailable graphics, phone orientation and touch. Images and a silent gameplay video are saved locally under ignored `docs/shots/`. `npm run test:gameplay` independently executes the actual CPU solver and hash-bound room solution in two fresh processes.

For the full acoustic developer benchmark, run `npm run build`, then `npm run preview` and open `/bench.html`. Select a backend, run the measurement and export JSON. It includes the full fixed grid and sensors but excludes gameplay, audio processing and geometry changes during timing. Short diagnostics remain separate from standard sustained trials.

The same built preview exposes `/room.html`. Enter starts audio from your gesture. Try clap, movement/hum, throwing, nearby pickup, hiding in moss/water and Interact at the exit arrow. Restart returns to the entry and can recover a lost graphics context. This small authored development room preserves cell size, all three attribution classes, all five Float32 acoustic fields and 840 Hz simulation; it does not qualify the unchanged 704 × 576 performance target. See the [prototype guide](docs/ROOM_PROTOTYPE.md). Build scripts avoid a diagnosed optional Windows mapped-drive lookup hang. Local Chrome 155 launches again; current reveal, layout, initialization-race and ordinary-exit checks pass. Changed code still needs phone retesting: the saved Sauce credential cannot be decrypted, and the user will reconnect later.

Current foundation-suite coverage: Windows Chrome 154 with software WebGPU/WebGL2, Linux Chrome 155 on a Colab NVIDIA G4 GPU, and Chrome-emulated phone layouts. The separate bare-solver benchmark now has sustained G4 measurements and physical-phone investigation; see the [dated results](docs/PERFORMANCE_RESULTS.md). That does not establish full-game phone acceptance or representative PC performance. Capability probes use actual operations, not browser-name assumptions. Real phone coverage is required by the release manifest.

Optional [Colab verification](tools/colab/README.md) runs a clean committed checkout through both M0 and full-release verification and downloads checksummed evidence. Actual G4 CUDA, hardware WebGPU compute and WebGL2 float readback have passed. H100 allocation returned HTTP 503; always try H100 first in future attempts. See the [testing record](docs/COLAB_TESTING.md) for suite outcomes and startup limitations. Server GPU results do not establish phone or target-PC performance.

The separate developer benchmark runs a 704 × 576 homogeneous GPU solver with 14 substeps per batch, comparing one and three sound components on WebGPU and WebGL2. Build with `npm run bench:build`, then use `npm run bench:serve` for manual device testing or `npm run bench:run -- --quick` for a short local diagnostic. The default automated run takes about 14 minutes. Its numerical checks and timing results are exploratory; they do not pass the full solver or game performance gates. See the [benchmark guide](docs/PERFORMANCE_PREFLIGHT.md) before interpreting results.

## Static deployment

`npm run build` produces `dist/`. Upload its complete contents with `index.html` at the chosen static host's entry point. Relative assets support nested paths. The current artifact has no external runtime requests and no server/API dependency. After a connected visit, wait for **Ready to play offline on this browser** before disconnecting. Updates wait until all game tabs close; denied or evicted browser storage can prevent offline loading. See [offline play and hosting](docs/OFFLINE.md). The room includes procedural audio and prototype gameplay; the full campaign and real-phone release qualification remain unfinished. This is not a release build. Pushes to `main` deploy automatically to a public Vercel playtest site, https://standing-wave-eta.vercel.app ([VERCEL.md](docs/VERCEL.md)).

## Room controls

PC: WASD/arrows move, Shift sneak, Space run, left-click clap, hold right-click and wheel to hum/adjust pitch, hold/release Q to throw toward the pointer, E interact. Phones have a direction pad, Sneak/Run, Clap, Hum/pitch slider, hold/drag/release Throw and Pick up / hide / use. Input cancellation is distinct from releasing a throw. Gameplay controls are active on `/room.html`, not the foundation screen.

## Continuing development

Read SPEC, REQUIREMENTS, PLAN, DECISIONS and PROGRESS before continuing. Preserve every acceptance threshold and record actual verification results. Prepare M3 and M5 review builds and evidence while continuing under the October 14 standing authorization; do not claim human playtest approval. Run `npm ci` and the scoped verifier from a separate clean checkout before claiming milestone evidence; keep full-release incompleteness visible.

Keep credentials, local sessions, generated media and test output out of Git. Captures belong under the ignored `docs/shots/` directory; commit textual verification summaries and reproducibility metadata.


Local audio-test environment: if the VPS Remote Audio endpoint leaves Chrome's audio clock stalled, explicitly set `SW_AUDIO_OUTPUT=fake` for Playwright. It uses Chromium's fake output stream and records that choice in browser evidence; it does not prove speaker output, audio latency or phone compatibility. Omit the variable for normal output. The game itself does not silently mute or bypass field-derived audio to make tests pass.
