import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createLayoutService, FIRST_LAYOUT_NAME } from './service.mjs'

describe('layout service', () => {
  let root
  let folder
  let sessionId

  const service = (gmLayout) =>
    createLayoutService({
      campaign: { getFolder: () => folder },
      gmData: { get: () => ({ layout: gmLayout }) },
      sessions: { current: () => ({ id: sessionId }) },
      makeId: (() => {
        let n = 0
        return () => `new-${++n}`
      })(),
    })
  const write = (data) =>
    fs.writeFileSync(path.join(folder, 'data.json'), JSON.stringify(data))
  const read = () =>
    JSON.parse(fs.readFileSync(path.join(folder, 'data.json'), 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'layouts-'))
    folder = path.join(root, 'campaign')
    fs.mkdirSync(folder)
    sessionId = 's1'
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('with no layout in gm-data either, the Default layout is empty', () => {
    write({ sessions: [{ id: 's1', name: 'One', favorites: [] }] })
    expect(service(undefined).current()).toEqual({
      columns: [],
      floating: [],
      grid: [],
      panels: [],
    })
    expect(read().layouts[0].name).toBe(FIRST_LAYOUT_NAME)
  })

  test("a session that sees no layout (all are other sessions') gets an empty one of its own choosing", () => {
    write({
      sessions: [
        { id: 's1', name: 'One', favorites: [] },
        { id: 's2', name: 'Two', favorites: [], layout: 'other' },
      ],
      layouts: [{ id: 'other', name: 'Two only', session: 's2', layout: {} }],
    })
    const layouts = service(undefined)
    expect(layouts.list()).toEqual({
      layouts: [{ id: 'new-1', name: FIRST_LAYOUT_NAME, global: true }],
      current: 'new-1',
    })
    expect(read().sessions[0].layout).toBe('new-1')
    expect(read().sessions[1].layout).toBe('other')
  })

  test('other keys of data.json are kept', () => {
    write({ name: 'Ashes', party: { members: [] }, sessions: [{ id: 's1' }] })
    service({ columns: [], panels: [] }).current()
    expect(read()).toMatchObject({ name: 'Ashes', party: { members: [] } })
  })
})
