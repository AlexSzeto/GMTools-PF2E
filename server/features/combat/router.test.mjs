import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import http from 'http'
import os from 'os'
import path from 'path'
import { createGmDataRepository } from '../gm-data/repository.mjs'
import { createGmDataService } from '../gm-data/service.mjs'
import { createCombatRouter } from './router.mjs'
import { createCombatService } from './service.mjs'

const EMPTY = { active: false, turn: 0, entries: [] }

const FIGHT = {
  active: true,
  turn: 1,
  entries: [
    { id: 'a1', name: 'Grom', kind: 'pc', initiative: 18, hp: 30, maxHp: 40 },
    {
      id: 'b2',
      name: 'Abyssal Hound',
      initiative: 15,
      hp: 12,
      maxHp: 18,
      notes: 'Per +7',
      card: 'Abyssal Hound',
      uses: [{ label: 'heal' }],
    },
  ],
}

/** Opens an event stream and collects each `data:` message as JSON. */
function openStream(port, url) {
  const messages = []
  const waiters = []
  let buffer = ''
  const req = http.get(`http://127.0.0.1:${port}${url}`, (res) => {
    res.setEncoding('utf8')
    res.on('data', (chunk) => {
      buffer += chunk
      let end
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        if (!block.startsWith(':')) {
          messages.push(JSON.parse(block.replace(/^data: /, '')))
        }
        for (const w of waiters.splice(0)) w()
      }
    })
  })
  const next = (count) =>
    new Promise((resolve) => {
      const check = () =>
        messages.length >= count
          ? resolve(messages[count - 1])
          : waiters.push(check)
      check()
    })
  return { messages, next, close: () => req.destroy() }
}

describe('combat', () => {
  let tempDir
  let filePath
  let app
  let server

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'combat-'))
    filePath = path.join(tempDir, 'gm-data.json')
    const gmData = createGmDataService({
      repository: createGmDataRepository({ filePath }),
    })
    app = express()
    app.use(express.json())
    app.use(
      createCombatRouter({
        service: createCombatService({ gmData }),
        heartbeatMs: 30,
      }),
    )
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
    expect((await request(app).get('/api/combat')).body).toEqual(EMPTY)
  })

  test('saves the state with defaults filled, in GM data', async () => {
    const res = await request(app).put('/api/combat').send(FIGHT)
    expect(res.status).toBe(200)
    expect(res.body.entries[0]).toEqual({
      id: 'a1',
      name: 'Grom',
      kind: 'pc',
      initiative: 18,
      hp: 30,
      maxHp: 40,
      notes: '',
      card: '',
      rules: '',
      adjustment: '',
      member: '',
      uses: [],
      conditions: [],
    })
    expect(res.body.entries[1].uses).toEqual([
      { label: 'heal', count: 1, kind: 'item' },
    ])
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    expect(stored.combat).toEqual(res.body)
    expect(stored.campaign).toBe('example-campaign')
  })

  test('a round from before rounds were dropped is left out, saved or stored', async () => {
    const res = await request(app)
      .put('/api/combat')
      .send({ ...FIGHT, round: 4 })
    expect(res.status).toBe(200)
    expect(res.body).not.toHaveProperty('round')
    fs.writeFileSync(
      filePath,
      JSON.stringify({ combat: { ...EMPTY, round: 3 } }),
      'utf8',
    )
    const fresh = express()
    fresh.use(express.json())
    fresh.use(
      createCombatRouter({
        service: createCombatService({
          gmData: createGmDataService({
            repository: createGmDataRepository({ filePath }),
          }),
        }),
      }),
    )
    const loaded = (await request(fresh).get('/api/combat')).body
    expect(loaded).toEqual(EMPTY)
    expect((await request(fresh).put('/api/combat').send(loaded)).status).toBe(
      200,
    )
  })

  test('AC and Perception from an earlier build are left out, saved or stored', async () => {
    const old = structuredClone(FIGHT)
    old.entries[0] = { ...old.entries[0], ac: 18, perception: 7 }
    const res = await request(app).put('/api/combat').send(old)
    expect(res.status).toBe(200)
    expect(res.body.entries[0]).not.toHaveProperty('ac')
    expect(res.body.entries[0]).not.toHaveProperty('perception')
    fs.writeFileSync(filePath, JSON.stringify({ combat: old }), 'utf8')
    const fresh = express()
    fresh.use(express.json())
    fresh.use(
      createCombatRouter({
        service: createCombatService({
          gmData: createGmDataService({
            repository: createGmDataRepository({ filePath }),
          }),
        }),
      }),
    )
    const loaded = (await request(fresh).get('/api/combat')).body
    expect(loaded.entries[0]).not.toHaveProperty('ac')
    expect((await request(fresh).put('/api/combat').send(loaded)).status).toBe(
      200,
    )
    // Other unknown fields are still refused.
    const odd = structuredClone(FIGHT)
    odd.entries[0] = { ...odd.entries[0], speed: 25 }
    expect((await request(app).put('/api/combat').send(odd)).status).toBe(400)
  })

  test('uses saved one per copy are stored as stacks; a negative count is refused', async () => {
    const fight = structuredClone(FIGHT)
    fight.entries[1].uses = [
      { label: 'potion', used: false },
      { label: 'potion', used: true },
      { label: 'potion', used: false },
      { label: 'fear', id: 'spell/fear?rank=1', used: true },
    ]
    const res = await request(app).put('/api/combat').send(fight)
    expect(res.status).toBe(200)
    expect(res.body.entries[1].uses).toEqual([
      { label: 'potion', count: 2, kind: 'item' },
      {
        label: 'fear',
        id: 'spell/fear?rank=1',
        count: 0,
        kind: 'spell',
        rank: 1,
      },
    ])
    fight.entries[1].uses = [{ label: 'potion', count: -1, kind: 'item' }]
    expect((await request(app).put('/api/combat').send(fight)).status).toBe(400)
  })

  test('keeps an Elite or Weak adjustment and refuses any other', async () => {
    const fight = structuredClone(FIGHT)
    fight.entries[1].adjustment = 'weak'
    const res = await request(app).put('/api/combat').send(fight)
    expect(res.status).toBe(200)
    expect(res.body.entries[1].adjustment).toBe('weak')
    fight.entries[1].adjustment = 'huge'
    expect((await request(app).put('/api/combat').send(fight)).status).toBe(400)
  })

  test('keeps conditions by library id, with values', async () => {
    const fight = structuredClone(FIGHT)
    fight.entries[0].conditions = [
      { id: 'condition/frightened', value: 2 },
      { id: 'condition/off-guard' },
    ]
    const res = await request(app).put('/api/combat').send(fight)
    expect(res.status).toBe(200)
    expect(res.body.entries[0].conditions).toEqual([
      { id: 'condition/frightened', value: 2 },
      { id: 'condition/off-guard', value: null },
    ])
    fight.entries[0].conditions = [{ id: 'spell/fireball', value: 2 }]
    expect((await request(app).put('/api/combat').send(fight)).status).toBe(400)
  })

  test('keeps free text conditions and numbers from 0', async () => {
    const fight = structuredClone(FIGHT)
    fight.entries[0].conditions = [
      { id: 'condition/clumsy', value: 0 },
      { text: 'Marked by the ranger', value: 0 },
      { text: 'Hasted' },
    ]
    const res = await request(app).put('/api/combat').send(fight)
    expect(res.status).toBe(200)
    expect(res.body.entries[0].conditions).toEqual([
      { id: 'condition/clumsy', value: 0 },
      { text: 'Marked by the ranger', value: 0 },
      { text: 'Hasted', value: null },
    ])
    for (const bad of [
      { text: '   ' },
      { text: 'x'.repeat(81) },
      { id: 'condition/clumsy', text: 'Clumsy' },
      { value: 1 },
      { text: 'Marked', value: -1 },
    ]) {
      fight.entries[0].conditions = [bad]
      expect(
        (await request(app).put('/api/combat').send(fight)).status,
        JSON.stringify(bad),
      ).toBe(400)
    }
  })

  test('refuses what does not fit and keeps the old state', async () => {
    await request(app).put('/api/combat').send(FIGHT)
    const entry = FIGHT.entries[0]
    for (const body of [
      [],
      { ...FIGHT, turn: 2 },
      { ...FIGHT, entries: [entry, entry] },
      { ...FIGHT, entries: [{ ...entry, name: ' ' }] },
      { ...FIGHT, entries: [{ ...entry, kind: 'boss' }] },
      { ...FIGHT, entries: [{ ...entry, hp: 'lots' }] },
      { ...FIGHT, entries: [{ ...entry, id: '../x' }] },
      { ...FIGHT, music: 'x' },
    ]) {
      const res = await request(app).put('/api/combat').send(body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(res.body.error).toMatch(/combat|entry|turn/i)
    }
    expect((await request(app).get('/api/combat')).body.turn).toBe(1)
  })

  test('the GM stream sends the whole state; the players see only the turn order', async () => {
    const port = await listen()
    const gm = openStream(port, '/api/combat/events')
    const players = openStream(port, '/api/combat/turn-order/events')
    expect(await gm.next(1)).toEqual(EMPTY)
    expect(await players.next(1)).toEqual({ active: false, rows: [] })

    await request(app).put('/api/combat').send(FIGHT)
    expect((await gm.next(2)).entries[1].notes).toBe('Per +7')
    const order = await players.next(2)
    expect(order).toEqual({
      active: true,
      rows: [
        { name: 'Grom', current: false, npc: false },
        { name: 'NPCs', current: true, npc: true },
      ],
    })

    // HP changes reach the GM but not the players, who would see no change.
    const hurt = structuredClone(FIGHT)
    hurt.entries[1].hp = 2
    await request(app).put('/api/combat').send(hurt)
    expect((await gm.next(3)).entries[1].hp).toBe(2)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(players.messages).toHaveLength(2)
    gm.close()
    players.close()
  })
})
