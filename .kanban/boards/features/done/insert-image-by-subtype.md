---
version: 1
id: 'insert-image-by-subtype'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T08:00:00Z'
modified: '2026-12-14T07:59:59Z'
completedAt: '2026-12-14T07:59:59Z'
labels: ['story']
attachments: []
order: 'a4'
metadata:
  feature: 'image-library'
---

# Insert Image by Subtype and Tag

## Goal

The Insert image helper filters by subtype and tag as well as name, shows labels from the library, and can insert a text link instead of an inline image.

## Tasks

### Phase 1 — Library-aware helper

- [x] Complete initial implementation
  - `public/js/app-ui/helpers/image-helper-panel.mjs`: use the library entries (label, subtype, tags); the filter matches label, path and tags; add subtype chips
  - Add an "Insert as a link" toggle: off inserts `![Label](path)`, on inserts `[Label](path)`
  - Use the library label as the markdown text instead of the title-cased file name
  - Tests: subtype filtering, tag matching, both insert forms
