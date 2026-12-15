import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createBackupRouter } from './router.mjs'
import { backupStatus } from './service.mjs'

describe('GET /api/backup/status', () => {
  let root
  const config = { campaignsRoot: 'campaigns', backup: { path: 'backups' } }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-router-'))
  })
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  function app() {
    const server = express()
    server.use(createBackupRouter({ status: () => backupStatus(config, root) }))
    return server
  }

  test('says where backups go and that none has run yet', async () => {
    const res = await request(app()).get('/api/backup/status')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ path: path.join(root, 'backups'), last: null })
  })

  test("returns the last run's status", async () => {
    const last = {
      startedAt: '2026-12-15T03:17:00.000Z',
      finishedAt: '2026-12-15T03:17:05.000Z',
      ok: false,
      snapshot: null,
      error: 'repository is locked',
      created: false,
    }
    fs.mkdirSync(path.join(root, 'backups'))
    fs.writeFileSync(
      path.join(root, 'backups', 'last-backup.json'),
      JSON.stringify(last),
    )
    const res = await request(app()).get('/api/backup/status')
    expect(res.body.last).toEqual(last)
    expect(res.headers['cache-control']).toBe('no-store')
  })
})
