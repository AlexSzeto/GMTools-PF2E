import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { filterDocuments } from './file-browser.mjs'

const DOCS = [
  { path: 'getting-started.md', label: 'Getting Started' },
  { path: 'npcs/iga.md', label: 'Iga' },
]
const TEXT = {
  'getting-started.md': '# Getting Started\n\nOne two three.',
  'npcs/iga.md': '# Iga\n\nA guard.',
}

function respond(body, init = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return Promise.resolve(new Response(text, { status: 200, ...init }))
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign')
        return respond({
          id: 'soa',
          name: 'Shadow of Ashes',
          description: 'A campaign',
        })
      if (u.pathname === '/api/campaign/documents') return respond(DOCS)
      if (u.pathname === '/api/campaign/documents/content') {
        const path = u.searchParams.get('path')
        return TEXT[path]
          ? respond(TEXT[path])
          : respond({ error: 'Not found' }, { status: 404 })
      }
      return respond({ error: 'unexpected' }, { status: 500 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('workspace shell', () => {
  test('shows the campaign, lists documents and opens one with its word count', async () => {
    const app = createWorkspace()
    const { state } = app
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    await view.findByText('Shadow of Ashes')
    view.getByText('A campaign')
    fireEvent.click(await view.findByText('Iga'))
    await view.findByText(/A guard\./)
    await waitFor(() => view.getByText('3 words'))
    view.getByText('1 column open')
  })

  test('closing a column and clicking the campaign name empty the workspace', async () => {
    const app = createWorkspace()
    const { state } = app
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    fireEvent.click(await view.findByText('Iga'))
    await view.findByText(/A guard\./)
    state.openColumn(
      { kind: 'document', path: 'getting-started.md' },
      { placement: 'beside', title: 'Getting Started' },
    )
    await waitFor(() => view.getByText('2 columns open'))
    fireEvent.click(view.getByText('Shadow of Ashes'))
    await waitFor(() => view.getByText('0 columns open'))
    view.getByText('Open a document from the list on the left.')
  })

  test('opening an open document flashes its column', async () => {
    const app = createWorkspace()
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    fireEvent.click(await view.findByText('Iga'))
    const column = () =>
      document.querySelector('[data-column="document:npcs/iga.md"]')
    await waitFor(() => expect(column().dataset.flash).toBe('true'))
    await waitFor(() => expect(column().dataset.flash).toBe('false'), {
      timeout: 2000,
    })
    fireEvent.click(view.getAllByText('Iga')[0])
    await waitFor(() => expect(column().dataset.flash).toBe('true'))
    expect(app.state.columns.value).toHaveLength(1)
  })

  test('a missing document shows its error and a notification', async () => {
    const app = createWorkspace()
    const { state } = app
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    state.openColumn({ kind: 'document', path: 'gone.md' }, { title: 'Gone' })
    await waitFor(() =>
      expect(state.latestNotification()?.message).toBe(
        'Could not open Gone: Not found',
      ),
    )
  })

  test('menu entries render as buttons', async () => {
    const app = createWorkspace({ builtins: false })
    const { state } = app
    const onClick = vi.fn()
    state.registerMenuEntry({
      id: 'names',
      label: 'Name Generator',
      icon: 'user',
      onClick,
    })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    fireEvent.click(view.getByText('Name Generator'))
    expect(onClick).toHaveBeenCalled()
  })
})

describe('filterDocuments', () => {
  test('matches label or path, ignoring case', () => {
    expect(filterDocuments(DOCS, 'IGA').map((d) => d.path)).toEqual([
      'npcs/iga.md',
    ])
    expect(filterDocuments(DOCS, 'npcs/').map((d) => d.path)).toEqual([
      'npcs/iga.md',
    ])
    expect(filterDocuments(DOCS, '  ')).toBe(DOCS)
  })
})
