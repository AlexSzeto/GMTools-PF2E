---
version: 1
id: 'writing-helpers'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:09:36Z'
modified: '2026-12-11T20:17:13.806Z'
completedAt: '2026-12-11T20:17:13Z'
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'text-generation-helpers'
---

# Writing Helpers

## Goal

While editing a document, the GM presses Ctrl+Space or right-clicks in the editor to get a short list of helpers. A name helper asks for a short prompt, shows about ten names with their meaning and description, and puts the chosen one at the cursor. Insert image puts a campaign image at the cursor. A Name generator in the top menu does the same without a document, with copy to clipboard.

## Tasks

### Phase 1 — Helper framework

- [x] Complete initial implementation
  - `public/js/app-ui/helpers/helper-registry.mjs`: `registerHelper({ id, label, icon, run })`, `getHelpers()`; `run({ editor, state, registry })`
  - Editor targets: each `MarkdownEditor` registers an insert target with a stable id; `insertAt(textarea, text)` replaces the selection, moves the cursor after the text and reports the new value through the editor's `onInput`
  - Ctrl+Space in an editor opens the helper menu at the editor's caret line; a right-click in an editor opens the same list as a context menu
  - A snippet editor stays open while a helper it started is open, and gets focus back when the helper inserts or closes
  - Shortcut list entries for Ctrl+Space and right-click in an editor
  - Tests: Ctrl+Space and right-click list the helpers, inserting replaces the selection and saves, the snippet editor stays open while a helper panel has focus

### Phase 2 — Name helpers and the Name generator

- [x] Complete initial implementation
  - `name-helper-panel.mjs`: kind chips (person, place, tavern, faction, item), a prompt box with the old placeholder style, Generate, a list of results (name, meaning, description) each with Insert (when opened from an editor) and Copy; errors from the server show in the panel
  - One helper per kind (`Person name…`, `Place name…` and so on) opens the panel with that kind and the editor as its target
  - `Name generator` menu panel: the same panel with no target (Copy only)
  - Tests: generate shows results, Insert puts the name at the cursor and closes the panel, Copy writes the clipboard, an error shows in the panel

### Phase 3 — Insert image

- [x] Complete initial implementation
  - `Insert image…` helper: a floating panel listing campaign images with a filter box and thumbnails; choosing one inserts `![Name](path)` at the cursor
  - Tests: filter, insert writes a relative path that the formatted view renders
