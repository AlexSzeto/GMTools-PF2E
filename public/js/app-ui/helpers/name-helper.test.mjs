import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { helpers } from './helper-registry.mjs'
import { helpersFor } from './index.mjs'

const DOC = ['# Session History', '', 'The party met  at the forge.', ''].join(
  '\n',
)
const NAMES = [
  { name: 'Old Ruk', meaning: 'the old one', description: 'A gruff smith.' },
  { name: 'Grenna', meaning: 'green', description: 'Keeps the bellows.' },
]
let puts
let nameRequests
let nameAnswer

beforeEach(() => {
  puts = []
  nameRequests = []
  nameAnswer = () => Response.json({ names: NAMES })
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/helpers/names') {
        nameRequests.push(JSON.parse(init.body))
        return nameAnswer()
      }
      if (u.pathname === '/api/campaign/documents/content') {
        if (init.method === 'PUT') {
          puts.push(init.body)
          return Response.json({})
        }
        return new Response(DOC, { status: 200 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  helpers.value = []
  contextMenu.value = null
  vi.unstubAllGlobals()
})

function setup() {
  const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return { ...app, view }
}

describe('name helper', () => {
  test('lists one helper per name kind', async () => {
    const { state, view } = setup()
    state.openColumn({ kind: 'document', path: 's.md' }, { title: 'Session' })
    fireEvent.dblClick(await view.findByText('The party met at the forge.'))
    fireEvent.contextMenu(view.getByLabelText('Snippet markdown'))
    const items = await view.findAllByRole('menuitem')
    // Each item's text ends with its label (the icon's ligature comes first).
    const labels = [
      'Person name…',
      'Place name…',
      'Tavern name…',
      'Faction name…',
      'Item name…',
      'Insert image…',
      'Insert audio…',
      'Generate image…',
      'Link to document…',
      'Cut',
      'Copy',
      'Paste',
      'Select all',
    ]
    expect(items).toHaveLength(labels.length)
    items.forEach((item, i) =>
      expect(item.textContent.trim().endsWith(labels[i])).toBe(true),
    )
    // A rule between the name helpers and Insert image.
    const insertImage = items[labels.indexOf('Insert image…')].closest('li')
    expect(insertImage.previousElementSibling.getAttribute('role')).toBe(
      'separator',
    )
  })

  test('generates names and inserts the chosen one at the cursor', async () => {
    const { state, registry, view } = setup()
    state.openColumn({ kind: 'document', path: 's.md' }, { title: 'Session' })
    fireEvent.dblClick(await view.findByText('The party met at the forge.'))
    const editor = view.getByLabelText('Snippet markdown')
    editor.setSelectionRange(14, 14) // between the two spaces
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Person name…$/ }),
    )
    const prompt = await view.findByLabelText('Description')
    editor.blur()
    // The snippet editor stays open while the helper is open.
    await new Promise((r) => setTimeout(r, 10))
    expect(view.queryByLabelText('Snippet markdown')).not.toBe(null)

    fireEvent.input(prompt, { target: { value: 'gruff half-orc smith' } })
    fireEvent.click(view.getByText('Generate').closest('button'))
    await view.findByText('Old Ruk')
    expect(nameRequests).toEqual([
      { kind: 'person', prompt: 'gruff half-orc smith' },
    ])
    view.getByText('A gruff smith.')
    view.getByText('the old one')
    view.getByRole('heading', { name: 'Generate Results' })
    // The meaning sits under the name, inside the insert button.
    const entry = view.getByLabelText('Insert Old Ruk')
    expect(entry.textContent).toContain('the old one')
    expect(entry.textContent).toContain('A gruff smith.')

    fireEvent.click(view.getByLabelText('Insert Old Ruk'))
    await waitFor(() => expect(registry.open.value).toHaveLength(0))
    await waitFor(() =>
      expect(view.getByLabelText('Snippet markdown').value).toBe(
        'The party met Old Ruk at the forge.',
      ),
    )
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(puts[0]).toBe(
      '# Session History\n\nThe party met Old Ruk at the forge.\n',
    )
  })

  test('opens as a modal for the kind picked in the menu, ready to type', async () => {
    const { state, view } = setup()
    state.openColumn({ kind: 'document', path: 's.md' }, { title: 'Session' })
    fireEvent.dblClick(await view.findByText('The party met at the forge.'))
    fireEvent.contextMenu(view.getByLabelText('Snippet markdown'))
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Tavern name…$/ }),
    )
    const dialog = await view.findByRole('dialog')
    expect(dialog.textContent).toContain('Tavern names')
    // No kind choice: the menu already picked it.
    expect(view.queryAllByRole('radio')).toHaveLength(0)
    const prompt = view.getByLabelText('Description')
    expect(prompt.tagName).toBe('TEXTAREA')
    await waitFor(() => expect(document.activeElement).toBe(prompt))
    // Generate sits in its own row below the description.
    const generate = view.getByText('Generate').closest('button')
    expect(
      prompt.compareDocumentPosition(generate) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    fireEvent.input(prompt, { target: { value: 'rowdy dockside inn' } })
    fireEvent.keyDown(prompt, { key: 'Enter', ctrlKey: true })
    await view.findByText('Old Ruk')
    expect(nameRequests).toEqual([
      { kind: 'tavern', prompt: 'rowdy dockside inn' },
    ])
  })

  test('text selected in the editor becomes the description', async () => {
    const { state, view } = setup()
    state.openColumn({ kind: 'document', path: 's.md' }, { title: 'Session' })
    fireEvent.dblClick(await view.findByText('The party met at the forge.'))
    const editor = view.getByLabelText('Snippet markdown')
    editor.setSelectionRange(4, 9) // "party"
    fireEvent.contextMenu(editor)
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Faction name…$/ }),
    )
    const prompt = await view.findByLabelText('Description')
    expect(prompt.value).toBe('party')
    await waitFor(() => expect(document.activeElement).toBe(prompt))
    expect(prompt.selectionStart).toBe(5)
  })

  test('with nothing selected the description starts empty', async () => {
    const { state, view } = setup()
    state.openColumn({ kind: 'document', path: 's.md' }, { title: 'Session' })
    fireEvent.dblClick(await view.findByText('The party met at the forge.'))
    const editor = view.getByLabelText('Snippet markdown')
    editor.setSelectionRange(4, 4)
    fireEvent.contextMenu(editor)
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Faction name…$/ }),
    )
    expect((await view.findByLabelText('Description')).value).toBe('')
  })

  test('each result is one insert target that also covers Copy description', async () => {
    const { state, view } = setup()
    state.openColumn({ kind: 'document', path: 's.md' }, { title: 'Session' })
    fireEvent.dblClick(await view.findByText('The party met at the forge.'))
    fireEvent.contextMenu(view.getByLabelText('Snippet markdown'))
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Person name…$/ }),
    )
    fireEvent.input(await view.findByLabelText('Description'), {
      target: { value: 'smith' },
    })
    fireEvent.click(view.getByText('Generate').closest('button'))
    await view.findByText('Old Ruk')
    const title = view.getByRole('heading', { name: 'Generate Results' })
    expect(title.tagName).toBe('H2')
    const insert = view.getByLabelText('Insert Old Ruk')
    const row = insert.closest('li')
    expect(row.classList.contains('insertable')).toBe(true)
    expect(
      row.contains(view.getByLabelText('Copy the description of Old Ruk')),
    ).toBe(true)
  })

  test('the top menu has no Name generator', async () => {
    const { state } = setup()
    expect(state.menuEntries.value.map((entry) => entry.label)).not.toContain(
      'Name generator',
    )
  })

  test('without an editor it copies descriptions and has no Insert', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const { registry, view } = setup()
    act(() => registry.openPanel('name-helper', { kind: 'faction' }))
    fireEvent.input(await view.findByLabelText('Description'), {
      target: { value: 'dwarf clan' },
    })
    fireEvent.click(view.getByText('Generate').closest('button'))
    await view.findByText('Grenna')
    expect(view.queryByLabelText('Insert Grenna')).toBe(null)
    const copy = view.getByLabelText('Copy the description of Grenna')
    expect(copy.textContent).toContain('Copy description')
    fireEvent.click(copy)
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('Keeps the bellows.'),
    )
    await view.findByText(/Copied the description of Grenna$/)
    // Copying is not a submit of the form: no second request for names.
    expect(nameRequests).toHaveLength(1)
  })

  test('a server error shows in the panel', async () => {
    nameAnswer = () =>
      Response.json(
        {
          error:
            'The language model at http://localhost:11434 is not reachable. Is Ollama running?',
        },
        { status: 503 },
      )
    const { registry, view } = setup()
    act(() => registry.openPanel('name-helper', { kind: 'faction' }))
    fireEvent.input(await view.findByLabelText('Description'), {
      target: { value: 'x' },
    })
    fireEvent.click(view.getByText('Generate').closest('button'))
    const alert = await view.findByRole('alert')
    expect(alert.textContent).toContain('Is Ollama running?')
  })
})
