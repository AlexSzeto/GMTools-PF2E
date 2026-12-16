---
version: 1
id: 'card-editor'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-16T04:04:55Z'
completedAt: null
labels: ['story']
attachments: []
order: 'f3'
metadata:
  feature: 'reference-cards'
---

# Card Editor

## Goal

The GM makes a new card or changes one: name, type, traits, illustration, the stat lines and the description, with the stat block updating beside the fields as they type. Save, rename and delete go to the card library.

## Tasks

### Phase 1 — Editing a card

- [x] Complete initial implementation
  - New `public/js/app-ui/cards/card-editor.mjs`: the `card-editor` column view (`{ kind: 'card-editor', path: name }`, `path` empty for a new card; title "New card" or "Edit <name>"), opened docked beside (`openCardEditor(state, name)`).
  - Fields: Name, Type (e.g. `Creature 3`), Traits (comma-separated), Illustration (text field with a picker button that opens a modal listing the image library and `card-illustrations/` files), Description (`Textarea`).
  - Stat lines: one row per line with Name, Action (`Select`: none, one, two, three actions, free, reaction), Text, and toggles **New line** and **Rule above**; each row has move up, move down and remove buttons; **Add line** below.
  - A live `StatBlock` preview of the draft beside the fields (below them when the column is narrow).
  - **Save** (`saveCard(draft, originalName)`; shows the server's error in `ErrorPanel` above the buttons; a new card's editor then becomes that card's editor), **Delete** (asks in a modal first; closes the editor), **Cancel** closes without saving. **Cancel** asks before closing when there are unsaved changes (the panel's own close button is the workspace's and does not ask).
  - Tests: `card-editor.test.mjs` (loads a card into the fields; editing a line updates the preview; adding, moving and removing lines; save sends the card and the original name; a taken name shows the error; delete asks first).

## Implementation Details

- The editor works on a draft copy and saves on **Save** only, unlike documents: a card is a small record, and a half-typed stat line should not reach the table.
- Unknown fields of the card are kept through the draft.
