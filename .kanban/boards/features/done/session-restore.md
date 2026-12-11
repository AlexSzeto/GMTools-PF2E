---
version: 1
id: 'session-restore'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-11T19:44:18Z'
modified: '2026-12-11T19:58:31.362Z'
completedAt: '2026-12-11T19:58:31Z'
labels: ['story']
attachments: []
order: 'a0VV'
metadata:
  feature: 'workspace-shell'
---

# Session Restore

## Goal

After a reload, the same columns (in order, with their widths) and the same pinned panels come back.

## Tasks

### Phase 1 — Save and restore the open layout

- [x] Complete initial implementation
  - GM data gains `layout: { columns: [{ target, width }], panels: [{ id, pinned, minimized, props }] }` (schema default empty)
  - `GET /api/gm-data/layout` and `PUT /api/gm-data/layout` (validated against the schema; 400 on invalid body)
  - `public/js/app-ui/workspace/session-store.mjs`: saves the layout one second after the last change; restores it on startup, skipping documents that no longer exist with a notification
  - Only pinned floating panels are restored; unpinned ones are transient
  - Tests: router round trip, invalid body rejected, restore drops a missing document

## Implementation Details

- Replaces the old app's `/dm/session` open-docs persistence.
- The layout is stored per GM data, not per campaign, because only one campaign loads at a time until campaign switching ships; switching will reset it.
