# Working on Opal

Opal is a turn-based dark-fantasy combat prototype. The playable project lives in `web/` (strict TypeScript, PixiJS 8, DOM/CSS, Vite). The npm package is named `veil-of-embers`.

## Run and verify

Run npm commands from `web/`. Use `npm ci` for a fresh checkout or after lockfile changes. Use Node 24 (`.nvmrc`). Artwork is stored in Git LFS, so install `git-lfs` before cloning or the images arrive as pointer files.

- `npm run dev` serves on 127.0.0.1:5173 with a strict port. `npm run dev:lan` exposes it to the network for phone testing.
- After code changes, run `npm run check`: Biome lint, Vitest and the build (TypeScript checks for app, scripts and e2e, then the production bundle). `npm run lint:fix` applies safe lint fixes. The formatter is off; match the surrounding style. Keep `web/node_modules/` and `web/dist/` out of Git.
- CI (`.github/workflows/ci.yml`) runs lint, unit tests, build and the e2e suite on pushes to `main` and on pull requests.
- `npm run e2e` runs the Playwright browser suite in `web/e2e/` against installed Google Chrome on its own port (4317). It fails on console errors, page errors and missing same-origin assets. Run it for input, staging, HUD or screen-flow changes; it complements, not replaces, playing the change yourself. Tests drive the game through `window.__VEIL_ENGINE__` and locate combatants with `window.__VEIL_STAGE__.unitAnchor`.
- For visible changes, play the affected interaction in a browser. Start at `/` for the title, `/?battle=1` for the first encounter, `/?shrine=1` for an injured party, or `/?boss=1` for the boss. Add `&seed=<n>` to replay the same damage variance and enemy targeting. Check the console and asset requests. Report which checks ran and any gaps.

## Committing and merging

Once a change is verified, commit it and merge it into `main` without asking first. "Verified" means tests and build pass and any visible change was played in a browser, as described above.

- Work on a short-lived branch, commit there, then fast-forward `main` (`git switch main && git merge --ff-only <branch>`) and delete the branch.
- Stage only the files your task changed. Leave unrelated edits and untracked files from other work out of the commit.
- If verification fails or was skipped, do not merge. Report what is unverified instead.
- Pushing to `origin` still needs an explicit request.

## Where changes belong

Paths below are relative to `web/src/`.

- `types.ts` defines shared contracts. `content.ts` creates combatants and defines stats, abilities and artwork paths. When changing an ability, trace its ID through `engine.ts` and check that the description, targeting, cost and resolved effect agree.
- `engine.ts` owns rules, turn sequencing and run state. Keep it independent of Pixi and the DOM. Publish state changes through the existing subscription mechanism. For delayed actions, follow the generation-checked `wait` pattern and return on cancellation so an old turn cannot mutate a restarted run.
- The engine takes its randomness and pacing through `new CombatEngine({ rng, delay })`. Use `this.rng()`, never `Math.random()`, so seeded runs and the balance sim stay reproducible. `rng.ts` holds the seeded generator.
- `engine.test.ts` covers combat behavior. Add regression cases for rule changes. Use the existing fake timers and controlled randomness. For an async cast, start it, advance timers, then await completion. Assert intermediate states when timing matters. `content.test.ts` checks roster rules, ability descriptions and that every referenced art path ships.
- `sim.ts` plays whole runs headlessly with a seeded RNG and a scripted player. Run `npm run sim -- --runs 500` (options: `--seed`, `--policy greedy|basic`, `--choice brazier|rations|reliquary`) before and after balance changes and report the win rates and round counts.
- `main.ts` builds the layers and routes engine screens to the modules in `ui/`: `battleHud.ts` (turn ribbon, Torchlight bar, top-right buttons, stage tap and hold hooks), `actionBar.ts` (ability medallions and tooltip), `worldBars.ts` (health bars and statuses over combatants), `modals.ts` (Profile and Battle Menu), `overlays.ts` (Ultimate cut-in, resolve and phase banners), `keyboard.ts`, and `screens/` (title, the between-battle event screen, result). The Shrine is the only event so far; its offers are defined in `screens/event.ts`, while the engine still calls the screen `shrine`. `ui/dom.ts` holds shared helpers, including `holdable` and the input gate that stops a release from casting. `styles.css` and `icons.ts` support the interface. Interface colors live in `palette.ts`, mirrored in `styles.css` (see [Palette](Docs/Palette.md)); keyword colors live in `keywords.ts` (see [Keywords](Docs/Keywords.md)). Keep pointer and keyboard actions consistent.
- `BattleStage.ts` stages the Pixi scene. `CombatantActor.ts` handles individual actors. Check `alphaMask.ts` for hit testing, `shaders.ts` and `vfxTextures.ts` for rendering, and `audio.ts` for sound.

## Combat and presentation

Read [Combat Design Principles](Docs/CombatDesignPrinciples.md) before changing gameplay, staging or the HUD. Preserve these decisions unless the task explicitly changes them. Update the guide alongside intentional design changes.

- Hide enemy intent everywhere, including inspection, unless `intentRevealed === true`. Show only active statuses.
- There is no SP. Heroes and enemies share one cooldown system: Basics are always ready, Skills have a short turn cooldown and Ultimates a longer one that is never ready on turn 1. Every ability targets one combatant or a whole side.
- Follow the HUD information architecture in the guide: the turn ribbon with its Torchlight bar, the action bar (player turn only) and the top-right Battle Menu and Sound buttons are the only persistent objects. Health bars and predicted bar chunks appear over combatants; details open in the Profile modal. Use environmental lighting for Torchlight and character effects for Sanity.
- Keep feet planted and silhouettes separate. Use lighting and depth for focus. Avoid glowing outlines, hovering, squashing and stretching. Keep foreground actors in their middle-anchored halves and clear of the action bar through the end of both friendly and enemy actions.

For input or staging changes, check the 1280×720 layout and a resized viewport. Tap to select and confirm (raised medallion or current target), tap a hero or hold or right-click an enemy to open its Profile, and verify release does not cast. Try keys 1–3, arrows, Enter, Esc and M. Check that targeting, visible art and hit areas stay aligned through an enemy turn.

## Artwork and assets

Read [Art Style Prompt Guide](Docs/ArtStylePromptGuide.md) for illustrations. Use text-only concept and variant prompts and keep the relevant template’s full style paragraph. The illustration direction applies only to artwork. Follow the existing Reliquary design for UI.

- Generate Opal assets only with the latest Nano Banana release (currently Nano Banana 3). If it hits a usage limit, stop generating, report the limit and record pending work. Never switch to another model. See [Generation model and limits](Docs/ArtStylePromptGuide.md#generation-model-and-limits).
- Keep source art in `RawAssets/` and ship matching runtime files in `web/public/assets/` as WebP. Sprites keep lossless alpha so hit testing matches the art. Both trees are tracked by Git LFS (`.gitattributes`). Preserve filename case and relative `assets/…` paths for Vite’s relative base.
- From the repository root, use Python 3 with Pillow (`pip install -r Scripts/requirements.txt`). `python3 Scripts/stage_web_assets.py` rebuilds cards, sprites, portraits and backgrounds. It also rewrites `RawAssets/cards_sheet.jpg`, even with a custom output directory. Use a copy of `RawAssets/` with `--raw-dir` and a temporary `--output-dir` for previews.
- `Scripts/process_assets.py` holds shared processing helpers and the non-card import map. The current cutout pass assumes light backgrounds on JPEGs and replaces alpha. Preserve native transparency when adding RGBA sources.
- Check for skipped inputs and review the changed files before committing. Inspect sprites at gameplay scale for halos, clipping and foot contact. The current trim leaves 18 px on the sides and top and zero padding below the feet.
