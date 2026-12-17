---
version: 1
id: 'versioned-document-saves'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T21:05:00Z'
modified: '2026-12-17T00:43:27.905Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'safe-save'
---

# Versioned Document Saves

## Goal

A document save is written safely and can never quietly overwrite newer work. The server writes each save through a temp file and a rename, one save per file at a time, and refuses a save made from an older copy. The GM then chooses to keep the server's version, overwrite it with theirs, or save theirs as a copy.

## Tasks

### Phase 1 — Safe, versioned writes on the server

- [x] Complete initial implementation
  - New `server/core/safe-write.mjs`: `writeFileAtomic(file, text)` writes `.<name>.<random>.tmp` in the same folder, flushes it (`fsync`), then renames it over `file`; the temp file is removed if anything fails. `createFileQueue()` returns `run(file, task)`, which runs tasks for the same absolute path one after another and tasks for different paths side by side. Tests in `server/core/safe-write.test.mjs`: the written text, no temp file left after a write or a failed write, and two queued tasks on one path never overlapping.
  - `server/features/campaign/service.mjs`: add `documentVersion(text)` (version tag, defined below); `readDocumentWithVersion(docPath)` returns `{ text, version }`; `documentInfo` gains `version`. `writeDocument(docPath, text, { expectedVersion, force })` becomes async, runs inside the file queue, compares the file's current version with `expectedVersion`, and throws `DocumentConflictError` (status 409, carrying the server's `text` and `version`) when they differ and `force` is not set. Writes go through `writeFileAtomic`. A missing `expectedVersion` without `force` throws a 428 `CampaignPathError`.
  - Add `saveDocumentCopy(docPath, text)`: writes `<folder>/<name>-copy.md` (then `-copy-2`, `-copy-3`, …) next to the original, with the first `# ` heading given a ` (copy)` suffix, and returns its `documentInfo`.
  - `server/features/campaign/router.mjs`: `GET /api/campaign/documents/content` sends the version in an `ETag` header. `PUT /api/campaign/documents/content` reads the version from `If-Match` and `force=1` from the query, answers `409 { error, version, text }` on a conflict and `428` without `If-Match`. New `POST /api/campaign/documents/copy?path=` takes the GM's text as markdown and answers 201 with the copy's info.
  - Tests in `server/features/campaign/service.test.mjs` and `router.test.mjs`: a save with the current version writes and returns the new version; a save with an old version answers 409 with the server's text and leaves the file alone; `force=1` overwrites; a save without `If-Match` answers 428; the copy gets the next free `-copy` name and the ` (copy)` heading.

### Phase 2 — Conflict choice in the browser

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/campaign-api.mjs`: add `fetchDocumentVersioned(path)` returning `{ text, version }` from the body and the `ETag` header (`fetchDocumentText` stays for previews).
  - `public/js/app-ui/documents/document-session.mjs`: each entry keeps the `version` it last read or saved and sends it as `If-Match`. Saves of one document run one at a time in the tab: an edit during a save is saved right after it. A 409 puts the document in conflict: saving stops, and the session's `conflicts` store lists the path with the server's text and version. New session methods `keepServer(path)`, `overwrite(path)` (saves with `force=1`) and `saveCopy(path)` (posts the GM's text to the copy route, then loads the server's text into the document) end the conflict.
  - New `public/js/app-ui/documents/save-conflict-panel.mjs`: a modal (`kind: 'modal'`, id `save-conflict`, keyed by path) registered in `public/js/app-ui/documents/index.mjs`, opened whenever a path joins `conflicts`. It says the document was changed elsewhere and offers **Keep the saved version**, **Overwrite with mine** and **Save mine as a copy**; Save as a copy opens the copy beside the document.
  - Tests in `public/js/app-ui/documents/document-editing.test.mjs` (or a new `save-conflict.test.mjs`): `If-Match` is sent and updated after a save; a 409 stops saving and lists the conflict; each of the three choices sends the right request and leaves the store holding the right text.

## Implementation Details

- **Version tag**: the first 16 hex characters of the SHA-256 of the document's text. Content-based, so it changes whenever the text changes and survives a copy or restore of the file with the same text.
- **Atomic write**: a temp file in the same folder, then `rename`, which replaces the document in one step on the same filesystem. A crash leaves either the old text or the new text, never half of one. Temp names end in `.tmp`, so the document list (`.md` only) never shows them.
- **One save at a time per file**: the queue lives in the server process, keyed by absolute path, so two tabs saving the same document are compared and written in turn.
- **Old tabs**: a tab still running the previous client sends no `If-Match`, gets 428, and shows the save as failed, so a stale page cannot overwrite newer work. Reloading fixes it.
- The 409 body carries the server's text so the browser can resolve the conflict without a second request.
- The forced overwrite asks the history store (story `document-history`) for a backup first; until that story lands, it overwrites directly.
- **keepalive only on unload**: saves used to be sent with `keepalive: true`, which browsers refuse for bodies over 64 KiB, so a large document could not be saved at all. Saves now use keepalive only for the unload flush, and only when the text is under 60 000 characters.
