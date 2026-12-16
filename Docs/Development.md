# Developing Opalescent

The game in `web/` uses strict TypeScript, PixiJS 8, DOM/CSS and Vite. Its npm package is `opalescent`. See [project instructions](../AGENTS.md) for verification and merge rules.

## Local setup

Install Git LFS before cloning so artwork arrives as images. If a checkout contains LFS pointers, run `git lfs install` and `git lfs pull`. Use Node 24 from [the version file](../.nvmrc). Run npm commands from `web/`.

| Command | When to use it |
| --- | --- |
| `npm ci` | Fresh checkout or lockfile change |
| `npm run dev` | Local play at `127.0.0.1:5173` on a strict port |
| `npm run dev:lan` | Phone testing on the local network |
| `npm run lint:fix` | Apply safe Biome fixes. Formatting is off, so match nearby code. |
| `npm run check` | Biome lint, Vitest, TypeScript checks for app, scripts and e2e, then the production bundle |
| `npm run e2e` | Builds the app, then runs Playwright tests in installed Google Chrome against that build on port 4317. Runs alongside `npm run dev`. |

Keep `web/node_modules/` and `web/dist/` out of Git. [CI](../.github/workflows/ci.yml) runs lint, unit tests, build and e2e on pull requests and pushes to `main`.

## Combat code

Paths below are relative to [web/src](../web/src/). Follow the [combat design principles](CombatDesignPrinciples.md).

- `types.ts` defines shared contracts. `content.ts` creates combatants and encounters and builds enemy effects and descriptions from the kits in `enemies.ts`. That file also defines the pack pools. `rewards.ts` and `afflictions.ts` hold the spoils and Afflictions. Trace changed ability IDs through `engine.ts` and match descriptions to targeting, costs, cooldowns and resolved effects.
- `engine.ts` owns rules, turns and run state. Keep it independent of Pixi and the DOM. Publish changes through subscriptions. For delayed actions, follow the generation-checked `wait` pattern and return on cancellation so an old turn cannot mutate a restarted run.
- `new CombatEngine({ rng, delay })` injects randomness and pacing. Use `this.rng()` for combat rolls, never `Math.random()`. The seeded generator lives in `rng.ts`. `runRng(seed)` gives the game and simulator independent combat and pack streams. Scenery uses a separate stream in `main.ts`.
- Add rule regressions in `engine.test.ts` with fake timers and controlled randomness. Start an async cast, advance timers, then await completion. Assert intermediate states when timing matters. `content.test.ts` covers roster rules, ability descriptions and referenced art paths.

### Balance changes

Run `npm run sim -- --runs 500` **before and after** changing balance. Keep the seed, policy and event choices identical. Report win rates and round counts for the first battle and boss. The [CLI](../web/scripts/balance-sim.ts) runs whole games through `sim.ts`. It accepts `--seed <n>`, `--policy greedy|basic` and `--choice brazier|rations|reliquary` for the Shrine. Omit the choice to compare all three. At spoils the scripted player takes the first offer in `REWARD_PRIORITY` in `sim.ts`.

Aim for a run that can be lost: the greedy policy should win roughly half the time or a little more with its best Shrine choice, and the Basic-only policy rarely.

## Screens and presentation

`main.ts` builds the layers and routes screens. Keep pointer and keyboard actions consistent.

| Area | Files in `web/src/` |
| --- | --- |
| Ribbon, Torch flame, the Battle Menu button and stage taps or holds | `ui/battleHud.ts` |
| Medallions and tooltip, placeholder ability glyphs, health bars and statuses | `ui/actionBar.ts`, `ui/abilityFace.ts`, `ui/worldBars.ts` |
| Profile, Battle Menu and combatant details | `ui/modals.ts`, `ui/combatantInfo.ts` |
| Ultimate cut-in, the Resolve verdict over its hero and the phase banner | `ui/overlays.ts` |
| Keyboard shortcuts, `holdable` and the input gate that prevents casts on release | `ui/keyboard.ts`, `ui/dom.ts` |
| Title, between-battle offers and results | `ui/screens/title.ts`, `ui/screens/event.ts`, `ui/screens/result.ts`. The engine calls the Shrine screen `shrine` and the spoils screen `reward`; both share the [Pick 3](CombatDesignPrinciples.md#pick-3) card row and outcome screen. Set `EventOffer.art` to a portrait illustration path when available. |
| Interface styling and icons | `styles.css`, `icons.ts`, [palette](Palette.md) and [keyword colors](Keywords.md) |
| Scene, actors, fixed formation, footing, idles and hit testing | `BattleStage.ts`, `CombatantActor.ts`, `staging.ts`, `grounding.ts`, `motion.ts`, `alphaMask.ts` |
| Rendering effects and sound | `shaders.ts`, `vfxTextures.ts`, `audio.ts` |

## Browser checks

Play the affected interaction and check the console and asset requests. Use `/` for the title, `/?battle=1` for the first encounter, `/?spoils=1` for the first spoils, `/?shrine=1` for an injured party or `/?boss=1` for the boss. Append `&seed=42` to a battle URL to replay damage variance and targeting. Keep the page visible while checking: a hidden page pauses animation and throttles timers, which looks like a stalled load or frozen damage numbers.

For input or staging changes, repeat at 1280×720 and a resized viewport.

1. Tap to select and confirm via the raised medallion or current target.
2. Tap a hero outside ally targeting. Hold or right-click an enemy. Check that each opens Profile and that releasing a hold never casts.
3. Try keys 1–3, left and right arrows, Enter, Esc, M, P for Profile and T for Torch. Compare with pointer actions.
4. Follow an enemy turn through completion. Check that targets, visible art and hit areas stay aligned and foreground actors clear the action bar.

The [Playwright suite](../web/e2e/) checks console errors, page errors and missing same-origin assets. Tests drive `window.__OPALESCENT_ENGINE__` and locate combatants through `window.__OPALESCENT_STAGE__.unitAnchor`. Run the suite alongside manual play for the changes listed in [AGENTS.md](../AGENTS.md).

Run `CI=1 npm run e2e` to reproduce the hosted Playwright settings. CI runs one Chrome worker at half pixel density to reduce software rendering load. The CSS viewports and pointer coordinates stay the same. Local runs use full density. Neither configuration retries failures.

Check that turn and target changes leave every slot in place. Observe brief UI changes inside the page during the action. A browser round trip can outlast a turn, and the animation can keep playing after the engine returns control.

## Battle preparation

Startup prepares sound, fonts, the selected backdrop, the prototype roster's sprites, HUD artwork, Ultimate stills and effect textures in parallel. The loading label appears only if preparation takes long enough. Every battle also prepares the Duelist's first idle strip. Keep the two-strip limit in [battle animation](BattleIdleAnimation.md). As the roster grows, scope preparation to the participants and start fetching the next encounter during transitions.

[Sound](../web/src/audio.ts) prepares the short effects once and shares each decoded buffer across plays. The first player gesture unlocks playback and starts the live ambience. To replace an effect, add the recording under `web/public/audio/` and map its cue in `files` to a relative path such as `audio/hit.ogg`. The loader decodes the recording during preparation and falls back to synthesis on failure. The duration table only sizes the offline synth render. Long music tracks should stream separately.

For a cold-start check, open the battle directly and press Enter without touching another control. Compare the first hit with a later hit and check mute, restart and the title path. Test a replacement recording on each target browser before retiring its fallback.
