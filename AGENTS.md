# Working on Opalescent

Opalescent is a turn-based dark-fantasy game. The playable project lives in `web/`. Use Node 24 and Git LFS. Run npm commands from `web/`.

## Interface design

Show what matters for the current decision. Prefer cues in the world, reveal precise details on demand and make consequences clear before commitment. Before adding a label, meter or panel, check whether the existing cue can answer the question better.

## Combat rule

Never reveal enemy intent. Do not show or hint at a chosen move, target or incoming damage before the enemy acts, including through relics, abilities, statuses, tooltips or Profile. Keep enemy decisions private to the engine. See [combat design](Docs/CombatDesignPrinciples.md#1-never-reveal-enemy-intent).

## Before editing

Read the guides for the work you touch. Preserve existing design decisions unless the task changes them. Update the owning guide when a decision changes.

| Task | Read first |
| --- | --- |
| Code, tests or local setup | [Development](Docs/Development.md), including [balance checks](Docs/Development.md#balance-changes) before adjusting gameplay balance |
| Any screen, interaction or UI copy | [Interface design](Docs/InterfaceDesign.md), plus [palette](Docs/Palette.md) and [keywords](Docs/Keywords.md) for colors or keyword text |
| Gameplay, staging or HUD | [Combat design](Docs/CombatDesignPrinciples.md), [keywords](Docs/Keywords.md) and [palette](Docs/Palette.md) as applicable |
| Any asset generation | [Art direction and model limits](Docs/ArtStylePromptGuide.md#generation-model-and-limits), then the relevant template |
| Enemy packs, landscapes or battle idles | [Enemy design](Docs/EnemyDesign.md), [backgrounds](Docs/BattleBackgrounds.md) or [animation](Docs/BattleIdleAnimation.md) |
| Importing or rebuilding artwork | [Asset pipeline](Docs/AssetPipeline.md) |

## Verify and deliver

- Work on a short-lived branch. Match the surrounding style and stage only your task’s files. Leave unrelated work untouched.
- Run `npm run check` for lint, tests and build. For input, staging, HUD or screen-flow changes, also run `npm run e2e`.
- Play visible changes in a browser. Follow the [browser checks](Docs/Development.md#browser-checks) and report which checks ran and any gaps.
- If required verification fails or is skipped, do not merge. Otherwise commit on the branch, fast-forward with `git switch main && git merge --ff-only <branch>`, then delete the merged branch. No confirmation is needed.
- If `main` has moved, rebase the branch onto it and rerun the checks before merging. From a worktree, run the merge in the main checkout and remove the worktree afterwards.
- Push to `origin` only on explicit request.
