---
version: 1
id: 'one-card-editor'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T01:00:00Z'
modified: '2026-12-28T20:11:16.582Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVV'
---

# One Card Editor, Playing-Card Panels and Counted Joins

## Goal

Four changes Alex asked for together:

- A floating card panel is 350 × 490, a playing card's 5:7.
- The visual editor is the only card editor. The old form editor, its buttons and its code are gone, and the visual editor takes over the old editor's labels ("New card", "Edit card") and its other jobs.
- **Add to combat** is now **Join encounter**.
- The Add a creature modal loses its "It joins in initiative order…" hint and gains a **Count** field (default 1). Each counted copy is its own row.

## Tasks

### Phase 1 — Card size and Join encounter

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/column-views.mjs`: `registerColumnView` takes an optional `height`, the floating height of that kind. New `defaultFloatingHeight(kind)` returns it, or `FLOATING_HEIGHT` (420) when none is set.
  - `public/js/app-ui/workspace/columns.mjs`, `FloatingColumn`, sizes a floating panel by `defaultFloatingHeight(panel.target.kind)`. A docked column keeps its full height.
  - `public/js/app-ui/rules/entry-block.mjs`: new `CARD_PANEL_HEIGHT = 490`, beside `CARD_COLUMN_WIDTH = 350`. `public/js/app-ui/cards/index.mjs` (the `card` view) and `public/js/app-ui/rules/index.mjs` (the rules view, which shares the card width) register that height.
  - `public/js/app-ui/combat/index.mjs`: the card link action's label is **Join encounter** (id `add-to-combat` kept). The Initiative panel's empty-state text in `public/js/app-ui/combat/initiative-panel.mjs` says "Join encounter".
  - Docs: the floating size in `docs/workspace.md`; **Join encounter** in `docs/cards.md` and `docs/combat.md`.
  - Tests:
    - `cards.test.mjs` ("a card opens 350px wide…"): a floating card is 350px wide and 490px high.
    - `add-to-combat.test.mjs`: the action is labelled "Join encounter" and is found by that text in the card view.
    - Any other test matching "Add to combat" is updated.

### Phase 2 — The visual editor is the card editor

- [x] Complete initial implementation
  - Move `IllustrationPicker` from `card-editor.mjs` to a new `public/js/app-ui/cards/illustration-picker.mjs`. The visual editor imports it from there.
  - Move `PathbuilderImport` from `creature-builder-panel.mjs` to a new `public/js/app-ui/cards/pathbuilder-import.mjs`.
  - The visual editor's panel actions gain **Import from Pathbuilder**. It replaces the draft with `visualFromCard(pathbuilderToCard(json))`, keeping the draft's description and illustration (as the old editor did).
  - `public/js/app-ui/cards/visual-card-editor.mjs`:
    - New `startingCard` store and `openVisualCardEditorWith(state, card)`. A new-card editor that opens, or is already open, takes the card as its draft.
    - New `cardFromEntry(entry)`, moved from `card-editor.mjs`.
    - Titles drop "(visual)": "New card" and "Edit <name>".
  - `public/js/app-ui/rules/index.mjs`: **Make a card** opens the visual editor with `openVisualCardEditorWith(state, cardFromEntry(entry))`.
  - `public/js/app-ui/cards/index.mjs`:
    - The old `card-editor` view, its `registerCardEditorTool` hook and its tool list are gone. The `card-editor` kind now renders `VisualCardEditor`, so a saved layout with an old editor open still opens an editor.
    - The column view's title becomes "Card editor".
    - The **Edit card** action opens the visual editor. **Edit card (visual)** is removed.
  - `public/js/app-ui/cards/cards-panel.mjs`: one **New card** button, which opens the visual editor. The **New card (visual)** button and its `onNewVisual` prop are gone.
  - Delete `public/js/app-ui/cards/card-editor.mjs`, `public/js/app-ui/cards/creature-builder-panel.mjs` and `public/js/app-ui/cards/creature-builder-panel.test.mjs`.
  - `public/js/app-ui/cards/card-draft.mjs` keeps only what is still used (`withSpellIds`, `numberFrom` and their helpers).
  - The shared builders in `public/js/shared/creature-builder.mjs` stay, because the visual editor uses them.
  - Tests:
    - `cards.test.mjs` drops its form editor tests. "New card opens the editor beside" opens the visual editor.
    - `visual-card-editor.test.mjs`:
      - Saving with a new name follows the rename.
      - A name another card has shows the server's error.
      - Delete asks first.
      - Make a card (through `openVisualCardEditorWith`) fills a new editor.
      - Import from Pathbuilder fills the draft.
    - Every test that clicked "New card (visual)" or "Edit card (visual)" uses the new labels.
  - Docs: `docs/cards.md` describes one editor, the visual one; the form editor sections go.

### Phase 3 — Counted joins

- [x] Complete initial implementation
  - `public/js/app-ui/combat/initiative-panel.mjs`, `AddForm`:
    - The "It joins in initiative order; without one, at the end." caption is removed.
    - A **Count** input (`#combat-add-count`, compact, numeric, default 1) sits after HP. It takes a whole number from 1 to 20; anything else shows the form error "Count is a whole number from 1 to 20."
    - `onAdd` gets `count`, and the panel inserts that many entries, each built as one entry was before. `uniqueEntryName` numbers them as it numbers any second copy ("Goblin", "Goblin 2", "Goblin 3"). All of them take the initiative and HP typed.
  - Tests in `initiative.test.mjs`:
    - Adding "Goblin" with Count 3 makes rows Goblin, Goblin 2 and Goblin 3.
    - The hint text is gone.
    - Count 0 shows the error and adds nothing.

- [x] No Cancel button
  - `public/js/app-ui/cards/visual-card-editor.mjs`: the editor's **Cancel** goes, with `cancel`, the `dirty` flag and the "Close without saving?" confirmation it opened; closing the panel does the same. The row keeps **Delete** (for a saved homebrew) and **Save**; the confirmation modal is only for Delete.
  - Test in `public/js/app-ui/cards/visual-card-editor.test.mjs`: the editor's action row has Save (and Delete for a saved homebrew) and no Cancel.

## Implementation Details

- **Why the `card-editor` kind stays registered**: a saved layout stores open columns by kind and path. Without the kind, the restored column would say "Nothing can show a card-editor yet". It now opens the one editor on the same path.
- **Rules entries are cards too.** They have shared the 350px card width since `narrow-card-columns`, so they take the 490 height as well.
- **Count limit**: 20 copies in one go keeps a slip of the keyboard from filling the list. The combat holds at most `MAX_ENTRIES` (100).
