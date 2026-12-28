---
version: 1
id: 'condensed-excerpt-lines'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T21:00:00Z'
modified: '2026-12-28T21:00:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9r'
---

# Condensed cards show eight lines of description

## Goal

Every condensed card (document link cards, link previews on hover, Party panel members) shows the first eight lines of its description instead of six, for every kind: rules entries, spells, creatures, items and homebrews. This replaces the reverted full-excerpt experiment (`full-rule-excerpts.md`).

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/cards/condensed-card.mjs`: `CONDENSED_EXCERPT_LINES` from 6 to 8; the header comment, the excerpt style comment and the `excerpt` JSDoc say eight lines.
  - `public/js/app-ui/documents/link-card.mjs`: header comment and the `CondensedLinkCard` JSDoc say eight lines.
  - Tests: `condensed-card.test.mjs` ("cut to eight lines", the style matches `-webkit-line-clamp:8;line-clamp:8;`) and `link-card.test.mjs` (the spell test's name and its excerpt style regex use 8).
  - Docs: `docs/documents.md` (link card), `docs/rules.md` (Link previews), `docs/party.md` (members) say eight lines.

## Implementation Details

- The limit is one constant, shared by link cards, hover previews and the Party panel, so every kind changes together.
- Tables in condensed cards keep their own limits (two columns and two rows plus "...", each cell at most two lines; `condenseTable` in `public/js/app-ui/rules/entry-block.mjs`).
