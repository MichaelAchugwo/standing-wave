# Standing Wave

A browser stealth game where sound briefly reveals a dark, drowned monastery—and attracts something that hunts by listening.

## Status

Repository setup and implementation planning are complete. There is no playable build or application code yet, and no implementation milestone has passed verification.

## Project documents

- [Specification](docs/SPEC.md): the original brief, preserved verbatim.
- [Implementation plan](docs/PLAN.md): milestone tasks, architecture, acceptance gates and review checkpoints.
- [Decisions](docs/DECISIONS.md): proposed technical choices, calculations, sources and open questions.
- [Progress](docs/PROGRESS.md): completed work, verification and next steps.

The planned stack is strict TypeScript, Vite, WebGPU with a WebGL2 fallback, Web Audio, Vitest and Playwright. Tooling and run commands will be added during M0.

## Continuing development

Read all four project documents before continuing. Preserve every acceptance threshold and record actual verification results. Stop for user playtests after M3 (Listening Room) and M5 (chapters 1–3).

Keep credentials, local sessions, generated media and test output out of Git. Captures belong under the ignored `docs/shots/` directory; commit textual verification summaries and reproducibility metadata.
