---
version: 1
id: 'rules-items-and-bestiaries'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-28T17:40:00Z'
modified: '2026-12-28T20:11:16.955Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'rules-reference'
---

# Items and every bestiary in the rules library, items linked by name

## Goal

The rules library holds every Foundry equipment entry and the creatures of every bestiary, and an item named on a creature, a homebrew card or a combatant's Items in the initiative tracker opens its equipment entry.

## Tasks

### Phase 1 — Import items and the other bestiaries

- [x] Complete initial implementation
  - `public/js/shared/rules-format.mjs`: `ENTRY_KINDS` gains `item` (after `creature`), `KIND_LABELS.item = 'Item'`. `server/resource/schemas/rules-entry.schema.json`: `kind` enum gains `item`.
  - New `server/features/rules/import/mappers/item.mjs` (`mapItem`): a Foundry `equipment-srd` document (types weapon, armor, shield, consumable, equipment, treasure, ammo, backpack, kit) → `{ id: item/<slug>, kind: 'item', name, level, rarity, traits, category, stats, body, rolls?, source }`. `category` is the item type in words (Weapon, Armor, Shield, Consumable, Equipment, Treasure, Ammunition, Container, Kit). `stats` holds labelled strings: Price (`1 gp`, `5 gp per 10`, `—` when none), Bulk (`L`, `—` or the number), Usage (in words), Hands; weapons Damage (`1d8 slashing`), Category, Group, Range, Reload; armor AC Bonus, Dex Cap, Strength, Check Penalty, Speed Penalty, Group; shields AC Bonus, Hardness, HP, BT. Price-only entries (no description) keep their stats and an empty body. `source` keeps book, license and remaster (`sourceOf`).
  - `server/features/rules/import/import.mjs` (`LIBRARY_PACKS`): after the existing packs (so no id already handed out changes), `equipment-srd` with `mapItem`, then every other Actor pack in `system.pf2e.json` order with `types: ['npc']` and `mapCreature` (the bestiaries, NPC Gallery, Dark Archive…). The pack list comes from `system.pf2e.json`, skipping the three creature packs already listed.
  - Import report (`report.md`, written by `library-writer.mjs` from `runImport`'s report): a section **Creature items with no item entry** listing each unmatched item name (matched with `createItemIndex`, below) with how many creatures carry it, and the match rate.
  - Shared matcher `public/js/shared/item-names.mjs`: `itemNameKey(name)` (lowercase, accents and apostrophes folded, punctuation to spaces) and `createItemIndex(summaries)` → `{ idFor(name) }`, which matches case-insensitively and, when several item entries share a name, prefers the remaster one, then the lowest id.
  - Traits: `mapTraits` already maps every trait description in the language files; the report adds **Item traits with no trait entry**, each trait items carry whose base name (`deadly-d10` → `deadly`) has no trait entry.
  - Tests: fixtures under `server/features/rules/import/fixtures/` for a weapon, a price-only treasure, two items sharing a name (legacy and remaster), and a creature from a second bestiary carrying a matched and an unmatched item. `import.test.mjs` asserts the item entries (stats, empty body for the price-only one, source), the creature from the new pack, and the report's unmatched list. `item-names.test.mjs` asserts the matcher (case, apostrophes, remaster preferred, no match → null).

- [x] Read the two casting types and ability categories the entry format lacks
  - `server/features/rules/import/mappers/creature.mjs`: a spellcasting type outside prepared/spontaneous/innate/focus/ritual (Foundry's `items`, Heh Shan-Bao's scroll thaumaturgy) reads as innate; an ability category outside interaction/defensive/offensive (Inizkar's `familiar`) reads as offensive. The full import was blocked on these two creatures.

### Phase 2 — Link items by name

- [x] Complete initial implementation
  - `server/features/rules/library.mjs`: keeps a `createItemIndex` over its summaries (rebuilt with them) and adds `itemIds(names)` → `{ [name]: id|null }`. New route `GET /api/rules/item-links?name=…&name=…` (`router.mjs`, at most 200 names) returns `{ links }`. Each name that matches nothing is logged once, at info level on source `rules` ("No item entry named …"); the match rate over library creatures is in the import report (Phase 1), since creature summaries carry no items.
  - New `public/js/app-ui/rules/item-links.mjs`: `itemLinkFor(name)` resolves a name through that route, batching the names asked for within 30 ms and caching answers (unmatched too) for the page's life; `useItemLinks()` redraws a component as answers arrive; `clearItemLinks()` for tests.
  - `public/js/app-ui/rules/entry-block.mjs` (creature Items line): an item with no `id` uses the resolved id, drawn as the existing `RulesLink` (the document link style); unmatched names stay plain text. Homebrew cards draw through the same block.
  - `public/js/app-ui/combat/uses-panel.mjs`: an item use with no `id` uses the resolved id, so a click shows its entry like any other linked use; unmatched stays as it is (right-click menu).
  - Tests: library `itemIds` (remaster preferred, unmatched null) and the route; entry-block links a resolved item and leaves an unmatched one plain; the uses panel opens a resolved item's entry.

### Phase 3 — On the review server

- [x] Complete initial implementation
  - Copy `/mnt/ai/gmtools-rules` to `/mnt/ai/gmtools-rules-full` and import into it (`npm run rules:import -- --to /mnt/ai/gmtools-rules-full`), so 3290 and 3294, which share `/mnt/ai/gmtools-rules`, are untouched. Point 3293's `server/config.json` `rules.rulesRoot` at it (backed up to `/mnt/ai/scratch/` first) and restart `gmtools-player-management`.
  - Measure on Jarvis: cold start (index rebuild) and warm start (cache) time, resident memory, cache file size, library size on disk.
  - Update `docs/rules.md` (What, entry kinds, item fields, item links) and `docs/combat.md` (item uses link by name); `docs/cards.md` (a card's items link by name) and `docs/backups.md` (library size with everything imported).
  - `server/features/rules/import/mappers/item.mjs`: weapon and armor Category and Group read as words (`heavy barding`, not `heavy-barding`).

## Implementation Details

- **Scope (Alex, 2026-12-28)**: "add the rest of the items/traits/creatures into the data set", then link items "on the rules and homebrew cards as well as the initiative tracker to the corresponding equipment card by name". Monster Core 1 and 2 and NPC Core are already complete (1,208 creatures). Out of scope: feats, hazards, rune and bulk math; formulas that need a character stay as words.
- **Why link at display time**: homebrew cards are hand-made and combat entries already exist, so ids are not written into them; the name is looked up when shown. Library creatures resolve the same way, so one matcher serves all three.
- **Hand edits**: unchanged; the writer keeps an edited file and writes Foundry's version beside it.
- Counts at the pinned commit: 6,005 equipment documents (4,430 remaster, 199 price-only per the feasibility report), about 5,360 creatures in 60 more Actor packs.
