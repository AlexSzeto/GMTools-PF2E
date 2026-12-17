---
version: 1
id: 'save-status-and-retry'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T21:05:00Z'
modified: '2026-12-17T00:43:27.738Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'safe-save'
---

# Save Status and Retry

## Goal

The GM always sees whether a document is saved. Each document column's header says Saved, Saving, Unsaved or Offline as plain text, a save that fails tries again on its own, and closing the tab warns while anything is unsaved.

## Tasks

### Phase 1 — Status, retry and unload warning

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-session.mjs`: each entry gets a status store with one of `saved`, `saving`, `unsaved`, `offline` (defined below); `statusFor(path)` returns it and `hasUnsaved()` says whether any open document is not `saved`. A failed save keeps the edit and retries after 2 s, 4 s, 8 s, 16 s, then every 30 s; a network failure sets `offline`, and the browser's `online` event retries at once. A 409 conflict does not retry. The success toast "Saved …" is dropped (the header shows it); failures still notify once per failure streak.
  - `public/js/app-ui/workspace/column-views.mjs`: `registerColumnView(kind, component, { title, status })` takes an optional `status` component rendered in the column header; `getColumnStatus(kind)` returns it. `public/js/app-ui/workspace/columns.mjs` renders it before the Close button.
  - New `SaveStatus` in `public/js/app-ui/documents/save-status.mjs`: plain `Caption` text (`Saved`, `Saving…`, `Unsaved`, `Offline`) with `role="status"`, registered for `document` columns in `public/js/app-ui/documents/index.mjs`.
  - `public/js/app-ui/documents/index.mjs`: the `beforeunload` handler still flushes pending saves and, when `hasUnsaved()` is true, calls `event.preventDefault()` and sets `event.returnValue` so the browser asks before closing.
  - Tests: status moves `unsaved` → `saving` → `saved` around a save; a 500 leaves it `unsaved` and a later timer retry saves it; a rejected fetch sets `offline` and an `online` event retries; the header shows the status text for a document column; `beforeunload` is cancelled only while something is unsaved.
- [x] Show the save status as icons, with a separate failed state
  - `public/js/custom-ui/layout/icon.mjs`: add three `ICON_MAP` entries (additive): `dots-circle` → `pending`, `exclamation-circle` → `error`, `unlink` → `link_off`.
  - `public/js/app-ui/documents/document-session.mjs`: add `failed` to `SAVE_STATUSES`. A conflict and a failed save that is not a network failure set `failed` (with the reason as the message) instead of `unsaved`; `unsaved` now only means edits waiting for the autosave. `offline` is unchanged. `hasUnsaved()` is still true for every status but `saved`.
  - `public/js/app-ui/documents/save-status.mjs`: `SaveStatus` shows an icon instead of the word: saved `check-circle`, saving `sync`, unsaved `dots-circle`, failed `exclamation-circle`, offline `unlink`. The word stays as its accessible name (`aria-label`) and the help text as its tooltip. Failed is drawn in the theme's danger colour; the others in the secondary text colour.
  - Tests in `public/js/app-ui/documents/save-status.test.mjs`: a 500 and a conflict set `failed`, a pending edit is `unsaved`, a network failure stays `offline`; the header shows the icon for each status with the word as its label, and the failed icon uses the danger colour. `public/js/app-ui/documents/document-editing.test.mjs` checks the header's `data-save-status` and label instead of its text.
  - Update `docs/documents.md`'s Save status bullet.
- [x] Draw Offline in the danger colour too
  - `public/js/app-ui/documents/save-status.mjs`: `saveStatusColor` returns the danger colour for `offline` as well as `failed`. Test in `public/js/app-ui/documents/save-status.test.mjs`: `failed` and `offline` are danger, `saved`, `saving` and `unsaved` are secondary text. Update `docs/documents.md`'s Save status bullet.

## Implementation Details

- **Statuses**: `saved` — the server holds the shown text. `saving` — a save is in flight. `unsaved` — the text differs from the server's (waiting for the autosave delay, after a failed save, or in a conflict). `offline` — the last save could not reach the server at all.
- Status is plain text, not a pill (DM Tools UI rule).
- Retry uses the same save path as autosave, so it keeps sending `If-Match` and stops on a conflict.
