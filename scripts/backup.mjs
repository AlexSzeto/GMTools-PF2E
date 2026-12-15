// Backs up the campaigns, GM data and config with restic, then drops old
// snapshots. Run nightly by the gmtools-backup systemd user timer
// (scripts/systemd/); see docs/backups.md. Exits non-zero when the backup
// fails, so the timer's service shows as failed.
import path from 'path'
import { fileURLToPath } from 'url'
import { loadConfig } from '../server/core/config.mjs'
import { log } from '../server/core/logger.mjs'
import { backupPaths, runBackup } from '../server/features/backup/service.mjs'

/**
 * @param {{ config?: object, run?: Function }} [options] - `run` replaces
 *   restic (tests)
 * @returns {Promise<object>} The run's status
 */
export async function backup({ config = loadConfig(), run } = {}) {
  const { repository } = backupPaths(config)
  log('backup', 'info', `Backing up to ${repository}`)
  const status = await runBackup({ config, run })
  if (status.ok) {
    log(
      'backup',
      'info',
      `Saved snapshot ${status.snapshot ?? '(unknown)'}${
        status.created ? ' in a new repository' : ''
      }`,
    )
  } else {
    log('backup', 'error', `Backup failed: ${status.error}`)
  }
  return status
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) {
  backup()
    .then((status) => process.exit(status.ok ? 0 : 1))
    .catch((error) => {
      log('backup', 'error', `Backup failed: ${error}`)
      process.exit(1)
    })
}
