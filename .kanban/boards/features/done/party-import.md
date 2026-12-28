---
version: 1
id: 'party-import'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:23:42Z'
modified: '2026-12-28T20:11:16.660Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'player-management'
---

# Party Import

## Goal

A player character from a Pathbuilder 2e export joins the party with its numbers filled in, and can also be kept as a reference card.

## Tasks

### Phase 1 — Pathbuilder into the party

- [x] Complete initial implementation
  - `public/js/shared/pathbuilder.mjs`: `pathbuilderToMember(json)` gives `{ name, class, maxHp, ac, perception, fort, ref, will }` from the same numbers as `pathbuilderToCard`, and `pathbuilderLevel(json)`.
  - Party panel: **Import from Pathbuilder** opens a modal (a `Textarea` and **Import**, errors in `ErrorPanel`, as in the card editor). A new name adds a member; a name already in the party updates that member's numbers (the modal says which before Import). **Also save as a reference card** (checkbox, on by default) saves `pathbuilderToCard`'s card and sets the member's `card`. When the party has no members yet, the import also sets the party level.
  - Tests: import adds a member with the right numbers, a second import updates it, the card is saved and linked, a bad paste shows the error.
