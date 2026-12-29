import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import {
  createDocumentSession,
  setDocumentHeading,
} from './document-session.mjs'
import { addDocument } from './new-document-panel.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  CARD_DRAG_TYPE,
  CARD_TARGET_DRAG_TYPE,
} from '../workspace/card-grid.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'Document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

const DOC = ['# Iga', '', 'A dwarf priest.', '', 'Lives in Uruzad.', ''].join(
  '\n',
)

let files
let puts

beforeEach(() => {
  files = { 'iga.md': DOC }
  puts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      if (u.pathname === '/api/campaign/documents/content') {
        if (init.method === 'PUT') {
          puts.push({ path, text: init.body })
          files[path] = init.body
          return Response.json({
            path,
            label: init.body.match(/^# (.+)$/m)?.[1] ?? path,
            size: init.body.length,
          })
        }
        if (!(path in files))
          return Response.json({ error: 'nope' }, { status: 404 })
        return new Response(files[path], { status: 200 })
      }
      if (u.pathname === '/api/campaign/documents' && init.method === 'POST') {
        const { title } = JSON.parse(init.body)
        const slug = title.toLowerCase().replace(/\s+/g, '-')
        const doc = {
          path: `${slug}.md`,
          label: title,
        }
        if (doc.path in files)
          return Response.json({ error: 'exists' }, { status: 409 })
        files[doc.path] = `# ${title}\n`
        return Response.json(doc, { status: 201 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(path = 'iga.md', title = 'Iga') {
  const app = createWorkspace({ extensions: [documentsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn({ kind: 'document', path }, { title })
  await view.findByText('A dwarf priest.')
  return { ...app, view }
}

describe('snippet editing', () => {
  test('double-clicking a snippet edits only that snippet and saves it', async () => {
    const { view } = await open()
    fireEvent.dblClick(view.getByText('A dwarf priest.'))
    const editor = view.getByLabelText('Snippet markdown')
    expect(editor.value).toBe('A dwarf priest.')
    fireEvent.input(editor, { target: { value: 'A dwarf priest of Torag.' } })
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(puts[0]).toEqual({
      path: 'iga.md',
      text: '# Iga\n\nA dwarf priest of Torag.\n\nLives in Uruzad.\n',
    })
    // The column header says so (the old "Saved" toast is gone).
    await waitFor(() =>
      expect(view.getByRole('status').getAttribute('aria-label')).toBe('Saved'),
    )
  })

  test('Escape finishes editing and keeps the change', async () => {
    const { view, registry } = await open()
    registry.openPanel('shortcuts')
    fireEvent.dblClick(view.getByText('Lives in Uruzad.'))
    const editor = view.getByLabelText('Snippet markdown')
    fireEvent.input(editor, {
      target: { value: 'Lives in the Five Kings Mountains.' },
    })
    fireEvent.keyDown(editor, { key: 'Escape' })
    expect(view.queryByLabelText('Snippet markdown')).toBe(null)
    view.getByText('Lives in the Five Kings Mountains.')
    // Escape went to the editor, not the panel host.
    expect(registry.open.value.map((p) => p.id)).toEqual(['shortcuts'])
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
  })

  test('Ctrl+Enter accepts the change and saves it at once', async () => {
    const { view } = await open()
    fireEvent.dblClick(view.getByText('Lives in Uruzad.'))
    const editor = view.getByLabelText('Snippet markdown')
    fireEvent.input(editor, { target: { value: 'Lives in Highhelm.' } })
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })
    expect(view.queryByLabelText('Snippet markdown')).toBe(null)
    view.getByText('Lives in Highhelm.')
    // Saved without waiting for the autosave delay.
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 300 })
    expect(puts[0].text).toBe(
      '# Iga\n\nA dwarf priest.\n\nLives in Highhelm.\n',
    )
  })

  test('Ctrl+Enter also accepts a new paragraph', async () => {
    const { view } = await open()
    fireEvent.click(view.getByRole('button', { name: 'add a paragraph' }))
    const editor = view.getByLabelText('New paragraph markdown')
    fireEvent.input(editor, { target: { value: 'Owes the party a favor.' } })
    fireEvent.keyDown(editor, { key: 'Enter', metaKey: true })
    expect(view.queryByLabelText('New paragraph markdown')).toBe(null)
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 300 })
    expect(puts[0].text).toContain('Owes the party a favor.')
  })

  test('clearing a snippet removes it', async () => {
    const { view } = await open()
    fireEvent.dblClick(view.getByText('A dwarf priest.'))
    const editor = view.getByLabelText('Snippet markdown')
    fireEvent.input(editor, { target: { value: '' } })
    fireEvent.blur(editor)
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(puts[0].text).toBe('# Iga\n\nLives in Uruzad.\n')
  })
})

describe('paragraph right-click menu', () => {
  const labels = () => contextMenu.value.items.map((item) => item.label)

  test('Edit opens the paragraph in place', async () => {
    const { view } = await open()
    fireEvent.contextMenu(view.getByText('A dwarf priest.'))
    expect(labels()).toEqual(['Edit', 'Delete'])
    act(() => contextMenu.value.items[0].run())
    const editor = await view.findByLabelText('Snippet markdown')
    expect(editor.value).toBe('A dwarf priest.')
  })

  test('Delete removes the paragraph and saves', async () => {
    const { view } = await open()
    fireEvent.contextMenu(view.getByText('A dwarf priest.'))
    act(() => contextMenu.value.items[1].run())
    await waitFor(() => expect(view.queryByText('A dwarf priest.')).toBe(null))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe('# Iga\n\nLives in Uruzad.\n')
  })

  test('a document link inside a paragraph keeps its own menu', async () => {
    files['iga.md'] = '# Iga\n\nSee [Keep](keep.md).\n'
    files['keep.md'] = '# Keep\n'
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.documents.value = [
      { path: 'iga.md', label: 'Iga' },
      { path: 'keep.md', label: 'Keep' },
    ]
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    // The link in the paragraph, not the sidebar's entry of the same name.
    const link = await waitFor(() => {
      const found = [
        ...view.container.querySelectorAll('[data-column] [data-snippet] *'),
      ].find((el) => el.textContent === 'Keep' && el.closest('[data-target]'))
      if (!found) throw new Error('no link yet')
      return found
    })
    fireEvent.contextMenu(link)
    expect(labels()).toContain('Open')
    expect(labels()).not.toContain('Delete')
  })
})

describe('checkboxes', () => {
  const TASKS = [
    '# Iga',
    '',
    'A dwarf priest.',
    '',
    '## Example Checkboxes',
    '',
    '- [ ] Find the mask maker',
    '- [x] Warn the reeve',
    '  - [ ] Bring the letter',
    '',
  ].join('\n')

  test('task items show as custom-ui checkboxes', async () => {
    files['iga.md'] = TASKS
    const { view } = await open()
    await view.findByText('Find the mask maker')
    const boxes = document.querySelectorAll(
      '[data-task-item] input[type="checkbox"]',
    )
    expect([...boxes].map((box) => box.checked)).toEqual([false, true, false])
    // The custom-ui box, not the plain disabled one.
    expect(document.querySelectorAll('.checkbox-visual')).toHaveLength(3)
    expect([...boxes].every((box) => !box.disabled)).toBe(true)
  })

  test('ticking a box in view mode changes that line and saves', async () => {
    files['iga.md'] = TASKS
    const { view } = await open()
    await view.findByText('Bring the letter')
    const boxes = () =>
      document.querySelectorAll('[data-task-item] input[type="checkbox"]')
    // Nested item first: the walker draws it before its parent.
    fireEvent.click(boxes()[2])
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(TASKS.replace('- [ ] Bring', '- [x] Bring'))
    await waitFor(() => expect(boxes()[2].checked).toBe(true))

    fireEvent.click(boxes()[1])
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].text).toBe(
      TASKS.replace('- [ ] Bring', '- [x] Bring').replace(
        '- [x] Warn',
        '- [ ] Warn',
      ),
    )
    // Still in view mode.
    expect(view.queryByLabelText('Snippet markdown')).toBe(null)
  })

  test("clicking an item's text ticks its box too", async () => {
    files['iga.md'] = TASKS
    const { view } = await open()
    fireEvent.click(await view.findByText('Find the mask maker'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(TASKS.replace('- [ ] Find', '- [x] Find'))
  })

  test('lines that start with a loosely written box are checkboxes too', async () => {
    const LOOSE = [
      '# Iga',
      '',
      'A dwarf priest.',
      '',
      '## Example Checkboxes',
      '[ ] This one is what is should be',
      '[] But the space in the box might be missing',
      '[  x   ] but just in case, this might happen as well...',
      '',
    ].join('\n')
    files['iga.md'] = LOOSE
    const { view } = await open()
    await view.findByText('But the space in the box might be missing')
    const boxes = () =>
      document.querySelectorAll('[data-task-item] input[type="checkbox"]')
    expect([...boxes()].map((box) => box.checked)).toEqual([false, false, true])
    fireEvent.click(boxes()[1])
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(LOOSE.replace('[] But', '[x] But'))
    fireEvent.click(boxes()[2])
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].text).toBe(
      LOOSE.replace('[] But', '[x] But').replace('[  x   ] but', '[ ] but'),
    )
  })
})

describe('adding a paragraph', () => {
  test('the slot under the last snippet adds a paragraph at the end', async () => {
    const { view } = await open()
    fireEvent.click(view.getByRole('button', { name: 'add a paragraph' }))
    const editor = view.getByLabelText('New paragraph markdown')
    expect(editor.value).toBe('')
    fireEvent.input(editor, { target: { value: 'Owes the party a favor.' } })
    fireEvent.keyDown(editor, { key: 'Escape' })
    expect(view.queryByLabelText('New paragraph markdown')).toBe(null)
    view.getByText('Owes the party a favor.')
    view.getByRole('button', { name: 'add a paragraph' })
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(puts[0].text).toBe(
      '# Iga\n\nA dwarf priest.\n\nLives in Uruzad.\n\nOwes the party a favor.\n',
    )
  })

  test('leaving the new paragraph empty changes nothing', async () => {
    const { view } = await open()
    fireEvent.click(view.getByRole('button', { name: 'add a paragraph' }))
    const editor = view.getByLabelText('New paragraph markdown')
    fireEvent.keyDown(editor, { key: 'Escape' })
    expect(view.queryByLabelText('New paragraph markdown')).toBe(null)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(puts.map((p) => p.text)).toEqual([])
  })
})

describe('whole-document editing', () => {
  test('Edit shows the markdown, Done editing shows it formatted, and the change saves', async () => {
    const { view } = await open()
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    expect(editor.value).toBe(DOC)
    fireEvent.input(editor, { target: { value: '# Iga\n\nRetired.\n' } })
    await chooseAction(view, /Done Editing$/)
    await view.findByText('Retired.')
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(files['iga.md']).toBe('# Iga\n\nRetired.\n')
  })

  test('a new top heading retitles the panel once it saves', async () => {
    const { state, view } = await open()
    state.documents.value = [{ path: 'iga.md', label: 'Iga' }]
    fireEvent.dblClick(view.getByText('Iga', { selector: 'h1' }))
    const editor = await view.findByLabelText('Snippet markdown')
    fireEvent.input(editor, { target: { value: '# Iga the Priest' } })
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    await waitFor(() =>
      expect(state.columns.value[0].title).toBe('Iga the Priest'),
    )
    expect(
      document.querySelector('[data-column-handle="document:iga.md"]')
        .textContent,
    ).toContain('Iga the Priest')
    expect(state.documents.value[0].label).toBe('Iga the Priest')
  })
})

describe('whole-document editing keys', () => {
  test('Ctrl+Enter in the editor does what Done editing does', async () => {
    const { view } = await open()
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })
    await waitFor(() =>
      expect(view.queryByLabelText('Document markdown')).toBe(null),
    )
  })
})

describe('setDocumentHeading', () => {
  test('replaces the first heading, after any front matter', () => {
    expect(setDocumentHeading('# Old\n\nText', 'New')).toBe('# New\n\nText')
    expect(
      setDocumentHeading(
        '---\ntype: character\n---\n# Iga\nText',
        'Iga the Bold',
      ),
    ).toBe('---\ntype: character\n---\n# Iga the Bold\nText')
  })

  test('adds a heading when the document has none', () => {
    expect(setDocumentHeading('Just text\n', 'Notes')).toBe(
      '# Notes\n\nJust text\n',
    )
    expect(setDocumentHeading('---\ntype: item\n---\nText', 'Ring')).toBe(
      '---\ntype: item\n---\n# Ring\n\nText',
    )
  })
})

describe('document session', () => {
  test('views of one document share one load and one text', async () => {
    const state = createWorkspaceState()
    const session = createDocumentSession({ state })
    state.columns.value = [
      {
        id: 'c',
        target: { kind: 'document', path: 'iga.md' },
        role: 'document',
      },
    ]
    await Promise.all([session.load('iga.md'), session.load('iga.md')])
    expect(fetch).toHaveBeenCalledTimes(1)
    session.update('iga.md', 'shared')
    expect(await session.load('iga.md')).toBe('shared')
    expect(session.storeFor('iga.md').value.text).toBe('shared')
    await session.flushAll()
  })

  test('saves once after a burst of edits', async () => {
    vi.useFakeTimers()
    const state = createWorkspaceState()
    state.columns.value = [
      {
        id: 'c',
        target: { kind: 'document', path: 'iga.md' },
        role: 'document',
      },
    ]
    const session = createDocumentSession({ state, delay: 1000 })
    await session.load('iga.md')
    session.update('iga.md', 'a')
    session.update('iga.md', 'ab')
    session.update('iga.md', 'abc')
    expect(session.isPending('iga.md')).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts).toEqual([{ path: 'iga.md', text: 'abc' }])
  })

  test('unchanged text is not saved, and flushAll saves pending edits', async () => {
    const state = createWorkspaceState()
    const session = createDocumentSession({ state, delay: 60_000 })
    state.columns.value = [
      {
        id: 'c',
        target: { kind: 'document', path: 'iga.md' },
        role: 'document',
      },
    ]
    await session.load('iga.md')
    await session.save('iga.md')
    expect(puts).toHaveLength(0)
    session.update('iga.md', 'changed')
    await session.flushAll()
    expect(puts).toEqual([{ path: 'iga.md', text: 'changed' }])
  })

  test('closing the last column saves its edits', async () => {
    const state = createWorkspaceState()
    const session = createDocumentSession({ state, delay: 60_000 })
    state.columns.value = [
      {
        id: 'c',
        target: { kind: 'document', path: 'iga.md' },
        role: 'document',
      },
    ]
    await session.load('iga.md')
    session.update('iga.md', 'closing')
    state.columns.value = []
    await waitFor(() =>
      expect(puts).toEqual([{ path: 'iga.md', text: 'closing' }]),
    )
  })
})

describe('new document', () => {
  test('creates the document, lists it and opens it', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    app.state.documents.value = [{ path: 'zed.md', label: 'Zed' }]
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    act(() => app.registry.openPanel('new-document'))
    fireEvent.input(await view.findByLabelText('Title'), {
      target: { value: 'Old Ruk' },
    })
    expect(view.queryByLabelText('Folder (optional)')).toBe(null)
    fireEvent.click(view.getByText('Create').closest('button'))
    await waitFor(() =>
      expect(app.state.columns.value.map((c) => c.target.path)).toEqual([
        'old-ruk.md',
      ]),
    )
    // A new document goes last, as the server orders it.
    expect(app.state.documents.value.map((d) => d.label)).toEqual([
      'Zed',
      'Old Ruk',
    ])
    expect(app.registry.open.value).toHaveLength(0)
  })

  test('opens as a modal with no Cancel, its Create button on the right', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    act(() => app.registry.openPanel('new-document'))
    const dialog = await view.findByRole('dialog', { name: 'New Document' })
    expect(
      dialog.querySelector('[data-modal-panel="new-document"]'),
    ).toBeTruthy()
    expect(app.state.floating.value).toHaveLength(0)
    const create = within(dialog).getByText('Create').closest('button')
    expect(getComputedStyle(create.parentElement).justifyContent).toBe(
      'flex-end',
    )
    expect(within(dialog).queryByText('Cancel')).toBe(null)
    // The action row stands apart by the title's margin.
    expect(create.closest('[data-modal-actions]').style.marginTop).toBe('16px')
  })

  test('shows the error when the document exists', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    act(() => app.registry.openPanel('new-document'))
    fireEvent.input(await view.findByLabelText('Title'), {
      target: { value: 'Iga' },
    })
    fireEvent.click(view.getByText('Create').closest('button'))
    await view.findByText('exists')
    expect(app.state.columns.value).toHaveLength(0)
  })

  test('addDocument puts a new document last and replaces a duplicate in place', () => {
    const state = createWorkspaceState()
    state.documents.value = [{ path: 'b.md', label: 'B' }]
    addDocument(state, { path: 'a.md', label: 'A' })
    addDocument(state, { path: 'b.md', label: 'B2' })
    expect(state.documents.value).toEqual([
      { path: 'b.md', label: 'B2', type: null, aliases: [] },
      { path: 'a.md', label: 'A', type: null, aliases: [] },
    ])
    // A changed type moves it last, into its new group's end.
    addDocument(state, { path: 'b.md', label: 'B2', type: 'item' })
    expect(state.documents.value.map((d) => d.path)).toEqual(['a.md', 'b.md'])
  })
})

describe('dropping an image or a track into a document', () => {
  // A stand-in for the browser's DataTransfer, which happy-dom lacks.
  function imageTransfer(image) {
    const data = new Map([
      ['application/x-gmtools-image', JSON.stringify(image)],
      ['text/plain', image.label],
    ])
    return {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
      dropEffect: 'none',
    }
  }
  const BOREL = { path: 'images/npc-borel.png', label: 'Borel' }
  // happy-dom's DragEvent does not bubble, so a plain bubbling event carries
  // the transfer, as a browser's drag event does.
  function drag(element, type, dataTransfer) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    act(() => {
      element.dispatchEvent(event)
    })
    return event
  }

  test('a paragraph takes the image just above it', async () => {
    const { view } = await open()
    const target = view.getByText('Lives in Uruzad.')
    const dataTransfer = imageTransfer(BOREL)
    drag(target, 'dragover', dataTransfer)
    await waitFor(() =>
      expect(
        target.closest('[data-snippet]').hasAttribute('data-drop-before'),
      ).toBe(true),
    )
    drag(target, 'drop', dataTransfer)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      [
        '# Iga',
        '',
        'A dwarf priest.',
        '',
        '![Borel](images/npc-borel.png)',
        '',
        'Lives in Uruzad.',
        '',
      ].join('\n'),
    )
    expect(view.container.querySelector('[data-drop-before]')).toBeNull()
  })

  test('the empty space under the last paragraph adds it at the end', async () => {
    const { view } = await open()
    const slot = view.container.querySelector('[data-add-snippet]')
    const dataTransfer = imageTransfer(BOREL)
    drag(slot, 'dragover', dataTransfer)
    await waitFor(() => expect(slot.hasAttribute('data-drop-over')).toBe(true))
    drag(slot, 'drop', dataTransfer)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(`${DOC}\n![Borel](images/npc-borel.png)\n`)
  })

  test('a track from the Audio panel goes in as an audio link', async () => {
    const { view } = await open()
    const target = view.getByText('Lives in Uruzad.')
    const data = new Map([
      [
        'application/x-gmtools-audio',
        JSON.stringify({ path: 'weather/rain.ogg', label: 'Rain' }),
      ],
      ['text/plain', '[Rain](audio:weather/rain.ogg)'],
    ])
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      dropEffect: 'none',
    }
    drag(target, 'dragover', dataTransfer)
    await waitFor(() =>
      expect(
        target.closest('[data-snippet]').hasAttribute('data-drop-before'),
      ).toBe(true),
    )
    drag(target, 'drop', dataTransfer)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      [
        '# Iga',
        '',
        'A dwarf priest.',
        '',
        '[Rain](audio:weather/rain.ogg)',
        '',
        'Lives in Uruzad.',
        '',
      ].join('\n'),
    )
  })

  test('other drags are left alone', async () => {
    const { view } = await open()
    const target = view.getByText('Lives in Uruzad.')
    const dataTransfer = imageTransfer(BOREL)
    dataTransfer.getData = () => ''
    Object.defineProperty(dataTransfer, 'types', { get: () => ['text/plain'] })
    drag(target, 'dragover', dataTransfer)
    drag(target, 'drop', dataTransfer)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(puts).toHaveLength(0)
  })
})

describe('dropping a homebrew or a rules entry into a document', () => {
  function transfer(entries, effectAllowed = 'copyMove') {
    const data = new Map(Object.entries(entries))
    return {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
      effectAllowed,
      dropEffect: 'none',
    }
  }
  const result = (target, title) =>
    transfer({
      [CARD_TARGET_DRAG_TYPE]: JSON.stringify({ ...target, title }),
    })
  function drag(element, type, dataTransfer) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    act(() => {
      element.dispatchEvent(event)
    })
    return event
  }

  test('a homebrew result dropped on a paragraph goes in just above it, as its link', async () => {
    const { view } = await open()
    const target = view.getByText('Lives in Uruzad.')
    const data = result({ kind: 'card', path: 'Dagon' }, 'Dagon')
    drag(target, 'dragover', data)
    await waitFor(() =>
      expect(
        target.closest('[data-snippet]').hasAttribute('data-drop-before'),
      ).toBe(true),
    )
    expect(data.dropEffect).toBe('copy')
    drag(target, 'drop', data)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      [
        '# Iga',
        '',
        'A dwarf priest.',
        '',
        '[Dagon](<card:Dagon>)',
        '',
        'Lives in Uruzad.',
        '',
      ].join('\n'),
    )
  })

  test('a rules result dropped under the last paragraph goes at the end', async () => {
    const { view } = await open()
    const slot = view.container.querySelector('[data-add-snippet]')
    const data = result({ kind: 'rules', path: 'spell/fireball' }, 'Fireball')
    drag(slot, 'dragover', data)
    await waitFor(() => expect(slot.hasAttribute('data-drop-over')).toBe(true))
    drag(slot, 'drop', data)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(`${DOC}\n[Fireball](rules:spell/fireball)\n`)
  })

  test('a Card Grid card goes in as its link, adjustment and all', async () => {
    const { view } = await open()
    const slot = view.container.querySelector('[data-add-snippet]')
    const data = transfer(
      { [CARD_DRAG_TYPE]: 'card:Dagon?adjustment=elite' },
      'move',
    )
    drag(slot, 'dragover', data)
    expect(data.dropEffect).toBe('move')
    drag(slot, 'drop', data)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      `${DOC}\n[Elite Dagon](<card:Dagon?adjustment=elite>)\n`,
    )
  })

  test('nothing is taken while a paragraph is being edited', async () => {
    const { view } = await open()
    fireEvent.dblClick(view.getByText('A dwarf priest.'))
    const slot = view.container.querySelector('[data-document-body]')
    const over = drag(
      slot,
      'dragover',
      result({ kind: 'card', path: 'Dagon' }, 'Dagon'),
    )
    expect(over.defaultPrevented).toBe(false)
  })
})

describe('dragging blocks', () => {
  const STORMHAVEN = '# Stormhaven\n\n## The Gaping Maw\n\nA sea cave.\n'
  function transfer() {
    const data = new Map()
    return {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
      effectAllowed: 'none',
      dropEffect: 'none',
    }
  }
  function drag(element, type, dataTransfer) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    act(() => {
      element.dispatchEvent(event)
    })
    return event
  }
  const block = (view, text) => view.getByText(text).closest('[data-snippet]')
  /** Drags the block holding `from` and drops it on `onto`. */
  function moveBlock(from, onto) {
    const data = transfer()
    drag(from, 'dragstart', data)
    drag(onto, 'dragover', data)
    const effect = data.dropEffect
    drag(onto, 'drop', data)
    drag(from, 'dragend', data)
    return effect
  }

  async function openBoth() {
    files['places/stormhaven.md'] = STORMHAVEN
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.documents.value = [
      { path: 'iga.md', label: 'Iga' },
      { path: 'places/stormhaven.md', label: 'Stormhaven' },
    ]
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    app.state.openColumn(
      { kind: 'document', path: 'places/stormhaven.md' },
      { placement: 'beside', title: 'Stormhaven' },
    )
    await view.findByText('A dwarf priest.')
    await view.findByText('A sea cave.')
    return view
  }

  test('blocks are draggable while the document can be changed', async () => {
    const { view } = await open()
    expect(block(view, 'A dwarf priest.').getAttribute('draggable')).toBe(
      'true',
    )
  })

  test('within a document, a block dropped on another swaps with it', async () => {
    const { view } = await open()
    const effect = moveBlock(
      block(view, 'Lives in Uruzad.'),
      view.getByText('A dwarf priest.'),
    )
    expect(effect).toBe('move')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe('# Iga\n\nLives in Uruzad.\n\nA dwarf priest.\n')
  })

  test('within a document, a block dropped under the last one moves to the end', async () => {
    const { view } = await open()
    moveBlock(
      view.container.querySelector('[data-snippet="0"]'),
      view.container.querySelector('[data-add-snippet]'),
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe('A dwarf priest.\n\nLives in Uruzad.\n\n# Iga\n')
  })

  test('a block dropped on itself changes nothing', async () => {
    const { view } = await open()
    const self = block(view, 'A dwarf priest.')
    moveBlock(self, self)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(puts).toHaveLength(0)
  })

  test('into another document, a paragraph is copied above the block it lands on', async () => {
    const view = await openBoth()
    const effect = moveBlock(
      block(view, 'A sea cave.'),
      view.getByText('Lives in Uruzad.'),
    )
    expect(effect).toBe('copy')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toEqual({
      path: 'iga.md',
      text: '# Iga\n\nA dwarf priest.\n\nA sea cave.\n\nLives in Uruzad.\n',
    })
    expect(files['places/stormhaven.md']).toBe(STORMHAVEN)
  })

  test('into another document, a heading becomes a link to it', async () => {
    const view = await openBoth()
    moveBlock(
      block(view, 'The Gaping Maw'),
      view.container.querySelector(
        '[data-column="document:iga.md"] [data-add-snippet]',
      ),
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      `${DOC}\n[The Gaping Maw (Stormhaven)](places/stormhaven.md#the-gaping-maw)\n`,
    )
  })

  test('an image inside a block keeps its own drag', async () => {
    files['iga.md'] = '# Iga\n\n![Iga](iga.jpg) A dwarf priest.\n'
    const { view } = await open('iga.md', 'Iga')
    const data = transfer()
    drag(view.getByAltText('Iga'), 'dragstart', data)
    expect(data.types).not.toContain('application/x-gmtools-block')
  })
})

describe('backslash escapes', () => {
  const ESCAPED = [
    '## Rooms \\& Halls',
    '',
    '\\*not italic\\* and \\*\\*',
    '',
    '\\[Keep\\](keep.md)',
    '',
    '\\# Not a heading',
    '',
    '\\- not a list',
    '',
  ].join('\n')

  test('escaped characters show as themselves and start no markup', async () => {
    files['iga.md'] = ESCAPED
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await view.findByText('*not italic* and **')
    const body = document.querySelector('[data-document-body]')
    expect(body.querySelector('em, strong')).toBe(null)
    expect(view.getByText('[Keep](keep.md)').closest('a, button')).toBe(null)
    expect(view.getByText('# Not a heading').tagName).toBe('P')
    expect(view.getByText('- not a list').tagName).toBe('P')
    expect(body.querySelector('ul')).toBe(null)
    expect(body.textContent).not.toContain('\\')
    // The heading's slug comes from its text, the escape read as "&".
    expect(body.querySelector('h2').getAttribute('data-heading-slug')).toBe(
      'rooms--halls',
    )
  })

  test('editing a paragraph keeps its backslashes', async () => {
    files['iga.md'] = ESCAPED
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    fireEvent.dblClick(await view.findByText('*not italic* and **'))
    const editor = await view.findByLabelText('Snippet markdown')
    expect(editor.value).toBe('\\*not italic\\* and \\*\\*')
    fireEvent.input(editor, {
      target: { value: '\\*still not italic\\*' },
    })
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(puts[0].text).toBe(
      ESCAPED.replace('\\*not italic\\* and \\*\\*', '\\*still not italic\\*'),
    )
    await view.findByText('*still not italic*')
  })
})
