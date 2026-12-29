---
version: 1
id: 'initiative-adding'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T23:58:00Z'
modified: '2026-12-28T23:58:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a5'
metadata:
  feature: 'release-6'
---

# Initiative Adding

## Goal

Adding creatures to the Initiative panel is quicker: a creature or homebrew dropped on the "Add a creature…" row joins, every card that joins asks how many, copies share a name and are told apart by a token number in their notes, typing one copy's initiative sets it for all of them, and blank values before the encounter look like the homebrew editor's blank slots.

## Tasks

### Phase 1 — Copies, count and shared initiative

- [x] Complete initial implementation
  - `public/js/shared/combat-format.mjs`: add `creatureKey(entry)` (null for a party row; else the card name and adjustment, the rules id and adjustment, or the lower-cased name) and `addCopies(combat, fields, count)`, which inserts `count` entries made with `newEntry(fields)` (same name) through `insertEntry`, numbering copies in their notes as `Token n`; add `shareInitiative(combat, id, value)`, which sets `initiative` on the entry and every row with the same `creatureKey`
  - `entryFromCard` keeps the card's name as it is (no `uniqueEntryName`)
  - `public/js/app-ui/combat/initiative-panel.mjs` `AddForm`: no Initiative field; Name (typed creatures only), HP and Count; `onAdd` calls `addCopies`
  - `InitiativePanel` `commit` for `initiative` calls `shareInitiative`
  - `public/js/app-ui/combat/index.mjs` `join`: a card always opens the add form (before and during the encounter); a card a party member links to adds nothing, since the party's row is already there
  - Tests: `combat-format` unit tests for `addCopies` (tokens, continuing numbers, a lone earlier copy becoming Token 1) and `shareInitiative`; panel tests for the form without initiative and the shared initiative; `add-to-combat.test.mjs` for the count form before the encounter and the party card

### Phase 2 — Drop to add, blank-slot look

- [x] Complete initial implementation
  - `initiative-panel.mjs` end row (`data-row-end`) takes a dragged Card Grid card or Rules and Homebrews result (`isAnyCardDrag` / `droppedCardTarget` from `workspace/card-grid.mjs`) with the drop outline; a homebrew (`kind: 'card'`) or a library creature (`creature/…`) joins through `onDropTarget`, anything else shows a problem
  - `index.mjs` passes `onDropTarget` to `InitiativePanel`, calling `addCardToCombat` or `addRulesCreatureToCombat`
  - Before the encounter, a blank Init, HP or Notes shows its label (`Init`, `HP`, `Notes`) in a faded dashed box, the homebrew editor's blank slot; during the encounter they look as before
  - Tests: drop of a homebrew target and of a grid card opens the count form; a non-creature drop shows the problem; blank labels carry the blank-slot class only before the encounter
  - `docs/combat.md` updated

## Implementation Details

- **Same creature** (`creatureKey`): rows from the same homebrew (with the same Elite/Weak adjustment), the same library creature, or typed creatures with the same name. Party rows never match.
- **Token numbers**: when a creature has more than one row after an add, every row of it gets `Token n` in its notes. Numbers continue from the highest `Token n` already on that creature's rows; an earlier row with blank notes and no token is numbered first, in list order. A single copy of a creature gets no token.
- **No initiative on add**: a new row has no initiative, so it goes to the end of the list (during the encounter too); before the encounter, Start encounter sorts it once its initiative is typed.
- **Shared initiative**: typing an initiative on a row sets the same number on every row of the same creature, as the old DM tools did.
