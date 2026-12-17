---
version: 1
id: 'nightly-restic-backups'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T21:05:00Z'
modified: '2026-12-17T00:43:27.656Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'safe-save'
---

# Nightly Restic Backups

## Goal

The whole campaign is backed up every night with restic to a local folder set in `server/config.json`, encrypted and with retention. Settings shows when the last backup ran, and the repo documents how to restore.

## Tasks

### Phase 1 — Backup run, config and timer

- [x] Complete initial implementation
  - `server/resource/schemas/config.schema.json` and `server/config.default.json`: new `backup` block (fields below). Schema defaults fill it into an existing `config.json`, so no migration is needed.
  - New `server/features/backup/service.mjs`: `backupPaths(config)` resolves the repository, password file, status file and what to back up; `runBackup({ config, run, now })` creates the password file (random, mode 600) and the restic repository when missing, runs `restic backup` then `restic forget --prune` with the retention, and writes the status file with `{ startedAt, finishedAt, ok, snapshot, error }`; `readStatus(config)` returns it (or `null`). `run(args, env)` is injected; the real one uses `execFile` from `server/core/child-process.mjs`.
  - New `scripts/backup.mjs`: loads the config and calls `runBackup`, exiting non-zero on failure (entrypoint guard per the server rules).
  - New `scripts/systemd/gmtools-backup.service` and `gmtools-backup.timer`: a oneshot user service running `scripts/backup.mjs`, and a timer at 03:17 each night with `Persistent=true`.
  - `.gitignore`: add `backups/` and `server/backup-password`.
  - Tests in `server/features/backup/service.test.mjs` and `scripts/backup.test.mjs`: the restic commands and environment, `init` only when the repository is new, retention flags, a failed command recorded as `ok: false` with its message, the status read back.

### Phase 2 — Settings section and restore docs

- [x] Complete initial implementation
  - New `server/features/backup/router.mjs`: `GET /api/backup/status` → `{ path, last }`, mounted in `server/server.mjs`. Test in `router.test.mjs`.
  - New `public/js/app-ui/workspace/backup-settings.mjs`: a **Backups** section in Settings (`SettingsPanel` in `public/js/app-ui/workspace/builtins.mjs`) saying where backups go and when the last one ran, or that none has run yet; a failed last run shows in an `ErrorPanel`. Test it renders each case.
  - New `docs/backups.md`: what is backed up, where, the schedule and retention, installing the timer, and the restore commands (a whole snapshot, one file, mounting a snapshot read-only). Link it from `docs/server.md`.

## Implementation Details

- **`backup` config**:
  ```json
  "backup": {
    "path": "backups",
    "resticBinary": "restic",
    "passwordFile": "server/backup-password",
    "keep": { "daily": 7, "weekly": 4, "monthly": 6 }
  }
  ```
  Relative paths are anchored at the project root. `path` holds the restic repository in `<path>/restic` and the last run's status in `<path>/last-backup.json`. On Jarvis, `resticBinary` is `/mnt/ai/restic/restic`.
- **What is backed up**: the campaigns root (every campaign, `.history` included), `server/database/` and `server/config.json`. Tagged `gmtools`; `forget` only touches that tag.
- **Password**: restic encrypts the repository with the key in `passwordFile`. Without that file the backups cannot be read, so the docs say to keep a copy somewhere other than this drive.
- **Local only**: no cloud backup for now. Restores stay out of the UI.
