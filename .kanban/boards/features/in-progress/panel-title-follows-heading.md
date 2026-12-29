---
version: 1
id: 'panel-title-follows-heading'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T11:12:03Z'
modified: '2026-12-29T11:12:03Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h0Zzz'
metadata:
  feature: 'fast-follow'
---

# Panel Title Follows the Top Heading

## Goal

When a document's top heading changes, every panel showing the document takes the new name as soon as it saves, as the file browser already does, without closing and reopening the panel.

## Tasks

### Phase 1 — Retitle on save

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs` `upsertDocument`: call `retitleDocument(path, label)`, so a saved document's new label reaches its panels
  - `retitleDocument`: also retitle Card Grid cards (`gridCards`), and leave a list as it is when nothing in it shows the document under another title
  - Tests: `workspace-state.test.mjs` (a column, a floating panel and a grid card are retitled; another document's column and an unchanged label are left alone); `document-editing.test.mjs` (editing the `# ` heading in place retitles the column header once saved)
  - `docs/documents.md`: the Name bullet says a heading edit retitles too

## Implementation Details

- Alex, 2026-12-29: "When the top heading of a document is changed, the name of the document change automatically as well. This is reflected in the document's contents (when in full markdown edit), as well as the document sidebar, BUT the title of the panel does not change, and stays the same until the panel is closed and reopened."
- **Cause:** a save's response carries the document's label (its first `# ` heading), and `upsertDocument` put it in the document list, which the file browser reads; panel titles are stored on each column or panel when it opens and were only changed by **Name** (`renameDocument` → `retitleDocument`).
