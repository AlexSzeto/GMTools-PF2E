---
version: 1
id: 'document-types'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:18:30Z'
modified: '2026-12-11T20:24:39.113Z'
completedAt: '2026-12-11T20:24:39Z'
labels: ['story']
attachments: []
order: 'a0'
metadata:
  feature: 'document-types-and-links'
---

# Document Types

## Goal

Every document can have a type such as character, location, faction or session, set from the document itself. The file browser groups documents by type, with untyped ones under Uncategorized, and keeps the GM's favorites at the top. New documents can start with a type.

## Tasks

### Phase 1 — Front matter and typed listings

- [x] Complete initial implementation
  - `public/js/shared/front-matter.mjs` (used by the server and the client): `parseFrontMatter(text)` → `{ data, body }` for flat `key: value` lines, quoted strings and inline `[a, b]` lists; `setFrontMatterField(text, key, value)` adds, changes or (with null) removes one line and leaves the rest of the file byte-identical, creating or removing the block as needed
  - `listDocuments()` and `documentInfo()` include `type` (lower-cased, or null) and `aliases`
  - `createDocument({ title, folder, type })` writes front matter with the type when given
  - Tests: parsing variants, setting and removing a field, a block created and removed, listings with types

### Phase 2 — Favorites in GM data

- [x] Complete initial implementation
  - GM data gains `favorites: string[]` (document paths) with schema default `[]`; `GET /api/gm-data/favorites` and `PUT /api/gm-data/favorites` (array of strings, 400 otherwise)
  - Tests: default, round trip, validation

### Phase 3 — Grouped file browser, type picker and favorite toggle

- [x] Complete initial implementation
  - File browser: a Favorites group first, then one collapsible group per type (suggested types in a fixed order, other types alphabetically), Uncategorized last; the filter applies inside groups and hides empty groups
  - `state.favorites` store loaded with the campaign; `toggleFavorite(path)` saves to GM data
  - Link action `Add to favorites` / `Remove from favorites` on document links; a star button in the document toolbar
  - Type picker in the document toolbar (a select of suggested types, the document's own type if custom, and None) that writes `type:` in the front matter through the document session; the file browser regroups after the save
  - New document panel gains a Type select
  - Tests: grouping and order, filter inside groups, favorite toggle saves and moves the document to Favorites, changing the type regroups it, new document with a type
