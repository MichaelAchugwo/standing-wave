# Blind-monster information boundary

Development after `5ba107d`, October 14, 2026. The standalone A5 architecture and information-flow fixture passes. It covers the actual production sensor adapter, complete brain states, rejected payload channels and a positive hearing control. This is a trusted-code regression boundary, not an adversarial JavaScript sandbox or a proof of all future code. Clean cumulative qualification remains pending; physical direction, masking, echo behavior and campaign fairness retain their separate tests.

## What crosses the boundary

`BlindMonster` imports hearing, its data contracts and pure RNG/validation helpers. The complete permitted dependency graph contains six files: the three `src/monster` modules, `src/core/rng.ts`, `src/core/validation.ts` and `src/acoustics/config.ts`. The AST audit visits all monster modules and their transitive dependencies. It rejects world/player imports, re-exports, alternate or dynamic loading, ambient clocks/network/world access and known reflective/nondeterministic operations. Existing mutation tests put prohibited code inside an otherwise permitted dependency to test traversal.

`ListeningMonster.react` selects total-pressure sensors 3 and 4, copies fourteen samples per ear and passes only those ears, the creature's own pose, a data-only answer to its route request, and the strictly boolean own-sound flag to the brain. The production encounter supplies `next.pose`, its pending route reply and its own source-tail timing. The world-owned capture receipt separately examines player attribution; it never supplies a player identity or position to the brain. Collision and final contact adjudication remain world responsibilities.

## Fixed counterfactuals and positive controls

`HONESTY` fixes four seeds (7, 41, 334462 and 4294967295), two sound-ownership scenarios, 650 ticks per scenario and checkpoint restores at ticks 80 and 300. The October 15 [listening change](MONSTER_LISTENING.md) spaces its eight-tick synthetic bursts at ticks 0, 60 and 120 so the fixture continues to exercise investigation before hunt. Earlier reports retain their original faster schedule. Every scenario runs three actual `ListeningMonster` adapters:

- Pair A/B has identical selected total ears, own pose and navigation replies. A assigns the sound to player attribution, B to world attribution. All three unselected sensor streams differ strongly in sign/value. Every intent and complete brain snapshot must agree at every tick, while the world-owned receipt must differ.
- A third adapter receives silent selected ears and large unselected sensor values. It must stay asleep with no detection or attack. The audible pair must respond, request routes and reach the expected modes. This rules out an always-inert listener as a vacuous pass.
- The external-sound scenario exercises sleep, listen, investigate, hunt and search. The otherwise identical own-second-burst scenario now marks ticks 60–67 as the creature's own emission; it must still investigate/search but must not escalate to hunt or attack in this fixed sequence. The earlier protocol used ticks 24–31.

The ears are deliberately synthetic for an information-flow test. They do not establish acoustic accuracy, sound travel, masking or real-world audibility. Own pose is fixed and route replies are controlled; this fixture does not run a complete moving game. Existing physical encounter tests remain independently necessary.

All eight scenarios pass, totaling **5,200 paired ticks** plus **5,200 silent-control ticks**. Each external case makes 16 route requests and emits 130 attack-intent ticks; each own-second-burst case makes 18 requests and emits zero attacks. These are brain intents, not player captures. The positive control differs in behavior for 380 and 410 ticks respectively. Receipts differ on every paired tick, while all brain states/intents remain equal, including after restoration.

## Rejected channels and ownership

Fifteen deliberate payloads must be rejected: player position, source label, source distance, attribution, extra pose/home fields, frame/route accessors, symbol fields, route callbacks, extra route-point fields, an object-valued own-sound flag, shared ear storage, an overridden ear-array method and an extra checkpoint field. Accessors must never run. Mutating the accepted caller samples and pose after parsing must leave the owned data unchanged. These complement the existing full unit suite's schema, dependency, checkpoint and counterfactual tests.

The initial test incorrectly required hunting even while suppressing a necessary onset as self-sound. It failed that coverage assertion. The fixture now declares both cases explicitly and requires hunting only in the external case, while requiring no hunt in the self-sound case. No runtime threshold or behavior changed to obtain the result. A TypeScript assertion-overload error was also corrected before the recorded run.

## Evidence and reproduction

The recorded standalone run completed in **2.855 seconds** on Node 24.19.0 / Windows 10.0.26100 x64. Source and HEAD guards passed. The source fingerprint is `b857390054c949a3a89735944041930c7ecbf45eaf4d3dc35e34ad899de48ca6`; seed SHA-256 is `37d45bbf696fa03d84ce06608f73c1787d2c861fc306f5bcaafcd6e3277f5290`.

Ignored artifact: `artifacts/perception/honesty-eight-scenarios-20261014.json`, SHA-256 `0c0fa90ee36311c8bc39b084131aa65ba5b199a89f3a39d588c3edb530ace608`. It retains the visited graph, rejected cases, every tick's intent and both receipts, final brain hashes, source provenance and gate measurements. A5 reports zero forbidden dependencies, zero accepted privileged payloads and passing counterfactual/positive controls.

Run `npm run test:honesty -- --out=artifacts/perception/new-honesty.json` with an unused output path. Failed execution preserves an incomplete report; source changes invalidate the result. `npm run verify` now executes this command and accepts only a completed eight-scenario A5 ledger from a successful process. The cumulative gate graph still requires F1/F5. The standalone pass does not complete M4, fix A2/A4, establish universal G3 fairness or qualify a phone.
