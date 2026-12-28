/**
 * Nightly backups with restic: the campaigns, the GM data and the config,
 * into an encrypted restic repository in a local folder set in
 * `config.backup.path`. `scripts/backup.mjs` runs `runBackup` (from a
 * systemd user timer); Settings reads the last run with `readStatus`.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { promisify } from 'util'
import { execFile } from '../../core/child-process.mjs'
import { PROJECT_ROOT } from '../../core/paths.mjs'
import { writeFileAtomic } from '../../core/safe-write.mjs'

/** Defaults for the `backup` block of the config. */
export const BACKUP_DEFAULTS = Object.freeze({
  path: 'backups',
  resticBinary: 'restic',
  passwordFile: 'server/backup-password',
  keep: Object.freeze({ daily: 7, weekly: 4, monthly: 6 }),
})

/** The tag on every snapshot this app makes; `forget` touches only these. */
export const BACKUP_TAG = 'gmtools'

/**
 * Where everything lives for a config: the restic repository, its password,
 * the last run's status, restic's cache and temp folders (kept beside the
 * repository so nothing is written outside it), and what is backed up.
 *
 * @param {object} config - The loaded config
 * @param {string} [root] - Project root that relative paths start from
 */
export function backupPaths(config, root = PROJECT_ROOT) {
  const backup = { ...BACKUP_DEFAULTS, ...(config.backup ?? {}) }
  const dir = path.resolve(root, backup.path)
  const binary = backup.resticBinary.includes('/')
    ? path.resolve(root, backup.resticBinary)
    : backup.resticBinary
  return {
    dir,
    repository: path.join(dir, 'restic'),
    statusFile: path.join(dir, 'last-backup.json'),
    cacheDir: path.join(dir, 'cache'),
    tempDir: path.join(dir, 'tmp'),
    passwordFile: path.resolve(root, backup.passwordFile),
    binary,
    keep: { ...BACKUP_DEFAULTS.keep, ...(backup.keep ?? {}) },
    sources: [
      path.resolve(root, config.campaignsRoot ?? 'campaigns'),
      // The rules library holds hand edits and homebrew entries.
      path.resolve(root, config.rules?.rulesRoot ?? 'rules'),
      path.join(root, 'server', 'database'),
      path.join(root, 'server', 'config.json'),
    ],
  }
}

/**
 * Runs restic: `run(args, env)` resolves `{ stdout, stderr }` or rejects with
 * an error carrying `stderr`.
 *
 * @param {string} binary
 * @returns {(args: string[], env: object) => Promise<{ stdout: string, stderr: string }>}
 */
export function resticRunner(binary) {
  const exec = promisify(execFile)
  return (args, env) => exec(binary, args, { env, maxBuffer: 64 * 1024 * 1024 })
}

/** The id of the snapshot a `restic backup --json` run saved, or null. */
export function snapshotIdFrom(stdout) {
  for (const line of String(stdout).trim().split('\n').reverse()) {
    try {
      const message = JSON.parse(line)
      if (message.message_type === 'summary' && message.snapshot_id) {
        return message.snapshot_id
      }
    } catch {
      // Progress lines that are not JSON: skip them.
    }
  }
  return null
}

/** A short reason a restic run failed: the end of its error output. */
function failureText(error) {
  const stderr = String(error?.stderr ?? '').trim()
  if (stderr) return stderr.split('\n').slice(-3).join(' ')
  return error?.message ?? String(error)
}

/** Makes the repository's password file when there is none. */
function ensurePassword(file) {
  if (fs.existsSync(file)) return false
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${crypto.randomBytes(32).toString('base64url')}\n`, {
    mode: 0o600,
    flag: 'wx',
  })
  return true
}

/**
 * Backs up the campaigns, GM data and config, then drops old snapshots by
 * the retention in `config.backup.keep`. Creates the password file and the
 * repository the first time. Writes the outcome to the status file and
 * returns it; never throws for a failed run.
 *
 * @param {{ config: object, root?: string, run?: Function, now?: () => Date, env?: object }} options
 * @returns {Promise<{ startedAt: string, finishedAt: string, ok: boolean, snapshot: string|null, error: string|null, created: boolean }>}
 */
export async function runBackup({
  config,
  root = PROJECT_ROOT,
  run,
  now = () => new Date(),
  env = process.env,
}) {
  const paths = backupPaths(config, root)
  const restic = run ?? resticRunner(paths.binary)
  const startedAt = now().toISOString()
  let status
  try {
    fs.mkdirSync(paths.cacheDir, { recursive: true })
    fs.mkdirSync(paths.tempDir, { recursive: true })
    ensurePassword(paths.passwordFile)
    const resticEnv = {
      ...env,
      RESTIC_REPOSITORY: paths.repository,
      RESTIC_PASSWORD_FILE: paths.passwordFile,
      RESTIC_CACHE_DIR: paths.cacheDir,
      TMPDIR: paths.tempDir,
    }
    const created = !fs.existsSync(path.join(paths.repository, 'config'))
    if (created) await restic(['init'], resticEnv)
    const sources = paths.sources.filter((source) => fs.existsSync(source))
    const { stdout } = await restic(
      [
        'backup',
        '--json',
        '--tag',
        BACKUP_TAG,
        '--exclude',
        paths.dir,
        ...sources,
      ],
      resticEnv,
    )
    await restic(
      [
        'forget',
        '--tag',
        BACKUP_TAG,
        '--keep-daily',
        String(paths.keep.daily),
        '--keep-weekly',
        String(paths.keep.weekly),
        '--keep-monthly',
        String(paths.keep.monthly),
        '--prune',
      ],
      resticEnv,
    )
    status = {
      startedAt,
      finishedAt: now().toISOString(),
      ok: true,
      snapshot: snapshotIdFrom(stdout),
      error: null,
      created,
    }
  } catch (error) {
    status = {
      startedAt,
      finishedAt: now().toISOString(),
      ok: false,
      snapshot: null,
      error: failureText(error),
      created: false,
    }
  }
  fs.mkdirSync(paths.dir, { recursive: true })
  writeFileAtomic(paths.statusFile, `${JSON.stringify(status, null, 2)}\n`)
  return status
}

/**
 * The last run's status, or null when no backup has run yet.
 *
 * @param {object} config
 * @param {string} [root]
 */
export function readStatus(config, root = PROJECT_ROOT) {
  const { statusFile } = backupPaths(config, root)
  if (!fs.existsSync(statusFile)) return null
  try {
    return JSON.parse(fs.readFileSync(statusFile, 'utf8'))
  } catch {
    return null
  }
}

/**
 * What Settings shows: the backup folder and the last run (null before the
 * first one).
 *
 * @param {object} config
 * @param {string} [root]
 * @returns {{ path: string, last: object|null }}
 */
export function backupStatus(config, root = PROJECT_ROOT) {
  return { path: backupPaths(config, root).dir, last: readStatus(config, root) }
}
