---
version: 1
id: 'closing-column-keeps-scroll'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T10:19:25Z'
modified: '2026-12-29T10:19:25Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h0Zy'
metadata:
  feature: 'fast-follow'
---

# Closing a Column Keeps the Others' Scroll

## Goal

Closing a docked panel leaves every other panel where it was scrolled, above all the document panels to its right that slide over to fill the gap.

## Tasks

### Phase 1 — Columns keep their place when one closes

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/columns.mjs` `Columns`: key each column's stack and divider pair by the column id, so Preact moves the remaining columns instead of remounting them
  - Test in `public/js/app-ui/workspace/workspace-shell.test.mjs`: open three document columns, scroll the third, close the first; the third column's scrolled element is the same DOM node and keeps its `scrollTop`
  - Check on 3293: scroll a document, close a column to its left, and confirm it stays put

## Implementation Details

- Alex, 2026-12-29: "when a docked panel is closed, document panels to its right that reflows in the UI resets their scroll positions. Preferably all panels should keep their scroll positions when other panels are dismissed, but for documents this is a must-do."
- **Cause:** `Columns` maps each column group to an htm template with two roots (`ColumnStack` and `ColumnDivider`). A multi-root template is an array, and the outer array's entries carry no key, so Preact matches them by position. Closing a column shifts every later pair one slot left; the keys inside a slot no longer match, so each later column unmounts and mounts again with a fresh scroll position. Wrapping each pair in a `Fragment` keyed by `group.top.id` lets Preact match columns by identity, which covers every kind of panel, not only documents.
