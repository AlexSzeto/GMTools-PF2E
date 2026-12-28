---
version: 1
id: 'creature-builder'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-28T20:11:16.163Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVV'
metadata:
  feature: 'reference-cards'
---

# Creature Builder

## Goal

The card editor fills a card's numbers from the GM Core creature-building tables: the GM picks a level, a size and a road map preset (or each stat's tier by hand) and gets perception, attributes, skills, AC, saves, HP, strikes and spell DC as stat lines. A Pathbuilder 2e JSON export becomes a card in one step.

## Tasks

### Phase 1 — GM Core tables and the builder

- [x] Complete initial implementation
  - New `public/js/shared/gm-core-tables.mjs`: the old app's tables (`dm-data.js`) as data: attribute modifiers, perception, skills, AC, saving throws, hit points, resistances and weaknesses, strike attack bonus and damage, spell DC and attack, by level −1 to 24, with their tier labels; `ROAD_MAPS` (the old presets: Brute, Sniper, Cleric, Fighter (Strength and Dexterity), Rogue, Ranger) and `SIZES`.
  - New `public/js/shared/creature-builder.mjs` `buildCreature({ name, level, size, traits, tiers, skills, strikes, abilities, spellDc, speed })` → a card: type `Creature <level>`, traits with the size first, stat lines in the old card order (Perception, Languages, Skills, Str to Cha, Items, AC with Fort/Ref/Will, HP, Speed, strikes, abilities, Spells). Strike damage `XdY+Z` from the damage table. Where a table gives a range (skills, HP), the higher end. `applyRoadMap(creature, name)` sets a preset's tiers (first choice of each), skills, strikes and abilities.
  - Card editor: a **Build from tables** button opens a modal (`creature-builder-panel.mjs`) with level (−1 to 24), size, road map, a tier `Select` per stat (perception, each attribute, AC, each save, HP, spell DC: Extreme to Terrible where the table has it), skills (name and tier rows), strikes (name, description, actions, attack tier, damage tier, damage type) and a preview; **Use these numbers** replaces the editor draft's stat lines and type (keeping name, traits beyond size, description, illustration).
  - Tests: `creature-builder.test.mjs` (a level 3 brute's numbers match the tables; a preset fills tiers; strikes format; level −1 and 24 bounds); `creature-builder-panel.test.mjs` (the modal fills the editor).

### Phase 2 — Pathbuilder import

- [x] Complete initial implementation
  - New `public/js/shared/pathbuilder.mjs` `pathbuilderToCard(json)`: the old app's conversion (`rule-to-card.js`): perception (with darkvision), languages, skills with lores, attribute modifiers, items, AC and saves, HP, feats, speed, weapons as Strike lines (striking runes add dice). Proficient ranks add the character's level, which the old conversion left out. Accepts the export's whole object (`{ success, build }`) or `build` alone; throws a plain message when it is not a Pathbuilder build.
  - Card editor: **Import from Pathbuilder** opens a modal with a `Textarea` for the JSON and an **Import** button; errors show in `ErrorPanel`; a good import replaces the draft's name, type, traits and stat lines, keeping description and illustration (the GM still presses Save).
  - Tests: `pathbuilder.test.mjs` with a trimmed sample build (numbers, lores, darkvision, weapons, not-a-build error).

## Implementation Details

- The GM Core numbers are the same as the old app's tables, which follow GM Core's "Building Creatures" tables.
- Tier index order everywhere: Extreme 0, High 1, Moderate 2, Low 3, Terrible 4 (HP: High 0, Moderate 1, Low 2), as in the old app.
