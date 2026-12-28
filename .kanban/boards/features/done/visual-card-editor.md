---
version: 1
id: 'visual-card-editor'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T22:10:00Z'
modified: '2026-12-28T20:11:17.361Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Visual Card Editor

## Goal

A second way to make a card, **New card (visual)**, beside the current form editor so the two can be compared. The card is edited as it will look: the finished stat block at normal size, where every value is a clickable slot. A slot opens a small panel (or a modal, for a strike, ability or other compound entry) with its field already focused. Numbers that have a GM Core table show the table tier beside the number, are kept as the table's roll plus a hand adjustment, and can be rerolled. A slimmed-down **Build from tables** modal sets every tier at once from a road map.

## Tasks

### Phase 1 — Core rolls and the visual draft (shared logic)

- [x] Complete initial implementation
  - `public/js/shared/creature-builder.mjs`: export `CORE_STATS`, keyed by core stat id (`perception`, `str` … `cha`, `ac`, `fort`, `ref`, `will`, `hp`, `skill`, `strikeBonus`, `spellDc`, `spellAttack`, `resistance`), each `{ label, table, tiers, ranged, column? }`; `rollCore(statId, level, tier, random = Math.random)` (a fixed table gives its value; a ranged one a whole number between its minimum and maximum, as the old creator's `rollBetween` did); and `rangeBottom(table, level, tier)`.
  - New `public/js/app-ui/cards/visual-draft.mjs`:
    - `visualFromCard(card)` → the visual draft (shape in Implementation Details); every number is a core number with `tier: null`.
    - `cardFromVisual(draft)` → the card, written like `cardFromDraft` (fields the editor does not show are kept from `base`; empty fields are dropped; `id` and `kind` left out). Only final numbers are written; tiers and rolls are not saved.
    - `coreValue(n)`, `setCoreValue(n, value)`, `setCoreTier(n, statId, level, tier, random)` (keeps the adjustment), `rerollCore(n, statId, level, random)` and `rerollAll(draft, random)` (every number with a tier gets a new roll at the draft's level and keeps its adjustment; tiers are untouched); `setLevel(draft, level, random)` rerolls the same way.
    - `moveItem(list, from, to)` for drag-and-drop reordering.
  - Tests: `public/js/shared/creature-builder.test.mjs` (`rollCore` for a fixed table, a ranged table with a stub random at 0 and at 0.999, an out-of-range level clamps) and new `public/js/app-ui/cards/visual-draft.test.mjs` (card → draft → card round trip keeps every shown field and unknown fields; empty fields are dropped; a tier change keeps the adjustment, so Moderate rolled 15 and set to 17 is roll 15 + 2, and a reroll to 14 gives 16; `rerollAll` leaves untiered numbers and tiers alone; `moveItem`).

### Phase 2 — The visual editor

- [x] Complete initial implementation
  - `public/js/app-ui/rules/entry-block.mjs`: export `statBlockClass(theme, { size })` (the existing `blockClass`), where `size: 'normal'` gives a 16px heading and 14px text, and `'small'` (default) keeps today's 14px and 12px.
  - New `public/js/app-ui/cards/visual-card-editor.mjs`, column kind `card-visual-editor` (path = card name, empty for a new card), registered in `public/js/app-ui/cards/index.mjs` with title "New card (visual)" / "Edit <name> (visual)" and the default 560px width:
    - The card in stat block order (as `CreatureBlock` draws it) at normal size. Each value is a **slot**: a filled slot shows its value and is clickable; an empty one is a **blank slot** with the field's hint text (or its label) inside a faded dashed outline, always visible.
    - Lists (traits, senses, languages, skills, items, immunities, weaknesses, resistances, speeds, strikes, abilities by section, spellcasting, feats) end in a blank slot that adds an entry, and their entries reorder by drag and drop within the same list.
    - A single value opens the **field panel** (new `public/js/app-ui/cards/field-panel.mjs`), anchored under the slot, with its input focused: Enter or a click outside applies, Escape cancels. A number with a core table also shows the tier (None or the table's tiers), the roll and adjustment ("Moderate 15 +2"), and a Reroll button; a size or other choice shows a select. Remove (for a list entry) is in the panel too.
    - A strike, ability, spellcasting group, skill, weakness or resistance opens a **modal** with all its fields (first field focused), with Remove for an existing entry.
    - Panel actions: **Build from tables** (Phase 3), **Reroll** (every tiered number, tiers untouched), and Save / Cancel / Delete with the same rules as the form editor (Save needs a name; a dirty Cancel asks; Delete asks).
  - `public/js/app-ui/cards/cards-panel.mjs`: a **New card (visual)** button beside **New card**; `public/js/app-ui/cards/index.mjs`: an **Edit card (visual)** link action beside **Edit card**.
  - Tests in new `public/js/app-ui/cards/visual-card-editor.test.mjs`: a new card shows blank slots with hint text; clicking Name opens the panel with its input focused and Enter writes the name; a Perception tier sets the value to the table's roll, typing a number keeps the tier and shows the adjustment, and Reroll keeps the adjustment; adding a strike through its modal shows it on the card; dragging the second trait onto the first reorders them; Save posts the card with the final numbers only.
- [x] Drop an entry on its list's empty slot to move it to the end
  - `public/js/app-ui/cards/visual-card-editor.mjs`: the blank add slot of every draggable list (string lists through `stringList`, modal lists through `modalList`) takes a drop from the same list and group, shows the drop outline while one is over it, and moves the dragged entry to the end of the list (`moveItem(list, from, list.length)`). For a grouped list (abilities by where they're shown) the entry goes to the end of the whole array, which is the end of its group. A drop from another list is refused, as on entries.
  - Test in `visual-card-editor.test.mjs`: dragging the first trait onto the traits blank slot makes it the last trait; a sense dropped on the traits blank slot changes nothing.
- [x] Blank slots name their section instead of an example value
  - `public/js/app-ui/cards/visual-card-editor.mjs`: a blank slot reads `set <field>` for a single value and `add <entry>` for a list's next entry, all lowercase ("set name", "set perception", "set ac note", "add sense", "add resistance", "add strike", "add interaction ability" / "add defensive ability" / "add offensive ability", "set description"), with the same dashed outline everywhere. The field panel and the modals keep their example placeholders ("darkvision", "fire").
  - Tests in `visual-card-editor.test.mjs`: the blank slots include those prompts and every one matches `^(set|add) [a-z ]+$`; the "add sense" panel input still has the placeholder "darkvision".
  - Docs: the visual editor section of `docs/cards.md`.

### Phase 3 — Build from tables

- [x] Complete initial implementation
  - New `BuildFromTables` modal in `public/js/app-ui/cards/build-from-tables.mjs`, opened by the editor's **Build from tables** action (reusing the form builder's layout from `creature-builder-panel.mjs`): the card's level as text, a Road map select, the tier selects for Perception, attributes, AC, saves, HP and spell DC, the skills (name and tier) and the strikes (name, attack tier, damage tier, damage type). Nothing else.
  - Logic in `public/js/app-ui/cards/visual-draft.mjs`: `buildFromVisual(draft)`, `applyRoadMapToBuild(build, name)` (a road map's skills are matched by name, its strikes' tiers go on the card's strikes in order, extra map strikes are added) and `applyBuild(draft, build, random)`; `withDamageDice` moves here too.
  - It starts from the visual draft's tiers (None where a number has none). Choosing a road map applies it. Confirm writes the tiers back and rolls the core values again (a number whose tier changed starts with no adjustment; one whose tier stayed keeps its adjustment); skills and strikes are matched to the draft's entries (kept entries keep their other fields, new ones are added, removed ones are removed). Road map abilities are not added.
  - Tests: `visual-draft.test.mjs` (a build from a draft; the Brute road map's tiers; confirm keeps an unchanged tier's adjustment, starts a changed one from the roll, leaves None alone, keeps a strike's traits and effects; the spell tier sets DC and attack) and `visual-card-editor.test.mjs` (confirming Brute sets Perception, AC, Str and the strike's attack on the card; a kept strike keeps its traits; Cancel changes nothing).
  - Docs: `docs/cards.md` gains a "Visual editor" section.
- [x] Fix issues found on the review server
  - A new card's editor (path `''`, form or visual) failed to save the open layout: `server/resource/schemas/gm-data.schema.json` drops `minLength` on the column and floating `target.path`; `server/features/gm-data/router.test.mjs` checks a layout holding a new-card editor saves.
  - A filled value ran into its label ("Perception+4"): `label()` in `visual-card-editor.mjs` now ends with a space.
  - The strike modal's Actions select fits its text (`widthScale="auto"`); the build modal's "Damage type" column is labelled "Type" so the strike row stays on one line.

## Implementation Details

- **Visual draft**: `{ base, name, level, size, class, rarity, traits: string[], perception, perceptionNote, senses: string[], languages: string[], languageNote, skills: [{ uid, name, value: core }], str…cha: core, items: string[], ac, acNote, fort, ref, will: core, saveNote, hp: core, hpNote, immunities: string[], weaknesses / resistances: [{ uid, type, value: core, note }], speeds: string[] ("25 feet", "fly 40 feet"), speedNote, strikes: [{ uid, base, name, range, actions, bonus: core, damage, damageTier, traits: string[] }], abilities: [{ uid, base, name, actions, category, traits: string[], body }], spellcasting: [{ uid, base, name, tradition, type, dc: core, attack: core, focusPoints, ranks (text) }], feats: string[], body, illustration }`.
- **Core number** (`core`): `{ value: number|null, tier: number|null, roll: number|null }`. With a tier, `value = roll + adjustment`, and the adjustment is `value - roll`; without one, `value` is typed by hand. Typing a number never clears the tier.
- **Rolls**: a ranged table (HP, skills, resistances and weaknesses) rolls a whole number between its minimum and maximum; every other table has one value per tier, so its "roll" is that value and a reroll leaves it unchanged. Changing the level rerolls every tiered number.
- **Strike damage** has a damage tier (from `strikeDamage(level, tier)`) that fills the dice; the damage type is typed after it. Damage is text, so it has no adjustment.
- Tiers and rolls live only while the card is open; the card saves final numbers. A card opened again starts with every tier at None.
- **Blank slot** style: the documents' Add a paragraph slot (dashed `dropAreaBorder`, secondary text), at a fixed faded opacity and always visible.
- The form editor and its Build from tables stay as they are, for comparison.
