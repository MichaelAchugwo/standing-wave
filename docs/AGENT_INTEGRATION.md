# Concurrent agent integration — October 15, 2026

At the user's request, integrate completed agent commits into `main` while both agents continue working. The integration uses an isolated checkout and preserves their active branches and uncommitted files.

## Integrated snapshots

- Base `main`: `831db9a66ee79a7daaac765f772a474587fd027c`.
- Gameplay: `b48cdc163eb37e5b4bc9049100526f2b99d6a48a`, fetched from `origin/codex/gameplay-dynamics`.
- UI/UX: `1be99dd4ff987c62f0aad69126079566b0a09b4e`, the committed local `codex/ui-ux-upgrade` branch. No matching remote UI branch existed at inspection; merging these commits makes them reachable through remote `main`.
- Both merges completed without textual conflicts. The combined implementation changes 85 files relative to the base.

Only these committed snapshots are included. Uncommitted gameplay work and separate, unmerged worker branches such as `codex/gameplay-opening` remain with their owners. Agent handoffs may describe work beyond the integrated parent branch; this record defines the actual snapshot boundary. Further commits require another integration.

The original checkout's three pending bot changes exactly match adopted gameplay commit `bd0d1d0`. They are preserved in stash `25af6f1d94ce5764b3d89e19b52bf0cc9d4dc71e` (`Pre-integration bot patch already adopted in bd0d1d0`); do not replay this duplicate patch onto the newer implementation.

## Combined verification

Typecheck, lint, all 274 unit tests, production build, build provenance and player-text audit pass. The build contains 1,630,290 bytes and zero banned terms across 114 non-title strings. Measured source fingerprint: `b0b405bcb911712f37a62077f364d83b191c94011ee3c8d919e7579065dcb214`; asset fingerprint: `05542bf1d8775077ad0ddca3f26909db73d773c49efa464275bbad5a050dde18`.

All 14 focused browser cases have passing results across the initial run and focused recheck: campaign opening, UI presentation, short landscape, touch stick, phone camera, throwing and interrupted respawns. The initial run passed 12 and failed two; investigation found test assumptions rather than runtime regressions:

- The zoomed cursor test checked camera initialization while `opening=true` and `active=false`, before the briefing disappeared and moved the canvas. It now waits for active play before measuring the canvas and aiming; its landing tolerance is unchanged.
- The desktop heading test assumed more than one metre of floor remained after its polling-based walk. The retained trace shows the busy host let the player reach y=3.79 m; the stone correctly stopped near the south wall at y=4.296875 m. The test now checks that authored wall coordinate within 1 cm, forward travel and unchanged lateral tolerance. Other heading/cursor assertions remain intact.

No runtime or physics change was needed. All five camera/throwing cases pass in the recheck. Typecheck and lint were repeated after these test fixes. The phone camera screenshot was inspected. Reports are retained in the integration checkout under `artifacts/integration-*-20261015.json`; initial failure traces remain in `test-results/`, diagnostic traces in `artifacts/integration-diagnostic-results/`, and the recheck uses `artifacts/integration-recheck-results/`.

At `cdc8945` the fingerprints above described the runtime: later edits in that integration affected only tests and documentation. The second integration below changes runtime source and records new fingerprints.

These are local Chrome software-rendering checks with fake audio and emulated touch. They do not establish new physical-phone, audible-quality, GPU-performance, complete-campaign or full-release acceptance. Known unfinished chapter/danger work remains documented in [GAMEPLAY_HANDOFF.md](GAMEPLAY_HANDOFF.md), and UI scope in [UI_UX_HANDOFF.md](UI_UX_HANDOFF.md). No acceptance requirement is waived by merging.

## Second integration — October 16, 2026

At the owner's request ("merge your branch into main so production gets it", "and any other branches"), the gameplay branch's later commits are merged into `main`.

- **Parents:** `main` `cdc8945b6e5cae7c206b93b8dc94ec32b671b477` and `codex/gameplay-dynamics` `ff3006c78449a0773b3321ec9ebdf2ad79e47dbf`; merge base `b48cdc1`. The merge commit is `1b0cd70db855941ffeb3312bd77a36cb318da9c7`, made in a separate detached checkout. The original checkout and active agent worktrees were not touched.
- **Other branches:** `codex/ui-ux-upgrade` (`1be99dd`) and `codex/integrate-agent-upgrades` (`cdc8945`) were already contained in `main`. The gameplay helper branches had been merged into `codex/gameplay-dynamics` and deleted. After this merge no local or remote branch has commits outside `main`. The stash described above remains a duplicate and was not replayed.
- **Conflicts**, both outside game code: `tests/browser/phone-camera.spec.ts` (main's room-active and camera-active waits kept, plus the branch's wait for the field's layout box) and `docs/PROGRESS.md` (both entries kept, newest first). `index.html`, `room.html`, `src/main.ts`, `src/ui/style.css`, `src/ui/room-chrome.ts` and `src/game/room.css` are byte-identical to `cdc8945`.
- **Correction to the merge message:** its bullet on the chapter-5 chapel draft and the draft 4/7 checkpoints overstates the change. Those were already on `main` at `b48cdc1`; this merge brings only their documentation updates and a non-adopted `chapel2` probe plan.

**Verification of `1b0cd70`.** The run used a clean checkout (Node 24.19.0, Windows); reports are in `artifacts/gameplay/final/main-merge-1b0cd70/` in the gameplay worktree (git-ignored).

- **Passed:** typecheck, lint, 300/300 unit tests in 61 files, the production build, chapter solution and draft replays, and the A5 honesty audit. Draft final hashes `f9d92fa3…`, `1688c720…` and `aa1c6bea…` are unchanged from the branch.
- **Chapter 2–3 bots:** reckless 100/100 caught in each chapter; frozen 8/8 never caught.
- **Browser**, all 30 non-parity spec files: 81 of 84 cases pass, including `ui-ux.spec.ts` (3/3) and `throw-aim.spec.ts`. One known Windows SwiftShader WebGPU skip. Two failures: the draft-7 desktop route, where the hunting creature's cry breaks the gallery glass first, and the gallery-checkpoint capture provocation. Both also fail on unmerged `main`: rerun twice each, `cdc8945` failed each test once, while `1b0cd70` failed the desktop route twice and passed the checkpoint test twice (`d7-compare/`). They are older draft-7 problems (GAMEPLAY_HANDOFF.md, priority 5), not merge regressions.
- **GPU parity:** 16/16 cases across 7 spec files.
- **Fingerprints:** source `8c51e35ea421f7965288db8fe653f1562e97b38dec6129e7b798b2117a9bd96d` (148 files); assets `0cc2c35c3f8b4b1b2f5725f935bcc429983d918a8e3577770969b4e330341d3f`. Docs-only commits after the merge are outside both fingerprints' scope.

A read-only review of the merge covered four areas: UI/gameplay seams, cross-side test assumptions, documentation, and deployment with offline update. It found no merge defect. It found stale documentation, corrected in the follow-up commit. It also found two older UI classification bugs in `src/ui/room-chrome.ts`: the completed and error room states and the hand-bell inventory badge never apply, because the UI matches status text the game does not emit. Those predate this merge and are left to the UI owner.

These are local Chrome software-rendering checks with fake audio and emulated touch. They do not establish physical-phone, audible-quality, GPU-performance, complete-campaign or release acceptance. No acceptance requirement is waived by merging.
