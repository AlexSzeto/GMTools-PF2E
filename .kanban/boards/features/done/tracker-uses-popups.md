---
version: 1
id: 'tracker-uses-popups'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T00:10:00Z'
modified: '2026-12-28T20:11:17.280Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Tracker Uses in Popup Panels

## Goal

In the initiative tracker, a combatant's items and spells no longer sit on its row as checkboxes. The row shows an **Items** and a **Spells** link, and each opens its own popup panel. Each use is a stack with a count, not one checkbox per copy. Spells are grouped by rank, labelled as on the card ("1st", "2nd"). Each use works like a condition: a left click opens its rules card, and a right click opens a menu to add one, subtract one or set the number. A popup panel can hold another popup (the right-click menu, then a number prompt) without closing, and the same mechanism supports any number of layers.

## Tasks

### Phase 1 — Stacked uses

- [x] Complete initial implementation
  - `public/js/shared/combat-format.mjs`:
    - `usesFromCard(card)` returns one stack per item or spell: `{ label, id?, count, kind: 'item' | 'spell', rank? }`. An item's `count` is its card count (default 1). A spell's is its copies; `rank` is its spellcasting rank, and its `id` keeps `?rank=N`. The same item or spell (same kind, label, id and rank) listed twice is one stack with the counts added. Untracked spells stay out (cantrips, constant and at-will spells, focus spells, rituals).
    - New `stackUses(uses)`: turns uses saved by an earlier build (one `{ label, used, id? }` per copy) into stacks. `count` is the number of copies not used. A use whose id starts with `spell/` becomes a spell, with its rank read from `?rank=`; any other use is an item. Uses that already have a `count` are returned as they are, so running it twice changes nothing.
    - New `changeUseCount(entry, index, delta)` and `setUseCount(entry, index, count)`, which return the entry's new `uses`. A count stays between 0 and 99.
  - `server/features/gm-data/sanitizer.mjs`, `dropRetiredCombatFields`: each entry's `uses` go through `stackUses`. This runs on load and on every combat save (`server/features/combat/service.mjs` already calls it), so old data converts without a migration script, the same way retired fields are dropped today.
  - `server/resource/schemas/gm-data.schema.json`: a use is `{ label, id?, count (integer 0–99, default 1), kind ("item" | "spell", default "item"), rank? (integer 0–10) }`. `used` is no longer accepted.
  - Tests:
    - `public/js/shared/combat-format.test.mjs`: the hound's uses become stacks (collar ×1, healing potion ×2, heal ×2 at rank 2, invisibility, bless) with kinds and ranks; the same spell listed twice at one rank is one stack.
    - `stackUses`: three copies with one used gives count 2; a `spell/heal?rank=2` use gives kind spell, rank 2; running it on its own output changes nothing.
    - The count helpers clamp at 0 and 99.
    - `server/features/combat/router.test.mjs`: a save with old-style uses is stored as stacks; a use with `count: -1` is refused.

### Phase 2 — Popup layers and the Items and Spells panels

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/popup-layers.mjs`: a stack of open popups, in the order they opened. `pushPopupLayer({ element, exempt?, onClose?, managed })` adds one and returns a function that removes it. A single document listener (mousedown and Escape, capture phase) serves every layer:
    - A mousedown closes every **managed** layer above the deepest layer that contains the target (all of them when no layer contains it). A layer's `exempt` element (the button that opened it) counts as inside it, so clicking that button toggles the popup rather than closing and reopening it.
    - Escape closes only the top layer, and only when that layer is managed.
    - An **unmanaged** layer (the context menu, the number prompt) still closes itself, as it does today. Registering it only tells the layers below that a click inside it is not outside them.
  - `public/js/app-ui/workspace/context-menu.mjs`, `ContextMenuHost`, and `public/js/app-ui/workspace/number-prompt.mjs`, `NumberPromptHost`: each pushes an unmanaged layer while it is open.
  - New `public/js/app-ui/workspace/popup-panel.mjs`, `PopupPanel({ x, y, align, heading, exempt, onClose, children })`:
    - It is drawn like the number prompt: elevated, `role="dialog"`, `aria-label` set to the heading, and `data-popup-panel`.
    - It is placed with `menuOrigin` and `clampToViewport`, and portalled to `document.body`.
    - It pushes a managed layer. Each layer sits above the ones below it (z-index 14000 plus its depth), under the context menu (15000).
    - It carries `KEEP_PANELS_ATTRIBUTE`, so floating registry panels stay open while it is.
  - New `public/js/app-ui/combat/uses-panel.mjs` holds `UsesButtons` and `UsesPanel`.
  - `public/js/app-ui/combat/initiative-panel.mjs`:
    - The second line drops the checkboxes and shows **Items (n)** and **Spells (n)** buttons, with n the stacks left above 0. Each is drawn like a condition, and shown only when the entry has that kind of use.
    - Each button opens a `PopupPanel` under it, headed "Items: <name>" or "Spells: <name>". The panel reads the live entry, so a change shows at once.
    - Items show as one comma-separated line of `label ×count` (no ×1 shown). Spells show one line per rank, highest first, led by its `RANK_LABELS` label in bold (`1st sleep ×2, charm person`). A stack at 0 is struck through.
    - Each use is a button styled like a condition. A left click opens its rules entry (`links.viewTarget(rulesTarget(id))`); a use with no id opens its menu instead. A right click opens a context menu: **Add one** (→ count+1), **Subtract one** (→ count−1, shown when count > 0), and **Set the number…** (the number prompt).
    - The panel stays open through all of it.
  - Tests:
    - `public/js/app-ui/workspace/popup-layers.test.mjs`:
      - A click inside the top layer closes nothing.
      - A click inside the bottom layer closes only the layers above it.
      - A click outside everything closes them all.
      - A click on a layer's exempt element counts as inside it.
      - Escape closes the top managed layer only, and nothing when the top layer is unmanaged.
    - `public/js/app-ui/combat/initiative.test.mjs`:
      - The row shows Items and Spells buttons and no checkboxes.
      - Items opens a panel listing "healing potion ×2".
      - A right click there, then Subtract one, saves the count 1 and keeps the panel open.
      - Set the number… through the number prompt saves the typed count, and the panel is still open.
      - A left click on a spell opens its rules entry.
      - Spells shows the rank labels.
      - Escape closes the panel.
  - Docs: `docs/combat.md`, the "Uses from a card" section and the entry's `uses` field.
- [x] Items and Spells line up with the name above
  - `public/js/app-ui/combat/uses-panel.mjs`, `UsesButtons`: each button gets the box of the row's name label (`.label` in `initiative-panel.mjs`: a 2px transparent border and 1px 4px padding), so its text starts where the name's text does when it leads the second line.
- [x] Conditions line up with the name above
  - `public/js/app-ui/combat/conditions.mjs`, `lineClass`: each condition button gets the same box as the Items and Spells buttons (a 2px transparent border and 1px 4px padding), so a leading condition's text starts where the name's text does.
  - Test in `public/js/app-ui/combat/initiative.test.mjs`: the condition button and the Items button have the same left padding (4px) and border width (2px) as the row's name label.

## Implementation Details

- **Popup panel**: a small anchored panel like the number prompt, opened from a control and closed by a click outside or Escape. It is not a modal, because the tracker must stay usable beside it. It is also not a floating workspace panel.
- **Layer stack**: why one listener serves every layer.
  - Each host listening for outside clicks on its own cannot tell that a click inside a later popup (portalled elsewhere in the page) belongs to it.
  - With the shared stack, the deepest popup containing the click decides what is "outside", and only the popups above it close.
  - It works for any depth: a panel, a panel opened from it, its context menu, then a number prompt.
- **Why stacks**: Alex asked for counts in place of per-copy checkboxes. A count of 0 means used up. Adding one past the card's count is allowed, for an extra potion picked up mid-fight.
- **Old saved combats**: converted when loaded or saved through `dropRetiredCombatFields`. That function is where combat already drops fields from earlier builds, so no versioned migration is needed.
