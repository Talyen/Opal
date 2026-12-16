# Designing Opalescent enemies in Google Flow

## Enemy presence

An enemy should look dangerous before the player learns its name. Aim for eerie, striking designs that read as threats at battle size. Start with a striking silhouette, a tense stance and one uncanny detail. Favor restrained menace. A hand-shaped shadow or a mask with closed eyes can make a familiar figure unsettling. Avoid leaning on grotesque openings, body horror or alien biomechanical forms. Check the figure without its story. If it looks ready to offer a quest or deliver a joke, revisit the pose and silhouette. Avoid comic expressions, cute proportions and props that turn the encounter into a gag. Human enemies can meet the same test.

The [folklore studies](Studies/EnemyPacks-2026-12-15-D.md) explore this direction. The [predator studies](Studies/EnemyPacks-2026-12-15-C.md) pushed the anatomy too far toward alien horror.

## Default batch: three thematic packs of three

Design most enemies as members of an encounter. A normal review batch is **three distinct packs, each with one larger leader and two different minion designs**. A returning leader counts toward the nine. Keep its chosen render and generate only the missing members. See [The Bridal Court, Order of the Last Sun and The Drowned Chapel](Studies/EnemyPacks-2026-12-13.md).

1. Give each pack a one-sentence premise and a shared palette. Pick a material, shape or custom to repeat. Let the leader own the largest silhouette and strongest expression of that idea.
2. Make both minions smaller and thinner than the elite. Give each a different job, posture and outline. Favor lean bodies and open space around the limbs. Keep bulky layers and large props for the elite. Change the purpose of the motif each time. A moth wears the silk, a caterpillar steals it and a spider weaves it. Check that the two minions remain distinguishable without color.
3. Generate each member separately in [Opalescent on Flow](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1). Use Image, 4:3 landscape, [the latest Nano Banana](ArtStylePromptGuide.md#generation-model-and-limits), 1k, Medium, x1. Leave attachments empty. Use the [pack prompt recipe](Studies/EnemyPacks-2026-12-13.md#prompt-recipe) with the full hero style paragraph. Carry family traits forward in prose. Keep individual corrections local.
4. Assemble one row per pack on a common ground line, leader first and visibly larger. Check the silhouettes at thumbnail size. Cover the leader and see whether the minions still belong together. Try swapping a minion into another row. If it fits equally well, strengthen the shared idea.
5. Record the briefs, links, exceptions and one review question per pack. Keep feedback on the whole group separate from changes to individual members. These are concept studies. Production scale, combat rules and roster selection remain open.

## Optional study: compare treatments of one encounter

1. Pick a small encounter. Read the ability names and effects in `web/src/content.ts`. Give each enemy a verb, a distinct outline and a place for the eye to land. Show what the creature is capable of while keeping its next action hidden.
2. Write three pitches per role. For **archetype**, name a familiar creature and give it one unsettling habit. For **anatomy**, ask which part of the body could make the sound or movement. For **place**, choose a local craft or custom and give the same material a different job on each body. Try a bowl as a jaw, a mask and a vessel.
3. Read each party across. Break up repeated hoods, hunched backs, faces at the same height and identical accents. Read each role down. Hold its focal hue and function steady while changing the idea. These are exploratory comparisons, with one draw per pitch.
4. In [Opalescent on Flow](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1), use Image, **4:3 landscape** like the hero studies, [the latest Nano Banana](ArtStylePromptGuide.md#generation-model-and-limits), 1k, Medium, x1. Check the crop each session because scenery uses widescreen. Leave ingredients empty even for variants. Submit one prompt per figure.

## Enemy prompt

Replace only the bracketed brief for the first pass. Keep the [hero style paragraph](ArtStylePromptGuide.md#character-prompt) verbatim. Carry the heroes’ material wear, angular tailoring and expressive posture into human foes. For creatures, let anatomy do the work of costume. Reverse the direction of attention.

```text
Original Opalescent dark-fantasy enemy concept. [Subject, defining shape, habitual gesture and focal material.]

STYLE FUSION: Studio Trigger × Hades. Build a sharply angular silhouette from broad, readable shapes while preserving the specified stance. Cut hard anime cel-shadow wedges into major folds and forms. Layer selected deep wedges with dense black comic ink. Concentrate a sweep of jewel-tone color on the specified focal material or light, within crisply bounded planes. Carry both visual languages through the face, clothing, equipment, and pose in one coherent drawing.

Draw one full-body enemy in a sustained battle idle, feet planted. Level three-quarter view facing screen left, attention fixed on an unseen opponent off-frame to the left. Center the complete figure and gear with room around the silhouette. Output a transparent RGBA cutout with clean edges and empty space around the figure. No backdrop, painted checkerboard, text, or UI.
```

## Review and iterate

- At gallery size, hide the names. Point out the hunter, singer and source of fumes. Compare with a hero for ink weight, color and light. Check whether the head still points toward the party when the pupils disappear.
- At full size, trace each limb to the ground and inspect gaps, edges and stray effects. Record the Flow link, the exact brief, what survived and one change to try. Ask for a favorite per role and the party that belongs together. Keep those answers separate.
- For a second pass, describe the winning traits again in text and change one relationship, such as the angle of the jaw against the chest. Compare alongside the original. Keep individual corrections in the study log.
- Before promotion, inspect the downloaded file for real alpha, preview it with heroes on a battle background at gameplay size and check spacing, foot contact and hit areas. A pale preview alone cannot establish transparency. Follow the repository asset workflow for approved sources.

## Cel shading comparison, 13 December 2026

![Hero references on the left, cel studies in the middle, original enemies on the right](Studies/EnemyCelPass.jpg)

Compare the middle figure with the hero on its left first. Then check the [original enemy](Studies/EnemyStudies-2026-12-13.md) on its right. All nine previews retain their 4:3 framing on the same gray. The three [hero studies](Studies/HeroShortlist-2026-12-13-D.md) were used only for review.

Reuse A2, C1 and B3 with the following paragraph between the subject and STYLE FUSION. Check the saved prompt for “ANIME CEL PASS” before logging a result. Text-only rerolls can change the costume, pose and proportions along with the shading.

```text
ANIME CEL PASS: Draw a finished hand-inked 2D anime production cel. Use bold tapered black contours and economical interior lines. Give each material one flat local color, one large sharply cut shadow shape and a tiny graphic highlight. Group surface texture into a few angular locks or facets. Draw smoke as flat interlocking ribbons. Keep all edges crisp. No brush texture, soft modeling, gradients, airbrush, realistic rendering or ambient occlusion.
```

| Hero | Flow study | What changed |
| --- | --- | --- |
| Odette | [Abbey Singer](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/a89969c2-16b4-4127-856d-a171ed22fe04) | The face and blue pleats sit closer to the hero treatment. The new censer competes with the Wraith’s identity. |
| Livia | [Orchard Mastiff](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/3074b898-9023-4969-8f8a-5f05800153d0) | The blue porcelain rim reads immediately. The wood still has many fine furrows compared with the broad folds on Livia. |
| Vita | [Incense Toad](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/58c42577-4f9e-41dd-906a-8a2c0349c984) | The cheek and belly show the clearest change in shading. The flatter smoke lost some of the original emerald brightness. |

For the next trial, reserve the smoke sentence for creatures that emit fumes. Both the singer and mastiff picked up stray smoke. Try grouping the mastiff’s bark into broad overlapping plates. Keep the toad’s new shadow shapes and test brighter emerald against them.

## Two-tone comparison, 13 December 2026

![Odette, Livia and Vita with the two-tone enemies and previous cel studies](Studies/EnemyTwoTone.jpg)

The center column tests how far we can simplify the enemies while keeping them in the heroes’ world. Compare the shapes under the jaw and around the shoulders first. The right column repeats the previous cel pass. Each image uses its original 4:3 preview at the same size.

For this trial, start with the [original briefs](Studies/EnemyStudies-2026-12-13.md#exact-subject-briefs). Append the corresponding sentence group below, then insert this paragraph in place of ANIME CEL PASS. Keep STYLE FUSION and the idle instructions unchanged. These tests change the design details as well as the shading.

```text
TWO-TONE ANIME CEL: A final hand-inked frame from a fast-moving 2D anime, economical enough to redraw on every frame. Flood-fill every shape with perfectly flat opaque color. Exactly two values per material: a large unbroken lit shape and a single dark cut-paper shadow. Join the shadow under the chin, chest and limbs into bold pools of pitch black. Thick tapered outer contour, sparse interior marks. Reserve one crisp white glint for the focal point. Leave broad areas completely blank inside the contour. No modeled volume, gradients, soft highlights, hatching, grain, brushwork or surface texture.
```

- **A2** Both hands empty. Cut the habit into three graphic black wedges around a single electric sapphire panel. A stark white headdress, one triangular shadow over her eyes and a clear anime face.
- **C1** Build the shoulders and haunches from three huge interlocking russet bark plates like a mane of angular anime hair. One black zigzag between plates. Smooth blank wood, no grain or fur. Give the broken bowl a bold cobalt rim.
- **B3** Reduce the body to smooth jade-green shapes and one broad butter-yellow belly with a single black shadow under the jaw. No spots or scales. A plain ochre bronze dome with three black slots. Draw the smoke as three brilliant flat emerald ribbons curling into sharp hooks.

| Hero | New Flow study | Review |
| --- | --- | --- |
| Odette | [Abbey Singer](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/9a16802f-4d90-44cb-aba3-947f7e574545) | The white headdress and uninterrupted blue pleats frame the face. The empty hands keep the censer exclusive to the other role. A single clasp could bring back some of Odette’s costume detail. |
| Livia | [Orchard Mastiff](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/83262fd9-2dee-4d19-baa6-f5aae81d1e0f) | The separated russet plates read well beside Livia’s coat tails. The white jaw is clearer, though the taller body and mane give the dog a leonine profile. Fine grain remains on the flanks. |
| Vita | [Incense Toad](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/7aa440b2-7e59-4b5f-bb86-eb3a48a83780) | The emerald hooks and black shapes under the jaw read immediately. The plain dome loses the metalwork that connected it to the heroes’ gear. Test a single chased rim while keeping the flat skin. |

## Creature design comparison, 13 December 2026

![Livia and Vita beside two new creatures and two returning creatures](Studies/EnemyCreatureStudy.jpg)

This trial keeps the [hero rendering paragraph](ArtStylePromptGuide.md#character-prompt) verbatim. The original enemies already used that paragraph. The change here is to give anatomy the same design attention as hero fashion. Remove both experimental shading instructions. Compare each creature against the hero’s silhouette, the transitions between materials and the distribution of detail.

Start with `Original Opalescent dark-fantasy character concept.` and the subject brief. Follow with the paragraph below, then the unchanged STYLE FUSION and left-facing idle from the [enemy template](#enemy-prompt). The hero images appear only on the review sheet.

```text
CHARACTER DESIGN: Give this creature the charisma and distinctive anatomy of a flagship anime fantasy RPG character. Design at three scales. Establish a bold silhouette and clear color blocks. Sculpt the layers between them with overlapping lengths, fitted and voluminous forms, and deliberate openings. Cluster exquisite small details where materials meet and leave quieter areas for contrast. Carry a related shape or secondary hue from the face through the body to the feet, varying its scale and purpose. Let posture and the fit of natural and crafted layers convey individual temperament. Invent the finishing touches freely. No bells.
```

The Orchard Mastiff and Incense Toad repeat [C1 and B3](Studies/EnemyStudies-2026-12-13.md#exact-subject-briefs) exactly. The new briefs give each creature a second paragraph like the hero wardrobe brief.

**Ferry Crane**

A haughty marsh crane that collects the ferry toll after dusk. It looks down its long beak as if the payment has insulted it. Both feet planted, neck folded in a severe S.

Ivory wing coverts part like the tails of a court coat over petrol-blue flight feathers. A single pierced gold coin sits in the fork of its long vermilion crest.

**Palace Moth**

A great flightless silk moth that waits outside the bridal chambers of a ruined palace. It listens with one extravagant comb antenna tipped forward, its six delicate feet braced on the ground.

Folded wine-red wings drape like a split opera cape around a short ermine-white ruff. A pair of amethyst eyespots peer through the openings like a second face.

| Flow study | What carried over from the heroes |
| --- | --- |
| [Ferry Crane](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/db86397d-10db-492f-9eb0-1d7185905847) | The ivory over blue echoes Livia’s coat. Flow added a vest and staff. Check how the staff hand connects to the wing before another pass. |
| [Palace Moth](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/4500d859-8b7c-4def-a2fa-c7efd3061f51) | The white ruff frames the face. The wing edges flare like Vita’s pleats. The eyespots give the brightest color a clear home. |
| [Orchard Mastiff](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/3bf09977-eae6-4444-82ec-8ac9188d2b9e) | Porcelain repeats from muzzle to legs. Grooves across the flank compete with the mouth. Try a broad saddle of smooth bark over the ribs. |
| [Incense Toad](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/cc84f543-e061-4ecb-856a-b9651c1a65b2) | Bronze cuffs echo the dome. The new outfit and repeated gems spread detail across the body. Try keeping only the cuffs and dome. |

These are single draws. To test the effect of the second paragraph, give the returning creatures the same treatment as the new pair while holding the rest of the prompt steady.
