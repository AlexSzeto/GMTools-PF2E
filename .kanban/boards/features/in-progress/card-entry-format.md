---
version: 1
id: 'card-entry-format'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T06:01:33Z'
modified: '2026-12-16T06:01:33Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h8'
metadata:
  feature: 'reference-cards'
---

# Cards as Rules Entries

## Goal

A reference card is a creature in the rules entry format, one file per card, so cards and library creatures share one stat block and a library creature can become a card.

## Tasks

### Phase 1 — Cards as Rules Entries

- [x] Complete initial implementation
  - Cards are `cards/<slug>.json` in the campaign (`campaign` service gains the `cards` folder); `server/features/cards/` rewritten: the sanitizer sets `id` and `kind`, trims, and checks the rules entry schema; saves are queued and atomic; a rename removes the old file; 409 when a name or a file is taken.
  - `card.schema.json` removed; `data.json`'s old `cards` list is not read (Alex, 2026-12-16: no legacy format).
  - `public/js/shared/card-format.mjs`, `creature-builder.mjs` and `pathbuilder.mjs` write the new fields; the editor (`card-editor.mjs`, `card-draft.mjs`) has fields and rows for strikes, abilities and spellcasting, and gives spells their library ids on save.
  - Combat uses come from `items` and `spellcasting`, with library ids.
  - `docs/cards.md`, `docs/server.md` and `docs/combat.md` rewritten for the format.
