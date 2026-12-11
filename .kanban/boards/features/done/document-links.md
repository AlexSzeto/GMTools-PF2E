---
version: 1
id: 'document-links'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:18:30Z'
modified: '2026-12-11T20:29:14.890Z'
completedAt: '2026-12-11T20:29:14Z'
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'document-types-and-links'
---

# Document Links

## Goal

Links between documents work like the rest of the workspace: left-clicking a document link opens it beside the current one, and right-clicking lists its actions, including a formatted preview card for typed documents. A relationship search finds related documents and inserts links to them at the cursor.

## Tasks

### Phase 1 — Document links in the formatted view

- [x] Complete initial implementation
  - `resolveDocumentLink(href, fromPath)`: a link to a `.md` file (relative to the linking document, or from `docs/` with a leading `/`, with `#heading` and URL encoding stripped) resolves to a document path; anything else is not a document link
  - The formatted view renders document links as `WorkspaceLink`s (open beside on left-click, link actions on right-click); a link to a missing document is shown struck through with a tooltip; other links open in a new browser tab
  - Tests: resolution cases, left-click opens beside, a second click on the same link focuses the open column, missing document

### Phase 2 — Preview cards

- [x] Complete initial implementation
  - `Preview` link action on document links opens a floating `Preview` panel: the label, the type, the type's key fields from front matter, the first campaign image and the first paragraph, with Open beside
  - Key fields per type: character (role, ancestry, faction, location), location (region, ruler), faction (leader, base), session (date), item (owner, level)
  - Tests: fields shown per type, untyped documents show the first paragraph only, Open beside

### Phase 3 — Relationship search

- [x] Complete initial implementation
  - `GET /api/campaign/documents/search?q=` returns documents whose label, aliases or text contain the words, with a short excerpt around the first match, best matches (label, then aliases, then text) first
  - `Link to document…` writing helper: a floating panel with a search box and results (label, type, excerpt); choosing one inserts `[Label](relative/path.md)` at the cursor, relative to the document being edited
  - Tests: search ranking and excerpts, insert writes a relative link that opens beside
