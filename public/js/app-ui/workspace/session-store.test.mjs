import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSessionStore, snapshotLayout } from './session-store.mjs'
import { createWorkspace } from './workspace-shell.mjs'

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
      if (url !== '/api/gm-data/layout') throw new Error(`unexpected ${url}`)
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
    const pinned = registry.openPanel('shortcuts')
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
      panels: [
        { id: 'shortcuts', key: '', pinned: true, minimized: false, props: {} },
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
      panels: [
        {
          id: 'document-details',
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
      id: 'document-details',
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
