# Standing Wave

A browser stealth game where sound briefly reveals a dark, drowned monastery—and attracts something that hunts by listening.

## Status

Foundations are implemented: a static capability screen, real WebGPU/WebGL2 numerical probes, deterministic input/replay/data contracts and a verification ledger. The production CPU acoustic reference passed all six physics gates from a clean M1 checkout. A developer room now connects movement, collision, footsteps, clap and hum to the full solver. Audio, complete interactions, monster and campaign remain unfinished. Full PC and phone gameplay is required; current midrange Android Chrome and iPhone Safari are the mobile baseline.

The original three-colour GPU layout missed the bare-solver budget on both tested phones. Optimization now passes three sustained trials on each tested phone: iPhone 15 WebGPU at 72.5–72.8 batches/s and 16 ms p95, and Galaxy S23 FE WebGL2 at 73.2–74.7 batches/s and 14.4–15.4 ms p95. Physics and the 60 fps target are unchanged. See the [optimization evidence](docs/SOLVER_OPTIMIZATION.md) and preserved [baseline results](docs/PERFORMANCE_RESULTS.md). Full-game performance and representative device coverage remain unproven.

The **full physical solver** and added player/field comparison pass on both real phones, but the latest short diagnostics still miss budget: iPhone WebGPU 67.031 completed batches/s / 17 ms p95; Android WebGL2 26.850 / 39.4 ms. Layout/dispatch candidates, including two vector variants, did not justify replacing the default. The normal build includes `/bench.html` and `/room.html`; prototype control checks pass on both tested phones. M2 target performance and complete gameplay remain open. See the [dated optimization results](docs/FULL_SOLVER_OPTIMIZATION.md) and [full solver history](docs/FULL_SOLVER.md) for timing limitations and reproduction.

## Project documents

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
- [Room prototype](docs/ROOM_PROTOTYPE.md): implemented controls, player-to-field pipeline, physical-phone checks and unfinished gameplay.
- [Physics reference](docs/PHYSICS.md): update order, materials, absorbing halo, conservation and measurement definitions.
- [Solver optimization](docs/SOLVER_OPTIMIZATION.md): preserving the physical update while investigating layout and pass cost on both phones.
- [Real device testing](docs/REAL_DEVICE_TESTING.md): Android/iPhone testing routes, free cloud trials, secure origins and remaining coverage.

## Run and test

Use Node **24.19.0** and npm **11.17.0** (also pinned in `.node-version` and package metadata):

```sh
npm ci
npm run dev
```

Open the loopback URL printed by Vite. The current screen checks this device; it does not start a game. `?backend=webgpu`, `?backend=webgl2` and `?backend=none` force diagnostic paths. Ordinary browsing uses automatic selection.

```sh
npm run verify -- --milestone=M0
npm run verify
```

The first command checks the cumulative foundations scope. The second checks the full release and currently **fails as expected** because target performance, audio and gameplay gates remain outstanding. CPU physics and local GPU parity now pass. Both report the whole contract; missing work never becomes a pass or a hidden skip. Reports and command logs are under ignored `artifacts/verification/`.

Browser verification uses installed Google Chrome through Playwright, an isolated profile, the Chrome sandbox and the authorized SwiftShader WebGPU flags. Playwright's automatic `--enable-unsafe-swiftshader` ANGLE override is excluded because it conflicts with WebGPU adapter discovery on this tested Windows installation. This does not modify normal Chrome settings. A software result is not hardware/performance evidence. On a fresh machine, install Google Chrome before browser verification. Other browsers and real phones remain required later coverage, not inferred from Chrome emulation.

Individual commands: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:browser`. The browser suite serves the production build at the root and `/nested/standing-wave/`; it also checks storage denial, unavailable graphics, phone orientation and touch. Images are saved locally under ignored `docs/shots/`.

For the full acoustic developer benchmark, run `npm run build`, then `npm run preview` and open `/bench.html`. Select a backend, run the measurement and export JSON. It includes the full fixed grid and sensors but excludes gameplay, audio processing and geometry changes during timing. Short diagnostics remain separate from standard sustained trials.

The same built preview exposes `/room.html`. Enter the room to try keyboard/mouse or simultaneous touch movement and hum. This small authored development room preserves cell size, all three Float32 fields and 840 Hz simulation; it does not qualify the unchanged 704 × 576 performance target. See the [prototype guide](docs/ROOM_PROTOTYPE.md).

Current foundation-suite coverage: Windows Chrome 154 with software WebGPU/WebGL2, Linux Chrome 155 on a Colab NVIDIA G4 GPU, and Chrome-emulated phone layouts. The separate bare-solver benchmark now has sustained G4 measurements and physical-phone investigation; see the [dated results](docs/PERFORMANCE_RESULTS.md). That does not establish full-game phone acceptance or representative PC performance. Capability probes use actual operations, not browser-name assumptions. Real phone coverage is required by the release manifest.

Optional [Colab verification](tools/colab/README.md) runs a clean committed checkout through both M0 and full-release verification and downloads checksummed evidence. Actual G4 CUDA, hardware WebGPU compute and WebGL2 float readback have passed. H100 allocation returned HTTP 503; always try H100 first in future attempts. See the [testing record](docs/COLAB_TESTING.md) for suite outcomes and startup limitations. Server GPU results do not establish phone or target-PC performance.

The separate developer benchmark runs a 704 × 576 homogeneous GPU solver with 14 substeps per batch, comparing one and three sound components on WebGPU and WebGL2. Build with `npm run bench:build`, then use `npm run bench:serve` for manual device testing or `npm run bench:run -- --quick` for a short local diagnostic. The default automated run takes about 14 minutes. Its numerical checks and timing results are exploratory; they do not pass the full solver or game performance gates. See the [benchmark guide](docs/PERFORMANCE_PREFLIGHT.md) before interpreting results.

## Static deployment

`npm run build` produces `dist/`. Upload its complete contents with `index.html` at the chosen static host's entry point. Relative assets support nested paths. The current artifact has no external runtime requests and no server/API dependency. Offline caching, gameplay and audio arrive in later milestones; merely building this screen does not claim offline reload or a playable release. No public deployment is configured.

## Planned controls

PC: WASD move, Shift sneak, Space run, left-click clap, hold right-click and wheel to hum/adjust pitch, hold/release Q to throw, E interact. Phones receive equivalents for all seven input groups by M3; no feature is reserved for PC. Input cancellation is distinct from releasing a throw. Gameplay controls are not active on the foundation screen.

## Continuing development

Read SPEC, REQUIREMENTS, PLAN, DECISIONS and PROGRESS before continuing. Preserve every acceptance threshold and record actual verification results. Stop for user playtests after M3 (Listening Room) and M5 (chapters 1–3). Run `npm ci` and the scoped verifier from a separate clean checkout before claiming milestone evidence; keep full-release incompleteness visible.

Keep credentials, local sessions, generated media and test output out of Git. Captures belong under the ignored `docs/shots/` directory; commit textual verification summaries and reproducibility metadata.
