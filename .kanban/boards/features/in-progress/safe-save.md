---
version: 1
id: 'safe-save'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T08:35:00Z'
modified: '2026-12-15T21:01:24.455Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'c5V'
---

# Safe Save and Backups

## Goal

Campaign documents can no longer be lost. Every save is written safely and confirmed by the server, a stale tab or second device can never quietly overwrite newer work, the GM always sees whether a document is saved, each document keeps its own recent history that can be restored from inside DM Tools, and the whole campaign is backed up every night to a local folder. Campaign data is paramount and must be kept safe above all other data types.

## Stories

- [ ] `document-actions-menu.md` — Document Actions Menu
- [ ] `document-history.md` — Document History
- [ ] `nightly-restic-backups.md` — Nightly Restic Backups
- [ ] `save-status-and-retry.md` — Save Status and Retry
- [ ] `versioned-document-saves.md` — Versioned Document Saves

## Tickets

## Notes

- **A semi-hotfix between Release 3 and Release 4**, branched from `main`. Started from Alex's safe-save spec (2026-12-15), written after document edits were lost in the old tool because they were never committed between sessions. The spec was written against the old tool and is not implemented as is; the scope below is what Alex agreed in chat on 2026-12-15.
- **Safe writes.** A save writes to a temp file in the same folder, then renames it over the document. Saves to the same file run one at a time.
- **Conflict check.** The server sends a version tag with each document and refuses a save made from an older copy. The GM then chooses: keep the server's version, overwrite with theirs, or save theirs as a copy.
- **Save status.** Each column header shows Saved, Saving, Unsaved or Offline as plain text (no pills). Failed saves retry on their own, and closing the tab warns while anything is unsaved.
- **Per-document history.** Kept in a hidden folder inside the campaign that the document list never shows. A backup of the document is written when its last save is more than 1 hour old, and always before a forced overwrite or a restore. Keep 10 per document and drop the oldest. History opens from the panel menu in a modal, and a restore can itself be undone.
- **Nightly backups with restic.** A single restic binary under `/mnt/ai` on Jarvis, run by a nightly systemd user timer (no sudo), encrypted, with retention like 7 daily, 4 weekly and 6 monthly. The backup path is set in `server/config.json`, is assumed to be local, and by default is a git-ignored folder inside the project (on Jarvis that is the NVMe drive at `/mnt/ai`, which Alex rates as more reliable than the SD card or a USB stick). No cloud backup for now; to be considered later.
- **Restore.** Restic restores stay out of the UI. A small Settings section, like Image generation's, shows when the last backup ran so the GM can see it is working. The repo documents the restore commands: restore a whole snapshot, restore one file, and mount a snapshot read-only.
- **Plain files, not SQLite.**
- **Dropped or deferred.** Large-deletion detection is dropped (Alex: not a reliable signal, since a reused document is rewritten slowly, section by section). The browser-side draft store (IndexedDB) from the spec is deferred. Alex now writes a new document for each session instead of reusing one.
- **UI rules for DM Tools apply:** modals, not floating panels; no pills; any drop area uses the shared dashed outline.
- **Review:** cards, then build, then put the branch on the Jarvis review server, and Alex approves the PR. Before switching Jarvis to this branch, back up its `server/config.json` and campaign data, and keep the AnyTale host setting as it is.
