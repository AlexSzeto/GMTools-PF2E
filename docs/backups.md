# Backups

Two things protect campaign data:

- **Document history**, inside the app: earlier versions of each document, kept in the campaign's hidden `.history/` folder and restored from **History…** in a document's actions menu (see [documents.md](documents.md#history)). Battle maps keep theirs the same way in `.battle-map-history/`, restored from **History…** in the map editor (see [map-editor.md](map-editor.md#maps-and-saving)).
- **Nightly backups** with [restic](https://restic.net), outside the app: an encrypted, deduplicated copy of everything, taken once a night. This page covers these.

## What is backed up

- The campaigns root (`campaignsRoot` in `server/config.json`, `campaigns/` by default), with every campaign's `docs/`, `images/`, `battle-maps/`, `data.json`, `.history/` and `.battle-map-history/`.
- The rules library (`rules.rulesRoot`, `rules/` by default), with any hand edits; see [rules.md](rules.md). Its index cache in `server/temp/` is rebuilt, so it is left out. With everything imported it is 54 MB of JSON, about 13 MB compressed, against 15 MB (3 MB) for the core library alone; later snapshots store only the files that changed.
- The GM data and image-generation staging in `server/database/`.
- `server/config.json`.

The backup folder itself is left out, so a backup never contains earlier backups.

## Where it goes

The `backup` block of `server/config.json` sets it. Relative paths start at the project folder.

```json
"backup": {
  "path": "backups",
  "resticBinary": "restic",
  "passwordFile": "server/backup-password",
  "keep": { "daily": 7, "weekly": 4, "monthly": 6 }
}
```

| Key            | Means                                                                                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`         | The backup folder. It holds the restic repository (`restic/`), the last run's status (`last-backup.json`) and restic's cache and temp folders (`cache/`, `tmp/`). `backups/` is git-ignored. |
| `resticBinary` | The restic program: a name found on `PATH`, or a path. On the Jarvis review server it is `/mnt/ai/restic/restic`.                                                                            |
| `passwordFile` | The repository password. The first backup creates it (random, readable only by you) together with the repository. It is git-ignored.                                                         |
| `keep`         | How many daily, weekly and monthly snapshots `restic forget --prune` keeps after each backup.                                                                                                |

restic's cache and temporary files go in the backup folder too, so nothing is written outside it.

**Keep a copy of the password file somewhere else** (a password manager, say). Without it the repository cannot be read, and a backup folder on the same disk as the data does not help if the disk fails, so copy the folder elsewhere now and then too.

Statistics (in the System menu) has a **Backups** section showing the folder and when the last backup ran, or why it failed. Restoring is done on the command line, below.

## Running a backup

`node scripts/backup.mjs` runs one backup from the project folder: it creates the repository on the first run, backs up, then drops snapshots past the retention. It exits with 1 when the run fails, and the status file records the error either way.

Every night at 03:17 a systemd user timer runs it. To install the timer (the unit files in `scripts/systemd/` hold the Jarvis paths; change `WorkingDirectory` and `ExecStart` for another machine):

```bash
cp scripts/systemd/gmtools-backup.service scripts/systemd/gmtools-backup.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now gmtools-backup.timer
systemctl --user list-timers gmtools-backup.timer   # the next run
systemctl --user start gmtools-backup.service       # one backup now
journalctl --user -u gmtools-backup.service         # its log
```

`Persistent=true` runs a missed backup as soon as the machine is back on.

## Restoring

Set the repository and its password first, from the project folder (on Jarvis, `restic` is `/mnt/ai/restic/restic`):

```bash
export RESTIC_REPOSITORY="$PWD/backups/restic"
export RESTIC_PASSWORD_FILE="$PWD/server/backup-password"
export RESTIC_CACHE_DIR="$PWD/backups/cache"
restic snapshots                     # every snapshot, newest last
restic ls latest                     # the files in the newest one
```

Stop the server before restoring over live data (`systemctl --user stop gmtools`), and restore into a separate folder first if you are not sure.

**A whole snapshot.** Files are restored under the target with their full original paths:

```bash
restic restore latest --target /tmp/restore
restic restore 1ca6aa4b --target /tmp/restore     # a particular snapshot
```

**One file or folder.** `--include` takes the original path:

```bash
restic restore latest --target /tmp/restore \
  --include /mnt/ai/GMTools-PF2E/campaigns/shadow-of-ashes/docs/npcs/iga.md
restic dump latest /mnt/ai/GMTools-PF2E/campaigns/shadow-of-ashes/docs/npcs/iga.md > iga.md
```

**Browse snapshots read-only.** `restic mount` shows every snapshot as a folder (it needs FUSE); press Ctrl+C to unmount:

```bash
mkdir -p /tmp/snapshots
restic mount /tmp/snapshots
ls /tmp/snapshots/snapshots/latest/
```

Copy what you need back into the campaign, then start the server again.
