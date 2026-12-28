---
version: 1
id: 'release-6-tweaks'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T22:52:00Z'
modified: '2026-12-28T22:52:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a4'
metadata:
  feature: 'release-6'
---

# Release 6 Tweaks

## Goal

Small changes folded into the release: the party panel has no party level, since every level now comes from the homebrew cards the PCs link, and documents are rearranged in the documents list by drag and drop.

## Tasks

### Phase 1 — No party level

- [x] Complete initial implementation
  - `public/js/app-ui/party/party-panel.mjs`: remove the Party level `Select` and its `level` state; `cardFromMember(member)` uses the member's own level (from its linked card), else 1; the `tools` callback loses `level`
  - Server `party`: `level` is no longer written; a stored `level` is left alone and ignored
  - Update `public/js/app-ui/party/*.test.mjs` assertions that used the party level; `docs/party.md`

### Phase 2 — Documents rearranged by drag and drop

- [x] Complete initial implementation
  - The campaign's `data.json` `documentOrder` (document paths) orders documents inside each type group; documents not in it follow, by label. `server/features/campaign/service.mjs` keeps it up to date on create, rename and delete
  - `PUT /api/campaign/documents/order` (`{ paths }`) stores the order; `PUT /api/campaign/documents/type` (`{ path, type }`) sets a document's front matter type and moves it to the end of its new group
  - `public/js/app-ui/workspace/file-browser.mjs` (and `document-types.mjs` `groupDocuments`): a document row drags; dropping it on another row of the same group puts it before that row; dropping it on another type group (its header or a row) changes its type and puts it last in that group; dropping on a group header puts it last; the Favorites group reorders favorites, and a drop into it from a type group favorites the document; a row or header under the pointer shows `dropAreaBorder`
  - Tests: server order and type routes; client drag within a group, across groups (type changes, goes last), and into Favorites
  - `docs/documents.md`

## Implementation Details

- From Alex: "A document dropped to a different folder changes type, and a document added to a type always get added to the last position in the list - this allows a document to go to the last position without needing to add blank entries on the document list."
- "Folder" here is a type group in the documents list (Favorites, the suggested types, other types, Uncategorized); Uncategorized means no type.
