---
version: 1
id: 'map-save-safety'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-30T08:30:00Z'
modified: '2026-12-30T08:30:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a7'
metadata:
  feature: 'battle-map-editor'
---

# Map Save Safety

## Goal

Battle maps are saved as safely as documents, and the map editor shows its save status with the documents' autosave icons.

## Tasks

### Phase 1 — Versions, history and restore on the server

- [x] Complete initial implementation
  - `server/features/campaign/history.mjs`: `createDocumentHistory` takes `root` (default `.history`) and `ext` (default `.md`), so maps can keep their versions with the same code; documents are unchanged.
  - `server/features/battle-maps/service.mjs`:
    - A map's `revision` is `documentVersion` of its file text (the first 16 hex digits of its SHA-256); `get`, `create`, `save` and `restore` return it. It is not called `version`, which is already the map format's own number; the sanitizer drops `revision` and `undo` from a saved body.
    - `save(id, body, { expectedVersion, force })` runs one at a time per file (`createFileQueue`). Without `expectedVersion` and not forced it is refused with 428; when the file's revision differs it is refused with 409 carrying the saved map and its revision. A forced save keeps the saved map first (`before-overwrite`); the first save after an hour without one keeps the map from before it (`earlier`, `HISTORY_AFTER_MS`), and failing to keep it does not stop the save.
    - History in the campaign's hidden `.battle-map-history/<id>/<time>--<reason>.json` (10 kept, a copy of the newest skipped): `versions(id)` lists `{ id, savedAt, reason, size, tileCount }`, newest first; `version(id, versionId)` returns that map; `restore(id, versionId)` keeps the current map (`before-restore`), writes the version back, and returns the map with `undo`.
    - `remove(id)` keeps the map in its history (`before-delete`) before moving the file to `deleted/battle-maps/`.
  - `server/features/battle-maps/router.mjs`: `PUT /:id` reads the revision from `If-Match` and `?force=1`, as the document routes do; a 409 answers `{ error, conflict: true, map, revision }`. `GET /:id/history`, `GET /:id/history/:versionId`, `POST /:id/restore` `{ id }`.
  - Tests assert: a save with the current revision saves and returns a new revision; with an old revision it is a 409 holding the saved map; without one a 428; a forced save keeps the overwritten map in history; the first save after an hour keeps the earlier map; restore puts a version back, keeps the replaced map, and its `undo` puts that back; a delete keeps the map in history; the history lists tile counts newest first.

### Phase 2 — The documents' save status, conflict and history in the map editor

- [/] Complete initial implementation
  - `public/js/app-ui/documents/save-status.mjs`: `SaveStatusIcon({ status, message })`, the icon `SaveStatus` draws, exported; `SaveStatus` uses it (no change for documents).
  - `public/js/app-ui/documents/save-conflict-panel.mjs`: `SaveConflictChoices({ title, what, onKeep, onOverwrite, onCopy, close })`, the panel's text and three choices for any kind of record; `SaveConflictPanel` uses it.
  - `public/js/app-ui/documents/history-panel.mjs`: `VersionHistory({ intro, emptyText, load, loadPreview, renderPreview, restore, detail })`, the list, preview, Restore This Version and Undo Restore for any kind of record; `HistoryPanel` uses it.
  - `public/js/app-ui/map-editor/maps-api.mjs`: `saveMap(id, map, { revision, force, keepalive })` sends the revision in `If-Match` and returns the saved map with its new one; a 409 throws an error with `conflict`, `map` and `revision`; errors carry `status`. `listMapHistory`, `loadMapVersion`, `restoreMapVersion`.
  - `public/js/app-ui/map-editor/use-battle-maps.mjs`: the open map's `revision`; `saveStatus` `{ status, message }` with the documents' statuses (`unsaved` while the quiet time runs, `saving`, `saved`, `failed`, `offline`); a save that fails on the network or a server error is retried after `RETRY_DELAYS_MS` (from `document-session.mjs`) and at once when the browser is back online; a 409 sets `conflict`, with `keepSaved()`, `overwrite()` and `saveCopy()` (a new map "<name> (copy)" with the edited tiles, opened); `restoreVersion(versionId)` saves pending edits first. On `pagehide` a pending save is sent with `keepalive`; `beforeunload` asks while anything is unsaved.
  - `public/js/app-ui/map-editor/map-history-modal.mjs` and `map-conflict-modal.mjs`: custom-ui `Modal`s holding `VersionHistory` (a preview picture of the chosen version from `renderMapImage`, detail "reason · N tiles · size") and `SaveConflictChoices`.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the Maps header shows `SaveStatusIcon` in place of the "saving…/saved" text; export progress ("exporting…", "exported") stays as a caption beside it. **History…** in the Maps menu (open map) and in a map's right-click menu; the conflict modal opens on a conflict.
  - `docs/map-editor.md` "Maps and saving" and `docs/backups.md`: what maps have.
  - Tests assert: the Maps header shows the Saved icon after a save and Unsaved during the quiet time; a 409 opens the conflict modal and Overwrite saves with `force`; Save Mine as a Copy makes and opens "<name> (copy)"; a network failure shows Offline and retries; History… lists versions and Restore puts one back, with Undo Restore.

## Implementation Details

- **What documents have, and maps now match.** Atomic, queued writes; a version check on every save with a conflict modal (keep saved, overwrite, save a copy); the save status icons with retries and offline; a pending save sent when the page is left, and a warning before leaving with unsaved edits; history of the newest 10 versions (an hour's quiet, before an overwrite, a restore or a delete) with restore and undo; and the nightly restic backups of the whole campaigns folder, which already hold `battle-maps/` and will hold `.battle-map-history/`. Maps were already one JSON file each, written atomically; a deleted map also still moves to `deleted/battle-maps/`.
- **Why a separate history folder.** Document history lives in `.history/<document path>`; a map's versions under the same folder could collide with a document at `docs/battle-maps/<id>.md`, so maps get `.battle-map-history/`.

## Notes

- From Alex (2026-12-30): "The saved indicator should duplicate the document's autosaving iconography. Maps should have the same amount of backup safety as documents. If it helps, each new map can be saved as its own JSON file."
