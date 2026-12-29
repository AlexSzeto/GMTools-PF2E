---
version: 1
id: 'panel-open-focus'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T19:45:16Z'
modified: '2026-12-29T19:45:16Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h2'
metadata:
  feature: 'shortcuts-fast-follow'
---

# Panel Open Focus

## Goal

When a panel opens, or is asked for again while it is open, the keyboard goes to the field you type in next, so a shortcut or a menu pick is followed straight by typing. Nothing typed is lost, and focus never moves on its own while you type somewhere else.

## Tasks

### Phase 1 — Focus moves to each panel's field

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/panel-focus.mjs`: `PANEL_FOCUS_ATTRIBUTE` (`data-panel-focus`, marking a panel's field), `focusField(field)` (focuses without scrolling and puts the caret at the end, keeping the text) and `focusRequestedField(request, root)`, which focuses the marked field under `root` once per focus request.
  - Mark the fields: Search Documents' "Find in documents" (`documents/document-search.mjs`), Search Rules' search field (`rules/rules-search.mjs`), the Images filter (`images/images-panel.mjs`) and the Audio filter (`sound/sound-panel.mjs`).
  - `workspace/columns.mjs`: a docked column (`Column`) and a floating one (`FloatingColumn`) call `focusRequestedField` when `state.focusRequest` names them, beside the scroll-and-flash.
  - `workspace/modal-panel-host.mjs`: every modal focuses its marked field, else its first text field, when it opens or is opened again, unless focus is already inside it or was moved elsewhere meanwhile. A modal whose fields load later gets them focused when they appear (for up to 2 seconds).
  - Tests in `workspace/panel-focus.test.mjs`: Ctrl+Shift+F opens Search Documents with its field focused; with it open, text typed and focus in another field, Ctrl+Shift+F focuses the field again with the text kept; the Images and Audio columns focus their filter; a modal focuses its first text field; a remount of a panel does not take focus back.

## Implementation Details

**Focus request.** `state.focusRequest` (`workspace-state.mjs`) is `{ id, nonce }`, set by `focusColumn` whenever a target is opened or asked for while open (the menu, a shortcut, a link, Edit Details). It is the only trigger, so focus never moves while you type elsewhere unless you open something. A request is used once: `focusRequestedField` marks it handled, so a panel that remounts later (docked, moved) does not take focus back.

**Caret, not selection.** The field keeps its text and the caret goes to the end; typing adds to it. (Selecting it all, so typing replaces it, is the alternative.)

**Modals** are custom-ui `Modal`s, which do not move focus; the host does it in app-ui, so custom-ui is unchanged. A text field is an `input` that is not a checkbox, radio, range, file or hidden input, or a `textarea`, and is not disabled. Custom `Select`s are buttons, so a modal with only selects (Settings) focuses nothing.
