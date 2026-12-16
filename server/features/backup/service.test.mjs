import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  BACKUP_TAG,
  backupPaths,
  readStatus,
  runBackup,
  snapshotIdFrom,
} from './service.mjs'

const SUMMARY = [
  '{"message_type":"status","percent_done":0.5}',
  '{"message_type":"summary","files_new":3,"snapshot_id":"4f2c1a9e"}',
].join('\n')

describe('backups', () => {
  let root
  let calls
  let fail
  let config
  const clock = [
    new Date('2026-12-16T03:17:00.000Z'),
    new Date('2026-12-16T03:17:42.000Z'),
  ]

  /** A stand-in for restic that records its calls. */
  async function run(args, env) {
    calls.push({ args, env })
    if (args[0] === 'init') {
      fs.mkdirSync(env.RESTIC_REPOSITORY, { recursive: true })
      fs.writeFileSync(path.join(env.RESTIC_REPOSITORY, 'config'), 'repo')
    }
    if (fail === args[0]) {
      const error = new Error('Command failed')
      error.stderr = 'Fatal: unable to open repository\nwrong password\n'
      throw error
    }
    return { stdout: args[0] === 'backup' ? SUMMARY : '', stderr: '' }
  }

  function backup() {
    let tick = 0
    return runBackup({
      config,
      root,
      run,
      now: () => clock[Math.min(tick++, 1)],
      env: { PATH: '/usr/bin' },
    })
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'))
    fs.mkdirSync(path.join(root, 'campaigns', 'shadow'), { recursive: true })
    fs.mkdirSync(path.join(root, 'server', 'database'), { recursive: true })
    fs.writeFileSync(path.join(root, 'server', 'config.json'), '{}')
    calls = []
    fail = null
    config = {
      campaignsRoot: 'campaigns',
      backup: {
        path: 'backups',
        resticBinary: 'restic',
        passwordFile: 'server/backup-password',
        keep: { daily: 7, weekly: 4, monthly: 6 },
      },
    }
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('paths are anchored at the project root, with defaults filled in', () => {
    const paths = backupPaths({ campaignsRoot: 'campaigns' }, root)
    expect(paths.repository).toBe(path.join(root, 'backups', 'restic'))
    expect(paths.passwordFile).toBe(
      path.join(root, 'server', 'backup-password'),
    )
    expect(paths.binary).toBe('restic')
    expect(paths.keep).toEqual({ daily: 7, weekly: 4, monthly: 6 })
    expect(
      backupPaths(
        {
          campaignsRoot: 'campaigns',
          backup: { resticBinary: 'tools/restic' },
        },
        root,
      ).binary,
    ).toBe(path.join(root, 'tools', 'restic'))
  })

  test('the first run makes a password and a repository, backs up and prunes', async () => {
    const status = await backup()
    expect(calls.map((c) => c.args[0])).toEqual(['init', 'backup', 'forget'])
    const backupArgs = calls[1].args
    expect(backupArgs).toEqual([
      'backup',
      '--json',
      '--tag',
      BACKUP_TAG,
      '--exclude',
      path.join(root, 'backups'),
      path.join(root, 'campaigns'),
      path.join(root, 'server', 'database'),
      path.join(root, 'server', 'config.json'),
    ])
    expect(calls[2].args).toEqual([
      'forget',
      '--tag',
      BACKUP_TAG,
      '--keep-daily',
      '7',
      '--keep-weekly',
      '4',
      '--keep-monthly',
      '6',
      '--prune',
    ])
    const env = calls[1].env
    expect(env.RESTIC_REPOSITORY).toBe(path.join(root, 'backups', 'restic'))
    expect(env.RESTIC_PASSWORD_FILE).toBe(
      path.join(root, 'server', 'backup-password'),
    )
    // Nothing of restic's lands outside the backup folder.
    expect(env.RESTIC_CACHE_DIR).toBe(path.join(root, 'backups', 'cache'))
    expect(env.TMPDIR).toBe(path.join(root, 'backups', 'tmp'))
    expect(env.PATH).toBe('/usr/bin')
    const password = path.join(root, 'server', 'backup-password')
    expect(fs.readFileSync(password, 'utf8').trim().length).toBeGreaterThan(30)
    expect(fs.statSync(password).mode & 0o777).toBe(0o600)
    expect(status).toEqual({
      startedAt: '2026-12-16T03:17:00.000Z',
      finishedAt: '2026-12-16T03:17:42.000Z',
      ok: true,
      snapshot: '4f2c1a9e',
      error: null,
      created: true,
    })
    expect(readStatus(config, root)).toEqual(status)
  })

  test('later runs reuse the repository and the password', async () => {
    await backup()
    const password = fs.readFileSync(
      path.join(root, 'server', 'backup-password'),
      'utf8',
    )
    calls = []
    const status = await backup()
    expect(calls.map((c) => c.args[0])).toEqual(['backup', 'forget'])
    expect(status.created).toBe(false)
    expect(
      fs.readFileSync(path.join(root, 'server', 'backup-password'), 'utf8'),
    ).toBe(password)
  })

  test('a missing source is skipped rather than failing the run', async () => {
    fs.rmSync(path.join(root, 'server', 'config.json'))
    await backup()
    expect(calls[1].args).not.toContain(
      path.join(root, 'server', 'config.json'),
    )
  })

  test('a failed run is recorded with the end of restic’s error output', async () => {
    fail = 'backup'
    const status = await backup()
    expect(status.ok).toBe(false)
    expect(status.error).toBe('Fatal: unable to open repository wrong password')
    expect(readStatus(config, root)).toEqual(status)
  })

  test('no status before the first run', () => {
    expect(readStatus(config, root)).toBeNull()
  })

  test('the snapshot id comes from the JSON summary line', () => {
    expect(snapshotIdFrom(SUMMARY)).toBe('4f2c1a9e')
    expect(snapshotIdFrom('not json\n')).toBeNull()
  })
})
