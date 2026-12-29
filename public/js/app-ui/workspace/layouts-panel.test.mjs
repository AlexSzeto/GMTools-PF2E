import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { ContextMenuHost, hideContextMenu } from './context-menu.mjs'
import { headerMinHeight } from './columns.mjs'
import { rowDragType } from './item-table.mjs'
import { LayoutsPanel } from './layouts-panel.mjs'
import { createSessionStore } from './session-store.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'

const DOCS = [
  { path: 'world.md', label: 'The World' },
  { path: 'npcs/iga.md', label: 'Iga' },
]

const CONTENTS = {
  l1: {
    columns: [{ target: { kind: 'document', path: 'world.md' } }],
    panels: [],
  },
  l2: {
    columns: [{ target: { kind: 'document', path: 'npcs/iga.md' } }],
    floating: [],
    panels: [],
  },
}

let layouts
let current
let requests

beforeEach(() => {
  requests = []
  current = 'l1'
  layouts = [
    { id: 'l1', name: 'Default', global: true },
    { id: 'l2', name: 'Combat', global: false },
    { id: 'l4', name: 'Prep', global: true },
  ]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const method = init.method ?? 'GET'
      const body = init.body ? JSON.parse(init.body) : undefined
      requests.push({ url, method, body })
      const list = () => Response.json({ layouts, current })
      if (url === '/api/campaign/layouts' && method === 'GET') return list()
      if (url === '/api/campaign/layouts' && method === 'POST') {
        const made = { id: 'l3', name: body.name, global: body.global }
        layouts = [...layouts, made]
        current = 'l3'
        CONTENTS.l3 = body.layout
        return Response.json(made, { status: 201 })
      }
      if (url === '/api/campaign/layouts/current') {
        current = body.id
        return Response.json(CONTENTS[current])
      }
      if (url === '/api/campaign/layout') {
        return Response.json(method === 'PUT' ? body : CONTENTS[current])
      }
      if (url === '/api/campaign/layouts/order') {
        const find = (id) => layouts.find((l) => l.id === id)
        layouts = [
          ...body.global.map((id) => ({ ...find(id), global: true })),
          ...body.session.map((id) => ({ ...find(id), global: false })),
        ]
        return list()
      }
      const one = url.match(/^\/api\/campaign\/layouts\/(.+)$/)
      if (one && method === 'PUT') {
        const old = layouts.find((l) => l.id === one[1])
        const saved = { ...old, ...body }
        layouts = layouts.map((l) => (l.id === one[1] ? saved : l))
        return Response.json(saved)
      }
      if (one && method === 'DELETE') {
        layouts = layouts.filter((l) => l.id !== one[1])
        if (current === one[1]) current = layouts[0].id
        return list()
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  hideContextMenu()
  cleanup()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

function setup() {
  const app = createWorkspace()
  app.state.documents.value = DOCS
  const session = createSessionStore({ ...app, delay: 1000 })
  app.state.openColumn({ kind: 'document', path: 'world.md' })
  app.state.campaignLayout.value = layouts[0]
  const view = render(
    html`<${LayoutsPanel}
        state=${app.state}
        registry=${app.registry}
        session=${session}
      /><${ContextMenuHost} />`,
  )
  return { ...app, session, view }
}

/** The layout names in one list: `global` or `session`. */
const names = (list) =>
  [...document.querySelectorAll(`[data-item-table="${list}"] [data-item]`)].map(
    (el) => el.dataset.item,
  )
const row = (list, name) =>
  document.querySelector(`[data-item-table="${list}"] [data-item="${name}"]`)

async function ready() {
  await waitFor(() => expect(names('global')).toEqual(['Default', 'Prep']))
}

/** A layout row's drag, as ItemTable's rows carry it. */
function dragOf(id, list) {
  const data = { [rowDragType('layouts')]: JSON.stringify({ id, list }) }
  return {
    types: Object.keys(data),
    getData: (type) => data[type] ?? '',
    setData: () => {},
    dropEffect: 'move',
    effectAllowed: 'move',
  }
}

describe('Layouts modal', () => {
  test('the footer shows the open layout and opens the modal', async () => {
    const app = createWorkspace()
    app.state.campaignLayout.value = { id: 'l1', name: 'Default', global: true }
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    fireEvent.click(view.getByRole('button', { name: /Default/ }))
    await waitFor(() =>
      expect(app.registry.open.value.map((p) => p.id)).toEqual(['layouts']),
    )
    view.getByRole('dialog', { name: 'Layouts' })
  })

  test('two lists, Global and This session, the open layout with the chevron', async () => {
    setup()
    await ready()
    expect(names('session')).toEqual(['Combat'])
    const headers = [...document.querySelectorAll('[role="columnheader"]')].map(
      (h) => h.textContent.trim(),
    )
    expect(headers).toEqual(expect.arrayContaining(['Global', 'This Session']))
    expect(row('global', 'Default').getAttribute('aria-current')).toBe('true')
    expect(row('session', 'Combat').hasAttribute('aria-current')).toBe(false)
    // No switches, forms or badges.
    expect(
      document.querySelector('[role="switch"], input[type="checkbox"]'),
    ).toBe(null)
    expect(document.body.textContent).not.toMatch(/\(current\)|Save|Revert/)
  })

  test('a click on a row loads it in place without reloading', async () => {
    const { state } = setup()
    await ready()
    fireEvent.click(row('global', 'Default'))
    fireEvent.click(row('session', 'Combat'))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toEqual([
        'document:npcs/iga.md',
      ]),
    )
    expect(
      requests.filter((r) => r.url === '/api/campaign/layouts/current'),
    ).toEqual([
      {
        url: '/api/campaign/layouts/current',
        method: 'PUT',
        body: { id: 'l2' },
      },
    ])
    expect(state.campaignLayout.value.name).toBe('Combat')
    // Nothing was saved over the loaded layout while it opened.
    expect(
      requests.some(
        (r) => r.url === '/api/campaign/layout' && r.method === 'PUT',
      ),
    ).toBe(false)
  })

  test('dragging a layout to the other list changes its scope; within a list it reorders', async () => {
    const { state } = setup()
    await ready()
    // The open layout to This session, before Combat.
    fireEvent.dragOver(row('session', 'Combat'), {
      dataTransfer: dragOf('l1', 'global'),
    })
    await waitFor(() =>
      expect(row('session', 'Combat').dataset.drop).toBe('over'),
    )
    fireEvent.drop(row('session', 'Combat'), {
      dataTransfer: dragOf('l1', 'global'),
    })
    await waitFor(() => expect(names('session')).toEqual(['Default', 'Combat']))
    expect(names('global')).toEqual(['Prep'])
    expect(requests.at(-1)).toEqual({
      url: '/api/campaign/layouts/order',
      method: 'PUT',
      body: { global: ['l4'], session: ['l1', 'l2'] },
    })
    expect(state.campaignLayout.value).toMatchObject({
      id: 'l1',
      global: false,
    })
    // Combat to the end of Global, by its last row.
    const end = document
      .querySelector('[data-item-table="global"] [data-add-field]')
      .closest('[role="row"]')
    fireEvent.drop(end, { dataTransfer: dragOf('l2', 'session') })
    await waitFor(() => expect(names('global')).toEqual(['Prep', 'Combat']))
    // Within This session: nothing left to reorder but Default.
    expect(names('session')).toEqual(['Default'])
  })

  test('a name edits in place', async () => {
    const { state } = setup()
    await ready()
    fireEvent.click(
      row('global', 'Default').querySelector('[data-field="name"]'),
    )
    const field = await waitFor(() => {
      const el = document.querySelector('[data-field-input="name"]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(field, { target: { value: 'Exploring' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.focusOut(field)
    await waitFor(() => expect(names('global')).toContain('Exploring'))
    expect(requests.at(-1)).toEqual({
      url: '/api/campaign/layouts/l1',
      method: 'PUT',
      body: { name: 'Exploring' },
    })
    expect(state.campaignLayout.value.name).toBe('Exploring')
  })

  test("a list's last row saves what is open as a new layout there, and it opens", async () => {
    const { state } = setup()
    await ready()
    const field = document.querySelector(
      '[data-item-table="session"] [data-add-field]',
    )
    fireEvent.input(field, { target: { value: 'Ambush' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(state.campaignLayout.value?.id).toBe('l3'))
    const post = requests.find((r) => r.method === 'POST')
    expect(post.body).toMatchObject({ name: 'Ambush', global: false })
    expect(post.body.layout.columns.map((c) => c.target.path)).toEqual([
      'world.md',
    ])
    await waitFor(() => expect(names('session')).toEqual(['Combat', 'Ambush']))
  })

  test('Close Every Panel is in the menu, and empties the workspace', async () => {
    const { state, view } = setup()
    await ready()
    expect(view.queryByRole('button', { name: /Close Every Panel$/ })).toBe(
      null,
    )
    fireEvent.click(document.querySelector('[data-layouts-menu]'))
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Close Every Panel$/,
      }),
    )
    expect(state.columns.value).toEqual([])
  })

  test('deleting the open layout asks, then loads the next', async () => {
    const { state, view } = setup()
    await ready()
    fireEvent.click(row('global', 'Default').querySelector('[data-delete]'))
    await view.findByText(/It is open, so the next layout loads/)
    fireEvent.click(view.getAllByRole('button', { name: 'Delete' }).at(-1))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toEqual([
        'document:npcs/iga.md',
      ]),
    )
    expect(state.campaignLayout.value.id).toBe('l2')
  })

  test('the last layout left has no trash', async () => {
    layouts = [{ id: 'l1', name: 'Default', global: true }]
    setup()
    await waitFor(() => expect(names('global')).toEqual(['Default']))
    expect(document.querySelector('[data-delete]')).toBe(null)
  })

  test('the lock button beside the trash locks a layout and unlocks it', async () => {
    const { state, view } = setup()
    await ready()
    const lock = () => row('global', 'Default').querySelector('[data-lock]')
    expect(lock().getAttribute('aria-pressed')).toBe('false')
    // It sits just left of the trash.
    expect(lock().nextElementSibling?.hasAttribute('data-delete')).toBe(true)
    fireEvent.click(lock())
    await waitFor(() =>
      expect(lock().getAttribute('aria-pressed')).toBe('true'),
    )
    expect(requests.at(-1)).toMatchObject({
      url: '/api/campaign/layouts/l1',
      method: 'PUT',
      body: { locked: true },
    })
    // Default is open, so its lock applies at once.
    expect(state.isLocked()).toBe(true)
    state.closeColumn('document:world.md')
    expect(state.columns.value).toHaveLength(1)
    fireEvent.click(lock())
    await waitFor(() =>
      expect(lock().getAttribute('aria-pressed')).toBe('false'),
    )
    expect(requests.at(-1).body).toEqual({ locked: false })
    expect(state.isLocked()).toBe(false)
    expect(view.container.querySelector('[data-layouts-panel]')).toBeTruthy()
  })

  test('Close Every Panel leaves a locked layout as it is; loading another still works', async () => {
    layouts[0] = { ...layouts[0], locked: true }
    const { state } = setup()
    await ready()
    fireEvent.click(document.querySelector('[data-layouts-menu]'))
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Close Every Panel/,
      }),
    )
    expect(state.columns.value.map((c) => c.id)).toEqual(['document:world.md'])
    expect(state.latestNotification().message).toMatch(/locked/)
    fireEvent.click(row('session', 'Combat'))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toEqual([
        'document:npcs/iga.md',
      ]),
    )
    expect(state.isLocked()).toBe(false)
  })

  test('a locked layout restores as saved and keeps what it holds', async () => {
    layouts[1] = { ...layouts[1], locked: true }
    const { state, session } = setup()
    await ready()
    fireEvent.click(row('session', 'Combat'))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toEqual([
        'document:npcs/iga.md',
      ]),
    )
    expect(state.isLocked()).toBe(true)
    await session.restore()
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:npcs/iga.md',
    ])
    const saves = requests.filter(
      (r) => r.url === '/api/campaign/layout' && r.method === 'PUT',
    ).length
    await session.save()
    expect(
      requests.filter(
        (r) => r.url === '/api/campaign/layout' && r.method === 'PUT',
      ),
    ).toHaveLength(saves)
  })

  test('a column header keeps the height of its small buttons when the lock hides them', () => {
    // One small control (34px), 4px padding above and below, a 1px border.
    expect(headerMinHeight(currentTheme.value)).toBe(
      'calc(34px + 2 * 4px + 1px)',
    )
  })

  test('a locked layout hides the controls it refuses; the footer shows the lock', async () => {
    const app = createWorkspace()
    app.state.documents.value = DOCS
    app.state.openColumn({ kind: 'document', path: 'world.md' })
    app.state.openFloating({ kind: 'document', path: 'npcs/iga.md' })
    app.state.campaignLayout.value = { id: 'l1', name: 'Default', global: true }
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    // Floating panels draw outside the shell, so the whole page is searched.
    const controls = () =>
      document.querySelectorAll(
        '[data-float-button], [data-split-button], [data-close-button], [data-dock-button]',
      ).length
    expect(controls()).toBe(4)
    app.state.campaignLayout.value = {
      ...app.state.campaignLayout.value,
      locked: true,
    }
    await waitFor(() => expect(controls()).toBe(0))
    expect(
      view.container
        .querySelector('[data-column-handle]')
        .getAttribute('draggable'),
    ).toBe('false')
    expect(
      view.container
        .querySelector('[data-layout-button]')
        .hasAttribute('data-locked'),
    ).toBe(true)
    // The floating panel still has its move handle.
    expect(document.querySelector('[data-floating-handle]')).toBeTruthy()
  })
})
