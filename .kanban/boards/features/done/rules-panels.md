---
version: 1
id: 'rules-panels'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T06:01:33Z'
modified: '2026-12-28T20:11:17.076Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'rules-reference'
---

# Rules Links and Panels

## Goal

The GM opens rules from documents and cards: `rules:` links float an entry, a Rules panel searches, a writing helper inserts a link, and a library creature can become a card.

## Tasks

### Phase 1 — Rules Links and Panels

- [x] Complete initial implementation
  - New `public/js/app-ui/rules/`: `rules-api.mjs` (entries, search, a batched summary cache), `entry-block.mjs` (stat blocks for every kind, shared with cards), `rules-view.mjs` (`rules` and `rules-links` column views, rank picker), `rules-search.mjs` (search with kind and **Remaster only**), `rules-settings.mjs` (Settings → Rules library, with the credit), `index.mjs` (`rulesFor`).
  - Link actions: open in a column, **What links here**, **Make a card** for creatures. Missing entries are struck through.
  - Shared code: `registerLinkScheme(…, { render })` and `schemeRenderer` (`link-schemes.mjs`), the document renderer asks the scheme to draw its links, a `when` filter on link actions (`link-actions.mjs`), the Settings section (`builtins.mjs`), `app.mjs`.
  - Tests: `rules/rules.test.mjs`, and the workspace tests for `when` and `schemeRenderer`.
