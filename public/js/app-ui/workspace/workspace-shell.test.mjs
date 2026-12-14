import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { filterDocuments } from './file-browser.mjs'
import { contextMenu } from './context-menu.mjs'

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

  test('clicking documents in the file browser opens each in a new column', async () => {
    const app = createWorkspace()
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    fireEvent.click(await view.findByText('Getting Started'))
    await view.findByText(/One two three\./)
    fireEvent.click(view.getAllByText('Iga')[0])
    await view.findByText(/A guard\./)
    expect(app.state.columns.value.map((c) => [c.id, c.role])).toEqual([
      ['document:getting-started.md', 'document'],
      ['document:npcs/iga.md', 'resource'],
    ])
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

// A stand-in for the browser's DataTransfer, which happy-dom lacks.
function fakeTransfer() {
  const data = new Map()
  return {
    data,
    get types() {
      return [...data.keys()]
    },
    setData: (type, value) => data.set(type, value),
    getData: (type) => data.get(type) ?? '',
    effectAllowed: 'none',
    dropEffect: 'none',
  }
}

function dragDocument(row, target) {
  const dataTransfer = fakeTransfer()
  fireEvent.dragStart(row, { dataTransfer })
  fireEvent.dragOver(target, { dataTransfer })
  fireEvent.drop(target, { dataTransfer })
  return dataTransfer
}

describe('dragging documents into the workspace', () => {
  async function setup() {
    const app = createWorkspace({ builtins: false })
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    const row = (label) =>
      Array.from(document.querySelectorAll('[draggable="true"]')).find((el) =>
        el.textContent.includes(label),
      )
    await waitFor(() => expect(row('Iga')).toBeTruthy())
    return { app, view, row }
  }

  test('a file browser row carries the document', async () => {
    const { row } = await setup()
    const dataTransfer = fakeTransfer()
    fireEvent.dragStart(row('Iga'), { dataTransfer })
    expect(
      JSON.parse(dataTransfer.data.get('application/x-gmtools-document')),
    ).toEqual({ path: 'npcs/iga.md', label: 'Iga' })
  })

  test('dropping on the empty workspace opens the document', async () => {
    const { app, row } = await setup()
    dragDocument(row('Iga'), document.querySelector('[data-open-space]'))
    expect(app.state.columns.value.map((c) => c.id)).toEqual([
      'document:npcs/iga.md',
    ])
  })

  test('dropping on open space opens a new column, and on a column replaces it', async () => {
    const { app, view, row } = await setup()
    fireEvent.click(row('Getting Started'))
    await view.findByText(/One two three\./)
    dragDocument(row('Iga'), document.querySelector('[data-open-space]'))
    expect(app.state.columns.value.map((c) => c.id)).toEqual([
      'document:getting-started.md',
      'document:npcs/iga.md',
    ])
    await view.findByText(/A guard\./)
    dragDocument(
      row('Getting Started'),
      document.querySelector('[data-column="document:npcs/iga.md"]'),
    )
    expect(app.state.columns.value.map((c) => c.id)).toEqual([
      'document:getting-started.md',
    ])
    dragDocument(
      row('Iga'),
      document.querySelector('[data-column="document:getting-started.md"]'),
    )
    expect(app.state.columns.value).toMatchObject([
      { id: 'document:npcs/iga.md', role: 'document' },
    ])
  })

  test('dropping on a divider opens the document at that place', async () => {
    const { app, view, row } = await setup()
    fireEvent.click(row('Getting Started'))
    await view.findByText(/One two three\./)
    app.state.openColumn(
      { kind: 'document', path: 'npcs/keep.md' },
      { placement: 'beside', title: 'Keep' },
    )
    await waitFor(() =>
      expect(document.querySelector('[data-drop-index="1"]')).toBeTruthy(),
    )
    dragDocument(row('Iga'), document.querySelector('[data-drop-index="1"]'))
    expect(app.state.columns.value.map((c) => c.id)).toEqual([
      'document:getting-started.md',
      'document:npcs/iga.md',
      'document:npcs/keep.md',
    ])
  })

  test('a drag that carries no document is ignored', async () => {
    const { app } = await setup()
    const dataTransfer = fakeTransfer()
    dataTransfer.setData('text/plain', 'hello')
    fireEvent.drop(document.querySelector('[data-open-space]'), {
      dataTransfer,
    })
    expect(app.state.columns.value).toEqual([])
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

describe('dragging columns by their title bar', () => {
  async function setup() {
    const app = createWorkspace({ builtins: false })
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    await waitFor(() =>
      expect(document.querySelector('[draggable="true"]')).toBeTruthy(),
    )
    app.state.openColumn(
      { kind: 'document', path: 'getting-started.md' },
      { title: 'Getting Started', width: 300 },
    )
    app.state.openColumn(
      { kind: 'document', path: 'npcs/iga.md' },
      { placement: 'beside', title: 'Iga', width: 400 },
    )
    app.state.openColumn(
      { kind: 'document', path: 'npcs/keep.md' },
      { placement: 'beside', title: 'Keep', width: 500 },
    )
    await waitFor(() =>
      expect(document.querySelectorAll('[data-column-handle]')).toHaveLength(3),
    )
    return { app, view }
  }
  const handle = (id) => document.querySelector(`[data-column-handle="${id}"]`)
  const frame = (id) => document.querySelector(`[data-column="${id}"]`)
  const ids = (app) => app.state.columns.value.map((c) => c.id)

  test('the title bar carries the column', async () => {
    await setup()
    const dataTransfer = fakeTransfer()
    fireEvent.dragStart(handle('document:npcs/iga.md'), { dataTransfer })
    expect(dataTransfer.data.get('application/x-gmtools-column')).toBe(
      'document:npcs/iga.md',
    )
    fireEvent.dragEnd(handle('document:npcs/iga.md'), { dataTransfer })
  })

  test('the dragged column shows at half opacity until the drag ends', async () => {
    await setup()
    const dataTransfer = fakeTransfer()
    const id = 'document:npcs/iga.md'
    expect(frame(id).hasAttribute('data-dragging')).toBe(false)
    fireEvent.dragStart(handle(id), { dataTransfer })
    await waitFor(() =>
      expect(frame(id).hasAttribute('data-dragging')).toBe(true),
    )
    expect(frame('document:npcs/keep.md').hasAttribute('data-dragging')).toBe(
      false,
    )
    fireEvent.dragEnd(handle(id), { dataTransfer })
    await waitFor(() =>
      expect(frame(id).hasAttribute('data-dragging')).toBe(false),
    )
  })

  test('the drag picture is the whole column outline with rounded corners', async () => {
    await setup()
    const dataTransfer = fakeTransfer()
    let picture = null
    dataTransfer.setDragImage = (element) => {
      picture = {
        title: element.textContent,
        id: element.getAttribute('data-column-drag-ghost'),
        border: element.style.border,
        radius: element.style.borderRadius,
        width: element.style.width,
        connected: element.isConnected,
      }
    }
    const id = 'document:npcs/iga.md'
    fireEvent.dragStart(handle(id), { dataTransfer })
    expect(picture).toMatchObject({ title: 'Iga', id, connected: true })
    expect(picture.border).toMatch(/^2px solid/)
    expect(picture.radius).not.toBe('')
    expect(picture.width).toBe('320px')
    fireEvent.dragEnd(handle(id), { dataTransfer })
    await waitFor(() =>
      expect(document.querySelector('[data-column-drag-ghost]')).toBeNull(),
    )
  })

  test('clicking a title bar scrolls its column into view, as little as needed', async () => {
    await setup()
    const id = 'document:npcs/keep.md'
    const scroll = vi.fn()
    frame(id).scrollIntoView = scroll
    fireEvent.click(handle(id).querySelector('h2'))
    expect(scroll).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    })
    // The close button closes; it does not scroll.
    scroll.mockClear()
    fireEvent.click(handle(id).querySelector('button'))
    expect(scroll).not.toHaveBeenCalled()
  })

  test('right-clicking the open space offers Close all, which closes every column', async () => {
    const { app } = await setup()
    const space = document.querySelector('[data-open-space]')
    fireEvent.contextMenu(space)
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(['Close all'])
    items[0].run()
    contextMenu.value = null
    await waitFor(() => expect(app.state.columns.value).toEqual([]))
    expect(document.querySelectorAll('[data-column]')).toHaveLength(0)
  })

  test('right-clicking a column offers Close panel, which closes only it', async () => {
    const { app } = await setup()
    fireEvent.contextMenu(handle('document:npcs/iga.md'))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(['Close panel'])
    items[0].run()
    contextMenu.value = null
    await waitFor(() => expect(ids(app)).not.toContain('document:npcs/iga.md'))
    expect(ids(app)).toHaveLength(2)
  })

  test('dropping a column on another swaps their places and widths', async () => {
    const { app } = await setup()
    dragDocument(
      handle('document:npcs/keep.md'),
      frame('document:getting-started.md'),
    )
    expect(app.state.columns.value).toMatchObject([
      { id: 'document:npcs/keep.md', width: 300 },
      { id: 'document:npcs/iga.md', width: 400 },
      { id: 'document:getting-started.md', width: 500 },
    ])
  })

  test('dropping a column on itself changes nothing', async () => {
    const { app } = await setup()
    dragDocument(handle('document:npcs/iga.md'), frame('document:npcs/iga.md'))
    expect(ids(app)).toEqual([
      'document:getting-started.md',
      'document:npcs/iga.md',
      'document:npcs/keep.md',
    ])
  })

  test('dropping a column on open space or a divider moves it there', async () => {
    const { app } = await setup()
    dragDocument(
      handle('document:getting-started.md'),
      document.querySelector('[data-open-space]'),
    )
    expect(ids(app)).toEqual([
      'document:npcs/iga.md',
      'document:npcs/keep.md',
      'document:getting-started.md',
    ])
    await waitFor(() =>
      expect(document.querySelector('[data-drop-index="1"]')).toBeTruthy(),
    )
    dragDocument(
      handle('document:getting-started.md'),
      document.querySelector('[data-drop-index="1"]'),
    )
    expect(app.state.columns.value).toMatchObject([
      { id: 'document:npcs/iga.md', role: 'document' },
      { id: 'document:getting-started.md', width: 300, role: 'resource' },
      { id: 'document:npcs/keep.md', role: 'resource' },
    ])
  })
})
