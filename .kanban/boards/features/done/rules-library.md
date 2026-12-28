---
version: 1
id: 'rules-library'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T06:01:33Z'
modified: '2026-12-28T20:11:17.037Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'rules-reference'
---

# Rules Library Server

## Goal

The server loads the rules library, searches it with full text, and answers entries, summaries and backlinks for the workspace.

## Tasks

### Phase 1 — Rules Library Server

- [x] Complete initial implementation
  - New `server/features/rules/library.mjs`: loads every file in the background, checks it against `server/resource/schemas/rules-entry.schema.json` (`entry-schema.mjs`), builds a MiniSearch index (cached in `server/temp/rules-index.json`), the aliases and the backlinks, and watches the folder.
  - New `server/features/rules/router.mjs`: `/api/rules/status`, `/entries/<kind>/<slug>`, `/summaries`, `/search`, `/backlinks/<kind>/<slug>`; 404 with how to import until there is a library, 503 while loading.
  - Config `rules.rulesRoot` and `rules.foundryRef`; the backup includes the rules folder.
  - Tests: `library.test.mjs` and the router's.
