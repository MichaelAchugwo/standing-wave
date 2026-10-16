# Phone playtests on Vercel

Vercel can host this game's static Vite build over HTTPS. The simulation runs on the phone's GPU; the hosting service does not supply GPU compute. This is a route to testing your own physical phone, independent of Sauce Labs allocation. A deployed build still needs device testing; deployment is not a performance or gameplay acceptance result.

## Import and play

1. In Vercel, add a new project and import the private `MichaelAchugwo/standing-wave` GitHub repository. Grant access to this repository when prompted.
2. Use the repository root, the **Vite** framework preset and **Node.js 24.x**. The checked-in `vercel.json` sets the install command, `npm run build`, and output directory `dist`. No environment variables or server functions are required for playing.
3. Deploy the commit you intend to test. Git imports contain committed, pushed code; the local live preview may contain newer work.
4. Open the resulting HTTPS URL in Android Chrome or iPhone Safari. The root page starts the campaign opening. Append `/room.html?draft=5` for the echo-hall development draft after its integration commit is deployed. Other isolated drafts use `?draft=4` and `?draft=7`.
5. Tap **Enter room** to start audio and use the touch controls. Start with automatic graphics selection; append `&backend=webgl2` or `&backend=webgpu` to a draft URL only when comparing those specific paths.

Vercel provides Git-linked previews and native Vite support: [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite). The three HTML entry points are real files. Keep `cleanUrls` disabled and do not add a catch-all SPA rewrite, which could turn room, benchmark or worker requests into the title page.

## Build-version exception

Local verification pins Node 24.19.0 and npm 11.17.0 with strict engine checks. [Vercel selects a Node major version and manages its minor/patch updates](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions). Its build may therefore not satisfy those exact local engine ranges. Only the Vercel install command uses `npm ci --engine-strict=false`; dependency versions remain locked by `package-lock.json`, and local `.npmrc`, engines and test commands remain unchanged. This is a hosted playtest build, not evidence that the pinned verification environment was reproduced. The generated `build-info.json` records the actual Node version, commit, source and asset hashes. Review the deployment build log if installation or building fails; do not treat an unverified deployment as successful.

## Access, updates and useful reports

A private source repository does not by itself make the deployed website private. Choose the project's [Deployment Protection](https://vercel.com/docs/deployment-protection) setting and sign into Vercel on your phone if the deployment requires it. Keep account credentials out of game configuration and Git.

Git-linked deployments update after a push and successful build; they do not receive local hot reload. A phone that has opened the game before keeps its offline copy, so a refresh is not enough: open the game, wait for "An update is saved; close all game tabs and reopen to use it", close every game tab, reopen, and check the commit in `build-info.json`. A deployment's own distinct URL is a last resort: it is a separate origin with no saved Continue progress and may require a Vercel login. Do not erase saved campaign progress just to refresh a page.

For a useful bug report, retain the deployment URL/commit, phone model, OS/browser version, selected graphics backend, portrait/landscape orientation, actions taken and observed result. Check two-finger controls, audio start/pause/resume, restart, and the ordinary exit. A successful manual playthrough is valuable real-device evidence but does not establish the full numerical, fairness, restoration or sustained 60 fps gates.

The first observed Vercel build of `665634b` failed before installation with `EBADENGINE`: the host used Node 24.21.0 / npm 11.19.0 against the exact local engine ranges. Deployment configuration commit `4975678` supplies the hosted install override. Deploy the latest `main`; retrying the old commit retains its old install command. A hosted build of `cdc8945` later succeeded (Node 24.21.0, built October 15 at 19:15 UTC); its `build-info.json` source and asset fingerprints match the local integration build in [AGENT_INTEGRATION.md](AGENT_INTEGRATION.md). Check `build-info.json` after each push. Local build and browser checks are recorded separately in [CHAPTER5.md](CHAPTER5.md).
