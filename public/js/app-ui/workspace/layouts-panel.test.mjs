import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { LayoutsPanel } from './layouts-panel.mjs'
import { createSessionStore } from './session-store.mjs'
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
    />`,
  )
  return { ...app, session, view }
}

const leaves = () =>
  [...document.querySelectorAll('[data-layouts-panel] *')]
    .filter((el) => el.children.length === 0)
    .map((el) => el.textContent)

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

  test('lists the layouts, marking the open one and those for this session only', async () => {
    setup()
    await waitFor(() => expect(leaves()).toContain('Default (current)'))
    expect(leaves()).toContain('Combat · this session')
  })

  test('Load swaps the open panels for the layout without reloading', async () => {
    const { state, view } = setup()
    await view.findByText('Combat · this session')
    const buttons = view.getAllByRole('button', { name: 'Load this layout' })
    fireEvent.click(buttons[0])
    fireEvent.click(buttons[1])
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

  test('the switch at the top ties the open layout to this session', async () => {
    const { state, view } = setup()
    await view.findByText('Default (current)')
    fireEvent.click(view.getByLabelText('Default: this session only'))
    await waitFor(() =>
      expect(requests.at(-1)).toEqual({
        url: '/api/campaign/layouts/l1',
        method: 'PUT',
        body: { global: false },
      }),
    )
    await waitFor(() => expect(state.campaignLayout.value.global).toBe(false))
  })

  test('a new layout saves what is open and becomes current', async () => {
    const { state, view } = setup()
    fireEvent.click(
      await view.findByRole('button', {
        name: 'Save what is open as a new layout',
      }),
    )
    const form = await waitFor(() => {
      const forms = document.querySelectorAll('[data-layout-form]')
      expect(forms).toHaveLength(3)
      return forms[2]
    })
    fireEvent.input(within(form).getByLabelText('Name'), {
      target: { value: 'Prep' },
    })
    fireEvent.click(
      await waitFor(() =>
        within(form).getByRole('button', { name: /Create$/ }),
      ),
    )
    await waitFor(() => expect(state.campaignLayout.value?.id).toBe('l3'))
    const post = requests.find((r) => r.method === 'POST')
    expect(post.body.name).toBe('Prep')
    expect(post.body.global).toBe(true)
    expect(post.body.layout.columns.map((c) => c.target.path)).toEqual([
      'world.md',
    ])
  })

  test('Close every panel empties the workspace', async () => {
    const { state, view } = setup()
    fireEvent.click(
      await view.findByRole('button', { name: /Close every panel$/ }),
    )
    expect(state.columns.value).toEqual([])
  })

  test('deleting the open layout asks, then loads the next', async () => {
    const { state, view } = setup()
    fireEvent.click(await view.findByText('Default (current)'))
    const form = document.querySelector('[data-layout-form="l1"]')
    fireEvent.click(
      await waitFor(() =>
        within(form).getByRole('button', { name: /Delete$/ }),
      ),
    )
    await view.findByText(/It is open, so the next layout loads/)
    fireEvent.click(view.getAllByRole('button', { name: 'Delete' }).at(-1))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toEqual([
        'document:npcs/iga.md',
      ]),
    )
    expect(state.campaignLayout.value.id).toBe('l2')
  })
})
