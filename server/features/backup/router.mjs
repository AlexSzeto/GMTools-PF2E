/**
 * Backup routes: where nightly backups go and how the last run went, for the
 * Backups section of Settings. Restoring stays on the command line
 * (docs/backups.md).
 */
import express from 'express'

/**
 * @param {{ status: () => { path: string, last: object|null } }} deps
 */
export function createBackupRouter({ status }) {
  const router = express.Router()

  router.get('/api/backup/status', (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store')
      res.json(status())
    } catch (error) {
      next(error)
    }
  })

  return router
}
