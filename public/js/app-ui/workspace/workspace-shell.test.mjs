import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { filterDocuments } from './file-browser.mjs'
import { contextMenu } from './context-menu.mjs'
import { getColumnView, registerColumnView } from './column-views.mjs'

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

  test('clicking the campaign name opens the Campaigns modal and leaves the columns', async () => {
    const app = createWorkspace()
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    fireEvent.click(await view.findByText('Iga'))
    await view.findByText(/A guard\./)
    fireEvent.click(view.getByText('Shadow of Ashes'))
    await waitFor(() =>
      expect(app.registry.open.value.map((panel) => panel.id)).toEqual([
        'campaigns',
      ]),
    )
    view.getByRole('dialog', { name: 'Campaigns' })
    view.getByText('1 column open')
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
    fireEvent.click([...handle(id).querySelectorAll('button')].at(-1))
    expect(scroll).not.toHaveBeenCalled()
  })

  test('right-clicking the open space offers Close all, which closes every column', async () => {
    const { app } = await setup()
    const space = document.querySelector('[data-open-space]')
    fireEvent.contextMenu(space)
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(['Close All'])
    items[0].run()
    contextMenu.value = null
    await waitFor(() => expect(app.state.columns.value).toEqual([]))
    expect(document.querySelectorAll('[data-column]')).toHaveLength(0)
  })

  test('right-clicking a column offers Close panel, which closes only it', async () => {
    const { app } = await setup()
    fireEvent.contextMenu(handle('document:npcs/iga.md'))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(['Close Panel'])
    items[0].run()
    contextMenu.value = null
    await waitFor(() => expect(ids(app)).not.toContain('document:npcs/iga.md'))
    expect(ids(app)).toHaveLength(2)
  })

  test('closing a column leaves the columns after it mounted, so they keep their scroll', async () => {
    const { app } = await setup()
    const keep = 'document:npcs/keep.md'
    const iga = 'document:npcs/iga.md'
    const before = { keep: frame(keep), iga: frame(iga) }
    // A remounted column would be a new element, with its scroll back at 0.
    before.keep.dataset.scrolled = 'yes'
    app.state.closeColumn('document:getting-started.md')
    await waitFor(() =>
      expect(document.querySelectorAll('[data-column-handle]')).toHaveLength(2),
    )
    expect(frame(keep)).toBe(before.keep)
    expect(frame(iga)).toBe(before.iga)
    expect(frame(keep).dataset.scrolled).toBe('yes')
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

describe('split rows', () => {
  // Stand in for the documents module's save status, so the header shows one.
  const DocumentView = getColumnView('document')
  beforeEach(() =>
    registerColumnView('document', DocumentView, {
      status: () => html`<span data-save-status="saved"></span>`,
    }),
  )
  afterEach(() => registerColumnView('document', DocumentView))

  async function setup() {
    const app = createWorkspace()
    const view = render(html`<${WorkspaceShell} ...${app} />`)
    await view.findByText('Shadow of Ashes')
    app.state.openColumn(
      { kind: 'document', path: 'getting-started.md' },
      { title: 'Getting Started', width: 500 },
    )
    app.state.openColumn(
      { kind: 'document', path: 'npcs/iga.md' },
      { placement: 'beside', title: 'Iga', width: 400 },
    )
    await waitFor(() =>
      expect(document.querySelectorAll('[data-column]')).toHaveLength(2),
    )
    return { app, view }
  }
  const frame = (id) => document.querySelector(`[data-column="${id}"]`)
  const splitButton = (id) => frame(id)?.querySelector('[data-split-button]')
  const FIRST = 'document:getting-started.md'
  const IGA = 'document:npcs/iga.md'

  test('the save status sits left of the title and the split button left of Close; it splits the column and hides on a split column', async () => {
    const { app } = await setup()
    await waitFor(() =>
      expect(frame(FIRST).querySelector('[data-save-status]')).toBeTruthy(),
    )
    const header = frame(FIRST).querySelector('header')
    const status = header.querySelector('[data-save-status]')
    const split = splitButton(FIRST)
    const close = [...header.querySelectorAll('button')].at(-1)
    expect(close).not.toBe(split)
    const follows = (a, b) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    // The status sits left of the title; the split button right of it.
    const title = header.querySelector('h2')
    expect(follows(status, title)).toBe(true)
    expect(follows(title, split)).toBe(true)
    expect(follows(split, close)).toBe(true)
    expect(split.getAttribute('aria-label')).toBe('Split into two rows')
    // The float button sits left of the split button.
    const float = header.querySelector('[data-float-button]')
    expect(follows(title, float)).toBe(true)
    expect(follows(float, split)).toBe(true)

    fireEvent.click(split)
    await waitFor(() =>
      expect(
        document.querySelector(`[data-empty-row="${FIRST}"]`),
      ).toBeTruthy(),
    )
    expect(app.state.columns.value[0]).toMatchObject({ split: true })
    // Two rows, even with the bottom empty: no split button.
    expect(splitButton(FIRST)).toBeNull()
    expect(splitButton(IGA)).toBeTruthy()
  })

  test('the empty row has a header, and its Close lets the top panel fill the column', async () => {
    const { app } = await setup()
    fireEvent.click(splitButton(FIRST))
    const empty = await waitFor(() => {
      const el = document.querySelector(`[data-empty-row="${FIRST}"]`)
      expect(el).toBeTruthy()
      return el
    })
    const header = empty.querySelector('header')
    expect(header.textContent).toContain('Empty Row')
    fireEvent.click(header.querySelector('[data-empty-row-close]'))
    await waitFor(() =>
      expect(document.querySelector('[data-empty-row]')).toBeNull(),
    )
    expect(app.state.columns.value[0]).not.toHaveProperty('split')
    expect(app.state.columns.value.map((c) => c.id)).toEqual([FIRST, IGA])
    expect(splitButton(FIRST)).toBeTruthy()
  })

  test('the next panel opened fills the empty row, and the split button goes away while both rows are filled', async () => {
    const { app, view } = await setup()
    fireEvent.click(splitButton(FIRST))
    await waitFor(() =>
      expect(document.querySelector('[data-empty-row]')).toBeTruthy(),
    )
    app.state.openColumn(
      { kind: 'document', path: 'notes.md' },
      { placement: 'beside', title: 'Notes' },
    )
    await waitFor(() =>
      expect(document.querySelector('[data-empty-row]')).toBeNull(),
    )
    const stack = document.querySelector(`[data-column-stack="${FIRST}"]`)
    expect(
      [...stack.querySelectorAll('[data-column]')].map((el) => [
        el.getAttribute('data-column'),
        el.getAttribute('data-row'),
      ]),
    ).toEqual([
      [FIRST, 'top'],
      ['document:notes.md', 'bottom'],
    ])
    expect(splitButton(FIRST)).toBeNull()
    expect(splitButton('document:notes.md')).toBeNull()
    expect(splitButton(IGA)).toBeTruthy()
    view.getByText('2 columns open')
  })

  test('a document or a panel dropped on the empty row fills it', async () => {
    const { app, view } = await setup()
    fireEvent.click(splitButton(IGA))
    const empty = await waitFor(() => {
      const el = document.querySelector(`[data-empty-row="${IGA}"]`)
      expect(el).toBeTruthy()
      return el
    })
    // The file browser's row, not the column's title bar.
    const row = await waitFor(() => {
      const el = Array.from(
        document.querySelectorAll('[draggable="true"]'),
      ).find(
        (el) =>
          !el.hasAttribute('data-column-handle') &&
          el.textContent.includes('Getting Started'),
      )
      expect(el).toBeTruthy()
      return el
    })
    dragDocument(row, empty)
    await waitFor(() =>
      expect(app.state.columns.value.map((c) => [c.id, c.row ?? null])).toEqual(
        [
          [IGA, null],
          [FIRST, 'bottom'],
        ],
      ),
    )

    // Moving the bottom panel out empties the row again; a panel dropped on
    // it by its title bar moves back in.
    app.state.moveColumn(FIRST, 0)
    app.state.splitColumn(IGA)
    const again = await waitFor(() => {
      const el = document.querySelector(`[data-empty-row="${IGA}"]`)
      expect(el).toBeTruthy()
      return el
    })
    const dataTransfer = fakeTransfer()
    const handle = document.querySelector(`[data-column-handle="${FIRST}"]`)
    fireEvent.dragStart(handle, { dataTransfer })
    fireEvent.dragOver(again, { dataTransfer })
    expect(again.hasAttribute('data-drop-over')).toBe(true)
    fireEvent.drop(again, { dataTransfer })
    fireEvent.dragEnd(handle, { dataTransfer })
    await waitFor(() =>
      expect(app.state.columns.value.map((c) => [c.id, c.row ?? null])).toEqual(
        [
          [IGA, null],
          [FIRST, 'bottom'],
        ],
      ),
    )
  })

  test('dragging the row divider sets the row heights', async () => {
    const { app } = await setup()
    fireEvent.click(splitButton(FIRST))
    const divider = await waitFor(() => {
      const el = document.querySelector(`[data-row-divider="${FIRST}"]`)
      expect(el).toBeTruthy()
      return el
    })
    divider.parentElement.getBoundingClientRect = () => ({
      top: 100,
      height: 1000,
      left: 0,
      width: 500,
    })
    fireEvent.pointerDown(divider, { clientY: 600 })
    window.dispatchEvent(
      Object.assign(new Event('pointermove'), { clientY: 400 }),
    )
    window.dispatchEvent(new Event('pointerup'))
    expect(app.state.columns.value[0].rowHeight).toBe(0.3)
    await waitFor(() =>
      expect(frame(FIRST).style.flex).toMatch(/^0\.3 1 0(px)?/),
    )
    // Released: further moves change nothing.
    window.dispatchEvent(
      Object.assign(new Event('pointermove'), { clientY: 800 }),
    )
    expect(app.state.columns.value[0].rowHeight).toBe(0.3)
  })

  test('Float takes a panel out of the columns into a fixed-size floating panel, and Dock puts it back where a new panel goes', async () => {
    const { app } = await setup()
    // A split first column: docking fills its empty row.
    fireEvent.click(splitButton(FIRST))
    fireEvent.click(frame(IGA).querySelector('[data-float-button]'))
    const floating = await waitFor(() => {
      const el = document.querySelector(`[data-floating-column="${IGA}"]`)
      expect(el).toBeTruthy()
      return el
    })
    expect(frame(IGA)).toBeNull()
    expect(floating.style.width).toBe('560px')
    expect(floating.style.height).toBe('420px')
    expect(floating.style.position).toBe('fixed')
    const header = floating.querySelector('header')
    expect(header.querySelector('h2').textContent).toBe('Iga')
    // Status, title, Dock, then Close.
    const buttons = [...header.querySelectorAll('button')]
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Dock',
      'Close',
    ])
    expect(header.querySelector('[data-save-status]')).toBeTruthy()
    expect(header.querySelector('[data-split-button]')).toBeNull()
    await waitFor(() => expect(floating.textContent).toContain('A guard.'))

    fireEvent.click(header.querySelector('[data-dock-button]'))
    await waitFor(() => expect(frame(IGA)).toBeTruthy())
    expect(document.querySelector('[data-floating-column]')).toBeNull()
    expect(frame(IGA).dataset.row).toBe('bottom')
    expect(app.state.floating.value).toEqual([])
  })

  test('dragging a floating panel header moves it; Close closes it', async () => {
    const { app } = await setup()
    app.state.openFloating(
      { kind: 'document', path: 'npcs/iga.md' },
      { title: 'Iga' },
    )
    app.state.closeColumn(IGA)
    app.state.openFloating(
      { kind: 'document', path: 'npcs/iga.md' },
      { title: 'Iga' },
    )
    const floating = await waitFor(() => {
      const el = document.querySelector(`[data-floating-column="${IGA}"]`)
      expect(el).toBeTruthy()
      return el
    })
    const left = parseFloat(floating.style.left)
    const top = parseFloat(floating.style.top)
    fireEvent.pointerDown(floating.querySelector('[data-floating-handle]'), {
      button: 0,
      clientX: 200,
      clientY: 150,
    })
    window.dispatchEvent(
      Object.assign(new Event('pointermove'), { clientX: 260, clientY: 190 }),
    )
    window.dispatchEvent(new Event('pointerup'))
    await waitFor(() => expect(parseFloat(floating.style.left)).toBe(left + 60))
    expect(parseFloat(floating.style.top)).toBe(top + 40)
    // The state keeps where it was left, so the layout saves it.
    expect(app.state.floating.value[0].position).toEqual({
      left: left + 60,
      top: top + 40,
    })
    fireEvent.click(floating.querySelector('button[aria-label="Close"]'))
    await waitFor(() =>
      expect(document.querySelector('[data-floating-column]')).toBeNull(),
    )
    expect(app.state.floating.value).toEqual([])
  })
})
