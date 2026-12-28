---
version: 1
id: 'monster-adjustments'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T23:20:00Z'
modified: '2026-12-28T20:11:16.469Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVV'
---

# Monster Adjustments

## Goal

A creature card (one with no class, so not a PC or NPC) can be made **Elite** or **Weak** from its card view by clicking its name. The view then shows the adjusted stat block with the adjustment in front of the name ("Elite Gannandorf"). Add to combat adds the adjusted creature, and the initiative table's **Show the card** opens it with the same adjustment.

## Tasks

### Phase 1 — The adjustment rules

- [x] Complete initial implementation
  - New shared module `public/js/shared/monster-adjustment.mjs` (imports only from `public/js/shared/`):
    - `ADJUSTMENTS = ['elite', 'weak']`, `adjustmentLabel(adjustment)` ("Elite" / "Weak" / "" for none), `canAdjust(card)` (a creature card with no `class`).
    - `adjustCard(card, adjustment)`: a new card with the rules below applied; `''`, `null` or an unknown adjustment returns the card unchanged. It never changes the card it is given.
    - `adjustedLevel(level, adjustment)` and `hpChange(level, adjustment)`, exported for the tests and the docs.
  - Tests in new `public/js/shared/monster-adjustment.test.mjs`: Elite and Weak on the Gannandorf card from Implementation Details (every number below); level bands (Elite −1 → 1, 0 → 2, 1 → 2; Weak 1 → −1, 2 → 1); every HP band edge (Elite levels 1, 2, 4, 5, 19, 20; Weak levels 1, 2, 3, 5, 6, 20, 21); Weak HP never below 1; a strike with no modifier ("1d4 piercing" Weak → "1d4-2 piercing"); a duration ("1d4 rounds") is left alone; an offensive ability's damage changes and a defensive ability's does not; `DC 21 Will` in any ability's text changes; a roll formula an offensive ability links to changes; a PC card (with `class`) is not adjustable; no adjustment returns an equal card.

### Phase 2 — Choosing it in the card view

- [x] Complete initial implementation
  - `public/js/app-ui/cards/card-api.mjs`: `cardTarget(name, adjustment = '')` gives path `name` or `name?adjustment=elite`; new `parseCardPath(path)` → `{ name, adjustment }` (unknown adjustments read as `''`); new `cardTitle(name, adjustment)` ("Elite Gannandorf").
  - `public/js/app-ui/rules/entry-block.mjs`, `CreatureBlock`: new optional prop `renderName(name)`, used for the heading's name when given (default: the plain name).
  - `public/js/app-ui/cards/stat-block.mjs`, `StatBlock`: passes `renderName` through.
  - `public/js/app-ui/cards/card-view.mjs`, `CardView`: reads `{ name, adjustment }` from the column's path, fetches the card by name and shows `adjustCard(card, adjustment)`. When `canAdjust(card)`, the name is a clickable span (`role="button"`, `data-adjust-name`, dotted underline, tooltip "Click to make it elite or weak") that opens custom-ui's `PillSelectPanel` anchored to it with **Normal**, **Elite** and **Weak**; a pick retargets the panel to `cardTarget(name, adjustment)` with the title `cardTitle(...)`, in place.
  - `public/js/app-ui/workspace/workspace-state.mjs`: new `replaceFloating(id, target, { title })`, which swaps a floating panel's target in place and keeps its `key`, so it keeps its position; `public/js/app-ui/workspace/columns.mjs`, `FloatingColumns`, keys each panel by `panel.key ?? panel.id`. A docked card uses the existing `replaceColumn`.
  - `public/js/app-ui/cards/index.mjs`: the column view gets `state`; the **Edit card** and **Edit card (visual)** actions edit the base card (`parseCardPath(target.path).name`); the `card:` link scheme keeps the `?adjustment=` part, so a document can link `card:Gannandorf?adjustment=elite`.
  - `public/js/app-ui/workspace/column-views.mjs`: a column view's `title` may be a function of its target, so a restored card panel is titled "Elite Gannandorf" rather than its raw path; the card view registers one. `floatCard` and **Open in a column** title the panel the same way.
  - Tests: `cards.test.mjs`: clicking a creature's name and picking Elite shows "Elite Gannandorf", level 4 and AC 21, and the panel's target path is `Gannandorf?adjustment=elite`; picking Normal goes back; a PC card's name is not clickable; Edit card on an adjusted view opens the base card. `workspace-state` test: `replaceFloating` keeps the panel's place in the list and its key.

### Phase 3 — Combat

- [x] Complete initial implementation
  - `public/js/app-ui/combat/index.mjs`, `addCardToCombat(state, path)`: reads `{ name, adjustment }` from the path, applies `adjustCard` before `entryFromCard` (so the entry's name is "Elite Gannandorf" and its HP the adjusted HP), and passes the adjusted card to the Add form when the encounter has started.
  - `public/js/shared/combat-format.mjs`: `newEntry` gains `adjustment: ''`; `entryFromCard(combat, card)` sets `card` to the base name (`baseName` in `monster-adjustment.mjs` drops the "Elite " / "Weak " prefix) and `adjustment` from the adjusted card (`adjustCard` records it on the card it returns as `adjustment`).
  - `server/resource/schemas/gm-data.schema.json`: a combat entry may carry `adjustment` (`"enum": ["", "elite", "weak"]`, default `""`). No migration: entries without it read as no adjustment.
  - `public/js/app-ui/combat/initiative-panel.mjs`, `openCard`: opens `cardTarget(entry.card, entry.adjustment)` titled `cardTitle(entry.card, entry.adjustment)`.
  - Tests: `add-to-combat.test.mjs`: adding `Gannandorf?adjustment=elite` before the encounter gives an entry named "Elite Gannandorf" with HP 63 and `adjustment: 'elite'`; once started, the Add form shows the adjusted name and HP; `initiative.test.mjs`: Show the card on that entry views `Gannandorf?adjustment=elite`. `server/features/gm-data/router.test.mjs` (or combat's): an entry with `adjustment: 'weak'` is accepted and one with `'huge'` is refused.
  - Docs: `docs/cards.md` (a "Monster adjustments" section) and `docs/combat.md` (the entry's `adjustment`).

## Implementation Details

- **The rules** (GM Core, Elite and Weak adjustments), as applied by `adjustCard`. `d` is +2 for Elite and −2 for Weak:
  - **Level**: Elite +1, or +2 when the level is −1 or 0; Weak −1, or −2 when the level is 1.
  - **+d** to AC, every save, Perception, every skill, every strike's `bonus`, every spellcasting group's `dc` and `attack`, and every `DC <n>` written in any ability's text.
  - **Damage +d**: the first dice expression of every strike's `damage` (`1d8+6 B` → `1d8+8 B`; `1d4 piercing` Weak → `1d4-2 piercing`), and every dice expression in an **offensive** ability's text, plus the formula of any roll (`rolls.dN`) an offensive ability's text links to (`roll:dN`). A dice expression followed by `round`, `minute`, `hour`, `day` or `turn` is a duration and is left alone.
  - **The ambiguous case** (abilities usable a limited number of times get ±4) is not detected: every damage change is ±2, the smaller one, as Alex asked.
  - **HP**, by the starting level: Elite +10 at level 1 or lower, +15 at 2–4, +20 at 5–19, +30 at 20+; Weak −10 at level 2 or lower (GM Core gives 1 or 2; lower levels use the same band), −15 at 3–5, −20 at 6–20, −30 at 21+. Weak HP stays at least 1.
  - **Name**: "Elite " or "Weak " in front. The returned card also has `adjustment: 'elite' | 'weak'` and keeps `id`.
  - Attributes, speeds, immunities, weaknesses, resistances, items and spells are unchanged.
- **Gannandorf example** (`campaigns/shadow-of-ashes/cards/gannandorf.json`, level 3, AC 19, HP 48, Perception +6, saves 6/12/6, skills Athletics 10, Stealth 10, Thievery 13, strikes sword +10 `1d8+6 B` and Sneak Attack +14 `1d10+6 piercing`, spells DC 17 attack +9):
  - Elite: level 4, AC 21, HP 63, Perception 8, saves 8/14/8, skills 12/12/15, strikes +12 `1d8+8 B` and +16 `1d10+8 piercing`, spells DC 19 attack 11.
  - Weak: level 2, AC 17, HP 33, Perception 4, saves 4/10/4, skills 8/8/11, strikes +8 `1d8+4 B` and +12 `1d10+4 piercing`, spells DC 15 attack 7.
- **The adjustment lives in the target path** (`Gannandorf?adjustment=elite`), the same way rules links carry `?rank=`. That is what lets Add to combat (a link action that only gets the target), a saved layout and a document link all know it. The base card is still saved and edited once; nothing about the adjustment is written to the card file.
- **Choosing it**: clicking the name, not a dropdown (Alex's change). A pick is a `PillSelectPanel` (a list of choices anchored to the name), never a click-to-cycle. Normal removes the adjustment.
- **Not adjustable**: a card with a `class` (a PC or NPC). Its name is plain text, and an `?adjustment=` on its path is ignored.
