import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import http from 'http'
import os from 'os'
import path from 'path'
import { createGmDataRepository } from '../gm-data/repository.mjs'
import { createGmDataService } from '../gm-data/service.mjs'
import { createPlayerDisplayRouter } from './router.mjs'
import { createPlayerDisplayService, isImageSlotPath } from './service.mjs'

const EMPTY = { background: '', left: '', right: '', cover: false }

/** Opens the event stream and collects each `data:` message as JSON. */
function openStream(port) {
  const messages = []
  const comments = []
  const waiters = []
  let buffer = ''
  const req = http.get(
    `http://127.0.0.1:${port}/api/player-display/events`,
    (res) => {
      req.response = res
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        buffer += chunk
        let end
        while ((end = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (block.startsWith(':')) comments.push(block)
          else messages.push(JSON.parse(block.replace(/^data: /, '')))
          for (const w of waiters.splice(0)) w()
        }
      })
    },
  )
  const next = (count) =>
    new Promise((resolve) => {
      const check = () =>
        messages.length >= count
          ? resolve(messages[count - 1])
          : waiters.push(check)
      check()
    })
  return { req, messages, comments, next, close: () => req.destroy() }
}

describe('player display', () => {
  let tempDir
  let filePath
  let app
  let service
  let server

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'player-display-'))
    filePath = path.join(tempDir, 'gm-data.json')
    const gmData = createGmDataService({
      repository: createGmDataRepository({ filePath }),
    })
    service = createPlayerDisplayService({ gmData })
    app = express()
    app.use(express.json())
    app.use(createPlayerDisplayRouter({ service, heartbeatMs: 30 }))
  })

  afterEach(async () => {
    if (server) await new Promise((resolve) => server.close(resolve))
    server = null
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  async function listen() {
    server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    return server.address().port
  }

  test('starts empty', async () => {
    const res = await request(app).get('/api/player-display')
    expect(res.body).toEqual(EMPTY)
  })

  test('a partial update keeps the other slots and lands in GM data', async () => {
    await request(app)
      .put('/api/player-display')
      .send({ background: 'location-old-mill.jpg' })
    const res = await request(app)
      .put('/api/player-display')
      .send({ left: 'portraits/zekie.png', cover: true })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      background: 'location-old-mill.jpg',
      left: 'portraits/zekie.png',
      right: '',
      cover: true,
    })
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    expect(stored.display).toEqual(res.body)
    expect(stored.campaign).toBe('example-campaign')
  })

  test('refuses paths outside images, unknown fields and bad types', async () => {
    for (const body of [
      { left: '../secrets.png' },
      { left: '/etc/passwd' },
      { right: 'https://example.com/a.png' },
      { background: 'a//b.png' },
      { cover: 'yes' },
      { left: 3 },
      { music: 'x' },
      [],
    ]) {
      const res = await request(app).put('/api/player-display').send(body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(res.body.error).toMatch(/display|images folder/)
    }
    expect((await request(app).get('/api/player-display')).body).toEqual(EMPTY)
  })

  test('slot paths stay inside the images folder', () => {
    expect(isImageSlotPath('')).toBe(true)
    expect(isImageSlotPath('maps/keep map.png')).toBe(true)
    expect(isImageSlotPath('maps/../../x.png')).toBe(false)
    expect(isImageSlotPath('C:\\x.png')).toBe(false)
  })

  test('the event stream sends the state on connect and after each change', async () => {
    const port = await listen()
    const stream = openStream(port)
    expect(await stream.next(1)).toEqual(EMPTY)
    expect(stream.req.response.headers['content-type']).toBe(
      'text/event-stream',
    )
    await request(app)
      .put('/api/player-display')
      .send({ right: 'portrait-iga.jpg' })
    expect(await stream.next(2)).toEqual({
      ...EMPTY,
      right: 'portrait-iga.jpg',
    })
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(stream.comments.length).toBeGreaterThan(0)
    stream.close()
  })

  test('a closed stream stops listening', async () => {
    const port = await listen()
    const stream = openStream(port)
    await stream.next(1)
    stream.close()
    await new Promise((resolve) => setTimeout(resolve, 50))
    const res = await request(app)
      .put('/api/player-display')
      .send({ left: 'a.png' })
    expect(res.status).toBe(200)
    expect(stream.messages).toHaveLength(1)
  })
})
