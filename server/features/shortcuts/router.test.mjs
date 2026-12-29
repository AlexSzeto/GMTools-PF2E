import { describe, expect, test } from 'vitest'
import express from 'express'
import request from 'supertest'
import { createShortcutsRouter } from './router.mjs'
import { createShortcutService } from './service.mjs'

function app() {
  const server = express()
  server.use(express.json())
  server.use(
    createShortcutsRouter({
      service: createShortcutService({
        shortcuts: { menu: { 'document-search': 'Ctrl+Shift+F' } },
        save: () => {},
      }),
    }),
  )
  return server
}

describe('shortcuts routes', () => {
  test('GET lists the menu shortcuts', async () => {
    const res = await request(app()).get('/api/shortcuts')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ menu: { 'document-search': 'Ctrl+Shift+F' } })
  })

  test('PUT binds a combination to an entry, ids with a colon included', async () => {
    const res = await request(app())
      .put('/api/shortcuts/menu/panel%3Asettings')
      .send({ keys: 'ctrl+alt+s' })
    expect(res.status).toBe(200)
    expect(res.body.menu['panel:settings']).toBe('Ctrl+Alt+S')
  })

  test('PUT of a taken combination is 409 and names the entry that has it', async () => {
    const res = await request(app())
      .put('/api/shortcuts/menu/rules')
      .send({ keys: 'Ctrl+Shift+F' })
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      entry: 'document-search',
      keys: 'Ctrl+Shift+F',
    })
  })

  test('PUT of a refused combination is 400 with the reason', async () => {
    const res = await request(app())
      .put('/api/shortcuts/menu/rules')
      .send({ keys: 'R' })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe(
      'R needs Ctrl or Alt, or it would fire while typing.',
    )
  })

  test('PUT without keys is 400', async () => {
    const res = await request(app()).put('/api/shortcuts/menu/rules').send({})
    expect(res.status).toBe(400)
    expect(res.body.details).toBeTruthy()
  })

  test('DELETE clears an entry', async () => {
    const res = await request(app()).delete(
      '/api/shortcuts/menu/document-search',
    )
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ menu: {} })
  })
})
