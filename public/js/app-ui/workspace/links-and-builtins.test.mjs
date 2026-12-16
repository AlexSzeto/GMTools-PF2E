import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import {
  clampToViewport,
  hideContextMenu,
  menuOrigin,
} from './context-menu.mjs'
import { createLinkActions } from './link-actions.mjs'
import { createPanelRegistry } from './panel-registry.mjs'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

const DOCS = [
  { path: 'world.md', label: 'The World' },
  { path: 'npcs/iga.md', label: 'Iga' },
]

function respond(body, status = 200) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return Promise.resolve(new Response(text, { status }))
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn((url) => {
      const u = new URL(url, 'http://localhost')
      switch (u.pathname) {
        case '/api/campaign':
          return respond({
            id: 'soa',
            name: 'Shadow of Ashes',
            description: '',
          })
        case '/api/campaign/documents':
          return respond(DOCS)
        case '/api/campaign/documents/content':
          return respond('# Text\n\nSome words here.')
        case '/api/campaign/documents/info':
          return respond({
            path: u.searchParams.get('path'),
            label: 'Iga',
            size: 2048,
            modified: '2026-12-01T10:00:00.000Z',
          })
        case '/api/campaign/location':
          return respond({
            id: 'soa',
            campaignsRoot: '/data/campaigns',
            folder: '/data/campaigns/soa',
          })
      }
      return respond({ error: 'unexpected' }, 500)
    }),
  )
})

afterEach(() => {
  hideContextMenu()
  cleanup()
  vi.unstubAllGlobals()
})

describe('link model', () => {
  test('viewing a target opens it beside by default, titled by its label', () => {
    const state = createWorkspaceState()
    state.documents.value = DOCS
    const links = createLinkActions({
      state,
      registry: createPanelRegistry({ state }),
    })
    links.viewTarget({ kind: 'document', path: 'npcs/iga.md' })
    expect(state.columns.value[0]).toMatchObject({
      title: 'Iga',
      role: 'document',
    })
  })

  test('a registered viewer replaces the default', () => {
    const state = createWorkspaceState()
    const links = createLinkActions({
      state,
      registry: createPanelRegistry({ state }),
    })
    const viewer = vi.fn()
    links.registerViewer('image', viewer)
    links.viewTarget({ kind: 'image', path: 'a.jpg' }, { placement: 'beside' })
    expect(viewer).toHaveBeenCalledWith(
      { kind: 'image', path: 'a.jpg' },
      { placement: 'beside', title: undefined },
      expect.objectContaining({ state }),
    )
    expect(state.columns.value).toEqual([])
  })

  test('actions are listed per kind, replace by id and run bound to the target', () => {
    const state = createWorkspaceState()
    const links = createLinkActions({
      state,
      registry: createPanelRegistry({ state }),
    })
    const run = vi.fn()
    links.registerLinkAction('document', {
      id: 'a',
      label: 'First',
      run: () => {},
    })
    links.registerLinkAction('document', { id: 'a', label: 'Again', run })
    const [action] = links.getLinkActions({ kind: 'document', path: 'x.md' })
    expect(action.label).toBe('Again')
    action.run()
    expect(run).toHaveBeenCalledWith(
      { kind: 'document', path: 'x.md' },
      expect.objectContaining({ state }),
    )
    expect(links.getLinkActions({ kind: 'image', path: 'x' })).toEqual([])
  })

  test('an action with when is listed only for the targets it accepts', () => {
    const state = createWorkspaceState()
    const links = createLinkActions({
      state,
      registry: createPanelRegistry({ state }),
    })
    links.registerLinkAction('rules', {
      id: 'make-card',
      label: 'Make a card',
      when: (target) => target.path.startsWith('creature/'),
      run: () => {},
    })
    const ids = (path) =>
      links.getLinkActions({ kind: 'rules', path }).map((action) => action.id)
    expect(ids('creature/goblin-warrior')).toEqual(['make-card'])
    expect(ids('spell/fireball')).toEqual([])
  })

  test('clampToViewport keeps the menu on screen', () => {
    const viewport = { width: 800, height: 600 }
    const size = { width: 200, height: 100 }
    expect(clampToViewport({ x: 100, y: 100 }, size, viewport)).toEqual({
      x: 100,
      y: 100,
    })
    expect(clampToViewport({ x: 750, y: 580 }, size, viewport)).toEqual({
      x: 596,
      y: 496,
    })
  })

  test('menuOrigin opens a right-aligned menu to the left of x', () => {
    const size = { width: 180, height: 120 }
    expect(menuOrigin({ x: 500, y: 40, align: 'right' }, size)).toEqual({
      x: 320,
      y: 40,
    })
    expect(menuOrigin({ x: 500, y: 40, align: 'left' }, size)).toEqual({
      x: 500,
      y: 40,
    })
    expect(menuOrigin({ x: 500, y: 40 }, size)).toEqual({ x: 500, y: 40 })
  })
})

describe('workspace links and built-in panels', () => {
  async function shell() {
    const app = createWorkspace()
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    await view.findByText('Iga')
    return { ...app, view }
  }

  test('right-clicking a file lists its actions; Open beside adds a resource column', async () => {
    const { state, view } = await shell()
    fireEvent.click(view.getByText('The World'))
    fireEvent.contextMenu(view.getByText('Iga'), { clientX: 30, clientY: 40 })
    const menu = await view.findByRole('menu')
    fireEvent.click(within(menu).getByText('Open beside'))
    expect(view.queryByRole('menu')).toBe(null)
    expect(state.columns.value.map((c) => [c.title, c.role])).toEqual([
      ['The World', 'document'],
      ['Iga', 'resource'],
    ])
  })

  test('Details opens a floating panel with the file facts', async () => {
    const { view } = await shell()
    fireEvent.contextMenu(view.getByText('Iga'))
    fireEvent.click(within(await view.findByRole('menu')).getByText('Details'))
    await view.findByText('Details: Iga')
    await view.findByText('docs/npcs/iga.md')
    view.getByText('2KB', { exact: false })
  })

  test('Escape closes the context menu but leaves the full-sized panel open', async () => {
    const { view } = await shell()
    fireEvent.click(view.getByText('Settings'))
    await view.findByText('/data/campaigns/soa')
    fireEvent.contextMenu(view.getByText('Iga'))
    await view.findByRole('menu')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(view.queryByRole('menu')).toBe(null))
    view.getByText('/data/campaigns/soa')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(view.queryByText('/data/campaigns/soa')).toBe(null),
    )
  })

  test('the Shortcuts panel lists the shortcuts', async () => {
    const { view } = await shell()
    fireEvent.click(view.getByText('Shortcuts'))
    await view.findByText(
      'Close the context menu, or else the full-sized panel',
    )
  })
})
