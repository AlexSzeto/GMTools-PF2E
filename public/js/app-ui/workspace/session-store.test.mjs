import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSessionStore, snapshotLayout } from './session-store.mjs'
import { createWorkspace } from './workspace-shell.mjs'
import { setGridKind } from './workspace-state.mjs'

const DOCS = [
  { path: 'world.md', label: 'The World' },
  { path: 'npcs/iga.md', label: 'Iga' },
]

let saved
let puts

beforeEach(() => {
  saved = { columns: [], panels: [] }
  puts = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, options = {}) => {
      if (url !== '/api/campaign/layout') throw new Error(`unexpected ${url}`)
      if (options.method === 'PUT') {
        puts.push(JSON.parse(options.body))
        saved = JSON.parse(options.body)
      }
      return new Response(JSON.stringify(saved), { status: 200 })
    }),
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const app = createWorkspace()
  // A floating panel to pin (the built-in ones are modals now).
  app.registry.registerPanel({
    id: 'notes',
    title: 'Notes',
    kind: 'floating',
    component: () => null,
  })
  app.state.documents.value = DOCS
  const session = createSessionStore({ ...app, delay: 1000 })
  return { ...app, session }
}

describe('session store', () => {
  test('saves columns and pinned panels one second after the last change', async () => {
    vi.useFakeTimers()
    const { state, registry, session } = setup()
    session.start()
    state.openColumn({ kind: 'document', path: 'world.md' })
    await vi.advanceTimersByTimeAsync(500)
    state.openColumn(
      { kind: 'document', path: 'npcs/iga.md' },
      { placement: 'beside', width: 300 },
    )
    const pinned = registry.openPanel('notes')
    registry.togglePin(pinned.instanceId)
    registry.openPanel(
      'document-details',
      { path: 'world.md' },
      { key: 'world.md' },
    )
    await vi.advanceTimersByTimeAsync(999)
    expect(puts).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(puts).toHaveLength(1)
    expect(puts[0]).toEqual({
      columns: [
        {
          target: { kind: 'document', path: 'world.md' },
          role: 'document',
          width: 560,
        },
        {
          target: { kind: 'document', path: 'npcs/iga.md' },
          role: 'resource',
          width: 300,
        },
      ],
      floating: [],
      grid: [],
      panels: [
        { id: 'notes', key: '', pinned: true, minimized: false, props: {} },
      ],
      widths: { 'document:world.md': 560, 'document:npcs/iga.md': 300 },
    })
    session.stop()
  })

  test('restores columns in order with widths, and pinned panels', async () => {
    saved = {
      columns: [
        {
          target: { kind: 'document', path: 'world.md' },
          role: 'document',
          width: 700,
        },
        {
          target: { kind: 'document', path: 'npcs/iga.md' },
          role: 'resource',
          width: 280,
        },
      ],
      floating: [],
      grid: [],
      panels: [
        {
          id: 'notes',
          key: 'world.md',
          pinned: true,
          minimized: true,
          props: { path: 'world.md', title: 'Details: The World' },
        },
      ],
      widths: {
        'document:world.md': 700,
        'document:npcs/iga.md': 280,
        'document:keep.md': 420,
      },
    }
    const { state, registry, session } = setup()
    await session.restore()
    expect(state.columns.value.map((c) => [c.title, c.role, c.width])).toEqual([
      ['The World', 'document', 700],
      ['Iga', 'resource', 280],
    ])
    expect(state.focusRequest.value).toBe(null)
    expect(registry.open.value).toHaveLength(1)
    expect(registry.open.value[0]).toMatchObject({
      id: 'notes',
      pinned: true,
      minimized: true,
    })
    expect(snapshotLayout(state, registry)).toEqual(saved)
    // A document closed before the save reopens at its saved width.
    state.openColumn(
      { kind: 'document', path: 'keep.md' },
      { placement: 'beside' },
    )
    expect(state.columns.value[2].width).toBe(420)
  })

  test('a missing document is skipped with a notification', async () => {
    saved = {
      columns: [
        {
          target: { kind: 'document', path: 'gone.md' },
          role: 'document',
          width: 500,
        },
        {
          target: { kind: 'document', path: 'npcs/iga.md' },
          role: 'resource',
          width: 400,
        },
      ],
      panels: [{ id: 'removed-panel', key: '', pinned: true, props: {} }],
    }
    const { state, session } = setup()
    const result = await session.restore()
    expect(result.missing).toEqual(['gone.md'])
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:npcs/iga.md',
    ])
    expect(state.latestNotification()).toMatchObject({
      level: 'warning',
      message: 'gone.md is no longer in the campaign, so it was not reopened.',
    })
  })

  test('restoring does not save until something changes', async () => {
    vi.useFakeTimers()
    saved = {
      columns: [
        {
          target: { kind: 'document', path: 'world.md' },
          role: 'document',
          width: 600,
        },
      ],
      panels: [],
    }
    const { state, session } = setup()
    await session.restore()
    session.start()
    state.setColumnWidth('document:world.md', 600)
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts).toHaveLength(0)
    state.setColumnWidth('document:world.md', 640)
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts).toHaveLength(1)
    session.stop()
  })
})

describe('session store with split rows', () => {
  const entry = (path, extra = {}) => ({
    target: { kind: 'document', path },
    role: 'resource',
    width: 400,
    ...extra,
  })

  function splitSetup() {
    const app = setup()
    app.state.documents.value = [
      ...DOCS,
      { path: 'notes.md', label: 'Notes' },
      { path: 'maps.md', label: 'Maps' },
    ]
    return app
  }

  test('split columns, an empty bottom row and row heights round-trip', async () => {
    saved = {
      columns: [
        entry('world.md', {
          role: 'document',
          width: 600,
          split: true,
          rowHeight: 0.35,
        }),
        entry('npcs/iga.md', { width: 600, row: 'bottom' }),
        entry('notes.md', { width: 420, split: true, rowHeight: 0.6 }),
      ],
      panels: [],
      widths: {},
    }
    const { state, registry, session } = splitSetup()
    await session.restore()
    expect(
      state.columns.value.map((c) => [c.title, c.row ?? null, c.rowHeight]),
    ).toEqual([
      ['The World', null, 0.35],
      ['Iga', 'bottom', undefined],
      ['Notes', null, 0.6],
    ])
    expect(snapshotLayout(state, registry).columns).toEqual(saved.columns)
    // The empty bottom row stays empty and takes the next panel.
    state.openColumn(
      { kind: 'document', path: 'maps.md' },
      { placement: 'beside' },
    )
    expect(state.columns.value.at(-1)).toMatchObject({
      id: 'document:maps.md',
      row: 'bottom',
      width: 420,
    })
  })

  test('a missing bottom document leaves its row empty', async () => {
    saved = {
      columns: [
        entry('world.md', { role: 'document', split: true, rowHeight: 0.5 }),
        entry('gone.md', { row: 'bottom' }),
      ],
      panels: [],
    }
    const { state, session } = splitSetup()
    const result = await session.restore()
    expect(result.missing).toEqual(['gone.md'])
    expect(state.columns.value).toHaveLength(1)
    expect(state.columns.value[0]).toMatchObject({ split: true })
  })

  test('a missing top document lets its bottom panel fill the column', async () => {
    saved = {
      columns: [
        entry('gone.md', {
          role: 'document',
          width: 650,
          split: true,
          rowHeight: 0.5,
        }),
        entry('npcs/iga.md', { width: 650, row: 'bottom' }),
        entry('notes.md'),
      ],
      panels: [],
    }
    const { state, session } = splitSetup()
    await session.restore()
    expect(
      state.columns.value.map((c) => [c.id, c.role, c.width, c.row ?? null]),
    ).toEqual([
      ['document:npcs/iga.md', 'document', 650, null],
      ['document:notes.md', 'resource', 400, null],
    ])
  })

  test('a removed panel (DCs) in a saved layout is skipped without a word', async () => {
    saved = {
      columns: [
        { target: { kind: 'document', path: 'world.md' }, role: 'document' },
        { target: { kind: 'dcs', path: 'dcs' }, role: 'resource' },
      ],
      floating: [{ target: { kind: 'dcs', path: 'dcs' } }],
      panels: [],
    }
    const { state, session } = setup()
    await session.restore()
    expect(state.columns.value.map((c) => c.id)).toEqual(['document:world.md'])
    expect(state.floating.value).toEqual([])
    expect(state.latestNotification()).toBe(null)
  })

  test('floating panels are saved and reopen floating', async () => {
    vi.useFakeTimers()
    const { state, registry, session } = setup()
    session.start()
    state.openColumn({ kind: 'document', path: 'world.md' })
    state.openFloating(
      { kind: 'document', path: 'npcs/iga.md' },
      { title: 'Iga' },
    )
    state.openFloating({ kind: 'images', path: 'images' }, { title: 'Images' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts.at(-1).floating).toEqual([
      { target: { kind: 'document', path: 'npcs/iga.md' } },
      { target: { kind: 'images', path: 'images' } },
    ])
    session.stop()
    vi.useRealTimers()

    saved = { ...puts.at(-1) }
    saved.floating = [
      ...saved.floating,
      { target: { kind: 'document', path: 'gone.md' } },
    ]
    const next = setup()
    await next.session.restore()
    expect(next.state.columns.value.map((c) => c.id)).toEqual([
      'document:world.md',
    ])
    expect(next.state.floating.value.map((p) => [p.id, p.title])).toEqual([
      ['document:npcs/iga.md', 'Iga'],
      ['images:images', 'images'],
    ])
    expect(next.state.latestNotification().message).toContain('gone.md')
    expect(snapshotLayout(next.state, next.registry).floating).toHaveLength(2)
  })

  test('a moved floating panel keeps its place in the layout', async () => {
    vi.useFakeTimers()
    const { state, session } = setup()
    session.start()
    state.openFloating({ kind: 'images', path: 'images' }, { title: 'Images' })
    state.moveFloating('images:images', { left: 310, top: 42 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts.at(-1).floating).toEqual([
      {
        target: { kind: 'images', path: 'images' },
        position: { left: 310, top: 42 },
      },
    ])
    session.stop()
    vi.useRealTimers()

    saved = { ...puts.at(-1) }
    const next = setup()
    await next.session.restore()
    expect(next.state.floating.value[0].position).toEqual({
      left: 310,
      top: 42,
    })
  })

  test('the Card Grid is saved and reopens with its cards in order', async () => {
    setGridKind('card')
    vi.useFakeTimers()
    const { state, registry, session } = setup()
    session.start()
    state.openColumn({ kind: 'document', path: 'world.md' })
    state.openInGrid({ kind: 'card', path: 'Dagon' }, { title: 'Dagon' })
    state.openInGrid({ kind: 'card', path: 'Iga' }, { title: 'Iga' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts.at(-1).grid).toEqual([
      { target: { kind: 'card', path: 'Dagon' } },
      { target: { kind: 'card', path: 'Iga' } },
    ])
    expect(puts.at(-1).columns.map((c) => c.target.kind)).toEqual([
      'document',
      'card-grid',
    ])
    session.stop()
    vi.useRealTimers()

    saved = { ...puts.at(-1) }
    const next = setup()
    await next.session.restore()
    expect(next.state.gridCards.value.map((c) => c.id)).toEqual([
      'card:Dagon',
      'card:Iga',
    ])
    expect(next.state.columns.value.map((c) => c.id)).toEqual([
      'document:world.md',
      'card-grid:cards',
    ])
  })

  test('cards docked as columns in an older layout move into the Card Grid', async () => {
    setGridKind('card')
    saved = {
      columns: [
        {
          target: { kind: 'document', path: 'world.md' },
          role: 'document',
          width: 560,
        },
        {
          target: { kind: 'card', path: 'Dagon' },
          role: 'resource',
          width: 350,
          split: true,
          rowHeight: 0.5,
        },
        {
          target: { kind: 'document', path: 'npcs/iga.md' },
          role: 'resource',
          width: 350,
          row: 'bottom',
        },
      ],
      floating: [],
      panels: [],
      widths: {},
    }
    const { state, session } = setup()
    await session.restore()
    expect(state.gridCards.value.map((c) => c.id)).toEqual(['card:Dagon'])
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:world.md',
      'document:npcs/iga.md',
      'card-grid:cards',
    ])
    expect(state.latestNotification()).toBeFalsy()
  })
})
