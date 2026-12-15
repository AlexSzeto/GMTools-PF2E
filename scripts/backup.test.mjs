import { describe, test, expect, vi, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'

describe('scripts/backup.mjs', () => {
  afterEach(() => vi.restoreAllMocks())

  test('runs a backup with the given config and reports its status', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-script-'))
    try {
      const { backup } = await import('./backup.mjs')
      const calls = []
      const status = await backup({
        config: {
          campaignsRoot: path.join(root, 'campaigns'),
          backup: {
            path: path.join(root, 'backups'),
            passwordFile: path.join(root, 'password'),
          },
        },
        run: async (args, env) => {
          calls.push(args[0])
          if (args[0] === 'init') {
            fs.mkdirSync(env.RESTIC_REPOSITORY, { recursive: true })
            fs.writeFileSync(path.join(env.RESTIC_REPOSITORY, 'config'), '')
          }
          return {
            stdout:
              args[0] === 'backup'
                ? '{"message_type":"summary","snapshot_id":"abc123"}'
                : '',
            stderr: '',
          }
        },
      })
      expect(calls).toEqual(['init', 'backup', 'forget'])
      expect(status).toMatchObject({ ok: true, snapshot: 'abc123' })
      expect(
        JSON.parse(
          fs.readFileSync(
            path.join(root, 'backups', 'last-backup.json'),
            'utf8',
          ),
        ).snapshot,
      ).toBe('abc123')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
