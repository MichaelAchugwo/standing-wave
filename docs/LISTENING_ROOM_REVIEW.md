# Listening Room development review — 2026-10-14

This is a playable development review, not M3 acceptance or a finished game. The user authorized continued work through the former review stops. No human playtest approval is recorded.

## Play and inspect

Run `npm ci`, `npm run build`, then `npm run preview`; open `/room.html` on the printed origin. Enter enables audio from the user gesture. Clap, hold Hum and move the Deep / sharp slider, throw and recover the stone, hide in moss/water, then use the arrow at the right of the room to leave. Restart returns to the entry without reloading. PC and touch controls are described in [ROOM_PROTOTYPE.md](ROOM_PROTOTYPE.md).

Local artifacts under ignored `docs/shots/` include `room-clap-20261014.png`, portrait/landscape layout screenshots and `listening-room-20261014.webm`. The screenshots were inspected; the video test reaches the ordinary exit through normal controls. The video is silent. These captures use desktop Chrome / SwiftShader and cannot establish phone performance, mobile audio quality or human satisfaction.

## Assessment against the six design rules

| Rule | Current evidence and remaining work |
| --- | --- |
| Plain player language | Built visible/accessibility copy is audited. Technical diagnostics remain behind Tools. Continue the audit as content grows. |
| Teach by doing | The room is safe and lets actions change the shared field immediately. Its introductory instruction and controls reference are prototype scaffolding; discovery without explanation has not been playtested. |
| One new idea per chapter | No campaign exists yet. This sandbox offers several controls for development and does not satisfy the chapter teaching sequence. |
| Readable sounds and danger | Attribution hues and persistent reveal exist; cancellation now uses total pressure correctly. A clap image was inspected, but thin fronts, material art, thumb occlusion and mixed-source readability need further work. There is no monster or danger tell to assess. |
| Fast, fair failure | Entry restart and an in-memory checkpoint foundation exist; no enemy, damage, campaign respawn or placed checkpoints exist. The unheard-player fairness contract in D09 remains unresolved; normal exit completion does not establish this rule. |
| Enjoyable before challenge | Clap, hum, moving ears, thrown impacts and a rattle response are implemented. Automated field/audio output is not a verdict on enjoyment. Audible mapping, overlap, latency and remaining underruns need listening review. |

## Evidence and limitations

The CPU solution executes 91 ordinary-input ticks, including all 1,274 acoustic steps and 3,822 sensor values, in two fresh processes. Full-state hashes match. GPU reveal checks use actual render-target readback; browser checks cover keyboard/mouse, concurrent emulated touch, cancellation, pause, delayed startup interrupted by blur, primary control bounds and ordinary exit. See [VERIFICATION.md](VERIFICATION.md) for the clean run: 18 implemented gates passed, with M3 still incomplete for R3/T1 and full release incomplete.

October 12 real Android/iPhone tests cover their exact earlier build. The changed layout, pickup/pitch/orientation harness and startup fix await a new physical run because the local Sauce credential cannot be decrypted; the user will reconnect later. Screen lock, audio interruptions, aim/cancel coverage, automatic graphics recovery and representative hardware remain open. Full-size performance still fails the unchanged budget; further optimization is deferred. [AUDIO_GAMEPLAY.md](AUDIO_GAMEPLAY.md) retains failures and provenance.

Next implementation work must close the remaining input/replay and recovery gaps, provide measurable audio diagnostics and implement the isolated acoustic monster before building its campaign. The complete nine-chapter game and release ledger remain unfinished.
