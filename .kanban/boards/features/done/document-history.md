---
version: 1
id: 'document-history'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T21:05:00Z'
modified: '2026-12-17T00:43:26.888Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVV'
metadata:
  feature: 'safe-save'
---

# Document History

## Goal

Each document keeps its own recent history, which the GM can look through and restore from inside DM Tools. A restore can itself be undone.

## Tasks

### Phase 1 — History store on the server

- [x] Complete initial implementation
  - New `server/features/campaign/history.mjs`: `createDocumentHistory({ getFolder })` with `snapshot(docPath, text, reason)`, `list(docPath)` (newest first: `{ id, savedAt, reason, size }`), `read(docPath, id)` and `prune(docPath)`, keeping the newest 10 per document. A snapshot identical to the newest one is skipped. Files are written with `writeFileAtomic`.
  - `server/features/campaign/service.mjs` `writeDocument`: before writing, snapshots the current text with reason `earlier` when the file was last saved more than 1 hour ago, and with reason `before-overwrite` when `force` is set. New `restoreDocument(docPath, id)`: snapshots the current text (`before-restore`), writes the chosen version, and returns `{ ...documentInfo, undo }`, where `undo` is that new snapshot's id.
  - `server/features/campaign/router.mjs`: `GET /api/campaign/documents/history?path=`, `GET /api/campaign/documents/history/content?path=&id=`, `POST /api/campaign/documents/history/restore` `{ path, id }`.
  - Tests in `server/features/campaign/history.test.mjs`, `service.test.mjs` and `router.test.mjs`: an old file is snapshotted before a save and a recent one is not; a forced save always snapshots; only 10 remain; restore writes the old text and its `undo` brings the newer text back; the document list never shows history files; an unknown id answers 404.

### Phase 2 — History modal

- [x] Complete initial implementation
  - New `public/js/app-ui/documents/history-panel.mjs`: a modal (`kind: 'modal'`, id `document-history`, keyed by path) listing the versions with `ResultList` (time and reason), showing the chosen version's text, and a **Restore this version** button. After a restore the modal offers **Undo restore**.
  - `public/js/app-ui/workspace/column-views.mjs`: `registerColumnView` also takes `menu: (column) => items`; `public/js/app-ui/workspace/panel-menu.mjs` `panelMenu(event, close, items)` shows those items above **Close panel**. Document columns add **History…**, which opens the modal.
  - `public/js/app-ui/documents/document-session.mjs`: `restore(path, id)` saves pending edits first, posts the restore, and loads the restored text and version into the document.
  - Tests: the column menu of a document shows History…; the modal lists versions newest first; Restore posts the right id and the document shows the restored text; Undo restore posts the `undo` id.
- [x] Show each version's character count
  - `server/features/campaign/history.mjs` (`list`): each entry also has `chars`, the number of characters in that version's text (Unicode code points, `[...text].length`, so an accented letter or emoji counts once). `docs/server.md`'s history route row lists it.
  - `public/js/app-ui/documents/history-panel.mjs` (`HistoryPanel`): each row's detail reads `<reason> · <chars>ch · <size>`, e.g. `Before a restore · 1337ch · 1.8kb`.
  - Tests: `server/features/campaign/history.test.mjs` checks `chars` counts characters, not bytes (an accented letter or emoji is one); `public/js/app-ui/documents/history-panel.test.mjs` checks a row's detail shows the reason, the character count and the size in that order.

## Implementation Details

- **History folder**: `<campaign folder>/.history/<document path without .md>/<timestamp>--<reason>.md`, e.g. `.history/sessions/session-3/2026-12-15T21-05-00-000Z--earlier.md`. It sits beside `docs/`, not inside it, so the document list never walks it; the leading dot hides it in file browsers.
- **Reasons**: `earlier` (the last save was over an hour old), `before-overwrite` (a forced overwrite after a conflict), `before-restore`. Shown in the modal as "Earlier version", "Before an overwrite", "Before a restore".
- **Undo**: a restore always snapshots first, so undoing is restoring that snapshot.
- Nightly restic backups (story `nightly-restic-backups`) include `.history` with the rest of the campaign.
