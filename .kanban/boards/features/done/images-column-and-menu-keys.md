---
version: 1
id: 'images-column-and-menu-keys'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T09:00:00Z'
modified: '2026-12-14T09:30:00Z'
completedAt: '2026-12-14T09:30:00Z'
labels: ['ticket']
attachments: []
order: 'a5'
metadata:
  feature: 'image-library'
---

# Images Column, Subtype Dropdown and Menu Keys

## Goal

Alex's review of Release 2 (2026-12-14):

- The Images panel opens the way documents do, as a workspace column, not a floating panel.
- The image subtype is picked from a dropdown instead of chips, in the Images column and the Insert image helper.
- The menu opened with Ctrl+Space (and every context menu) takes Up and Down to move and Enter to run the highlighted item. Escape already closed it.
- Ctrl+Enter in a single-paragraph edit (a snippet or the new-paragraph slot) accepts the change and saves it at once.

## Tasks

- [x] Register an `images` column view with a fixed title; `registerColumnView(kind, Component, { title })` and `columnTitle(target, state)`, used when the layout is restored
- [x] Images menu entry and the Edit details action open the column beside the documents; `imageSelection` store holds the chosen image
- [x] `SubtypeSelect` (custom-ui `Select`) replaces the subtype chips in the filter, details, upload form and Insert image helper
- [x] Context menu: highlight state, Up, Down, Home, End (wrapping), Enter runs the highlighted item, captured at the document so it works wherever focus is
- [x] `MarkdownEditor` `onAccept` on Ctrl+Enter or Cmd+Enter; snippet and new-paragraph edits finish and save through the document session
- [x] Tests for each, docs (images, helpers, workspace, documents)

## Notes

- "Folding panels" in the review was read as floating panels.
- Ctrl+Enter is only on single-paragraph edits; the whole-document editor keeps its Done button.
