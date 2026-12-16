# Opalescent interface design

**Show the player what matters for the decision in front of them. Let the world carry as much of that information as it can. Make the rest easy to discover.**

Opalescent should feel quiet even when the decision is difficult. A player should be able to read a scene, explore a choice safely, understand its stakes and recognize the result. The pleasure of looking at the world is part of the experience.

## Start with the player’s question

Before adding anything to a screen, name the question it answers, when that question arises and what the player might do differently with the answer. Give each answer one natural home. If the player is already looking there, improve the cue they see there first.

Suppose players keep losing track of their target. Watch where they look as they change targets. Does the right character step forward? Does the light follow? Does the predicted loss appear on that character’s Health bar? Fix the broken connection before adding a target label, arrow or instruction.

## Show, don’t tell

Prefer **diegetic cues** when the world can speak clearly. A shrinking flame and a darkening battlefield tell the same story. One gives the player a gauge, the other makes them feel the danger. A second meter would add little.

Let interface objects behave consistently too. A raised card invites attention. Color returning to a medallion shows it recharging. A reaction at the point of impact connects cause and effect. Apply light and motion to something meaningful in the scene. In a landscape with no loot to illuminate, light the offered card itself.

Leave room for the illustration. Keep names and effects outside the art. Use spacing, contrast and staging to establish priority before adding frames, badges, labels or another panel. Preserve readable type and generous targets as the screen gets smaller.

## Reveal information progressively

Give the player more precision as their interest becomes more specific. These are moments in an interaction. They can all happen on one screen.

| Moment | Player’s question | What Opalescent should show |
| --- | --- | --- |
| At a glance | Where am I and what can I do? | The scene, the acting character and available choices. Keep urgent conditions visible while they matter. |
| Exploring | What would this choice do? | Raise the selected card, reveal its effect nearby and preview changes where they would happen. Keep the choice visible while the player moves to confirm. |
| Inspecting | How much, and why? | Exact values, rules and exceptions on demand. A flame can convey danger at a glance. Its tooltip can explain the threshold and penalty. |
| Committing | What am I agreeing to? | A clear action and any material cost or consequence before commitment. Use a short verb such as **Shatter** or **Loot**. |
| Resolving | What changed? | Show the result on the affected character, object or resource. Let temporary feedback recede once the new state is clear. |

**Minimalism must preserve informed choice.** A player considering the Reliquary needs to see the Sanity cost alongside its benefits before choosing. A player with 8 Torch should see that Lamp Oil takes them to 10. A short sentence or exact value is the elegant solution when it prevents a costly misunderstanding.

Keep essential details reachable by touch and keyboard as well as pointer. Make inspection safe. Preserve the current selection when the player looks closer. Give important cues a second way to read when color, sound or a brief animation alone could be missed.

Some uncertainty belongs to the game. The player can inspect enemy abilities and learn habits. [Enemy intent stays private](CombatDesignPrinciples.md#1-never-reveal-enemy-intent) at every level of disclosure.

## Tooltip copy

**Use no periods in tooltip descriptions.** Give each sentence or separate effect its own line. Write the line breaks as `\n` in the source so they survive changes in screen width. Let long lines wrap naturally.

Lead with the action, cost or trigger. Keep amounts, targets, timing and exceptions that affect the decision. Omit words the heading already supplies. Use the same copy in Profile, the Battle Menu and event outcomes.

For example, Block needs two lines.

> Absorbs damage<br>
> Halves each turn

## Reviewing a screen

- **Look at it at rest.** What draws the eye first? Which visible element could disappear without making the next decision harder?
- **Try two choices.** Can you tell what changed, who is affected and what each choice costs without reading unrelated information?
- **Inspect and return.** Can you get the precise answer where you expected it, without committing or losing your place?
- **Follow the result.** Does the response teach the rule? Once it settles, has the screen returned to a quiet state?

Apply these principles to every screen. The [combat and Pick 3 guide](CombatDesignPrinciples.md) records specific interactions, the [palette](Palette.md) defines visual roles, and the [keyword guide](Keywords.md) owns mechanical wording.
