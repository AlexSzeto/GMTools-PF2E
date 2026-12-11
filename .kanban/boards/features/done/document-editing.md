---
version: 1
id: 'document-editing'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:00:23Z'
modified: '2026-12-11T20:07:52.498Z'
completedAt: '2026-12-11T20:07:52Z'
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'markdown-documents'
---

# Document Editing

## Goal

The GM can edit a whole document as markdown, or double-click one snippet to edit just that snippet while the rest stays formatted. Edits autosave and save notices appear in the footer. New documents can be created from the top menu.

## Tasks

### Phase 1 — Save and create on the server

- [x] Complete initial implementation
  - `PUT /api/campaign/documents/content?path=` with a `text/markdown` or `{ text }` body writes an existing document (400 outside the campaign or not `.md`, 404 if missing)
  - `POST /api/campaign/documents` with `{ title, folder? }` creates `docs/<folder>/<slug>.md` holding `# <title>` and returns `{ path, label }` (409 if the file exists, 400 on an empty title or a folder outside `docs/`)
  - Tests: write round trip, traversal rejected, create, create conflict

### Phase 2 — Edit modes and autosave on the client

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-session.mjs`: one shared text per open document path (a document open in two columns shows the same edits), `update(path, text)`, autosave one second after the last edit, `flush()` on column close and page unload, notifications `Saved <title>` and save errors
  - Snippet editing: double-click a snippet to replace it with a textarea sized to its text; Escape or a click elsewhere ends editing and keeps the change; an emptied snippet is removed with its blank line
  - Whole-document editing: an Edit button at the top of the document toggles a full textarea (front matter included) and back
  - New document: a `New document` menu panel (floating) with a title and an optional folder, which creates the file, adds it to the file browser and opens it in the document column
  - Shortcuts registered: double-click (edit snippet), Escape (finish editing)
  - Tests: edit a snippet and the saved text changes only there, Escape finishes, whole-document edit saves, debounce saves once, create opens the document
  - Note: the workspace opens a document once (one column per target), so sharing is tested in the session; `documentTitle` falls back to the column title for a document not yet in the file browser list

## Implementation Details

- Editor: a plain textarea (custom-ui `Textarea` is auto-sized but capped for forms, so a document textarea is app-ui) plus the formatted view. No code editor library: the old Ace setup is the main thing the rewrite drops, and markdown needs no syntax engine for a GM's notes.
- Autosave replaces the old two-second debounce with one second; the footer shows each save.
- The slug is the title lowercased with runs of non-letters and digits turned into `-`.
