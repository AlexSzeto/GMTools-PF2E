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
import { documentsFor } from '../documents/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { helpers, registerHelper } from './helper-registry.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
} from './editor-targets.mjs'
import { caretPoint } from './helper-menu.mjs'

const DOC = ['# Iga', '', 'A dwarf priest.', ''].join('\n')
let puts

beforeEach(() => {
  puts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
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

async function editSnippet() {
  const app = createWorkspace({ extensions: [documentsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
  fireEvent.dblClick(await view.findByText('A dwarf priest.'))
  const editor = view.getByLabelText('Snippet markdown')
  return { ...app, view, editor, id: editor.dataset.editor }
}

describe('helper menu', () => {
  test('Ctrl+Space lists the helpers and a helper inserts at the cursor', async () => {
    registerHelper({
      id: 'stamp',
      label: 'Stamp',
      run: ({ editor }) => insertIntoEditor(editor, 'Torag '),
    })
    const { view, editor } = await editSnippet()
    editor.setSelectionRange(2, 7) // "dwarf"
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    const item = await view.findByRole('menuitem', { name: 'Stamp' })
    fireEvent.click(item)
    await waitFor(() =>
      expect(view.getByLabelText('Snippet markdown').value).toBe(
        'A Torag  priest.',
      ),
    )
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
    expect(puts[0]).toBe('# Iga\n\nA Torag  priest.\n')
    // The editor is still open with the cursor after the inserted text.
    const after = view.getByLabelText('Snippet markdown')
    await waitFor(() => expect(after.selectionStart).toBe(8))
  })

  test('arrow keys move through the menu and Enter runs the highlighted helper', async () => {
    const ran = []
    registerHelper({ id: 'a', label: 'First', run: () => ran.push('a') })
    registerHelper({ id: 'b', label: 'Second', run: () => ran.push('b') })
    registerHelper({ id: 'c', label: 'Third', run: () => ran.push('c') })
    const { view, editor } = await editSnippet()
    editor.focus()
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    const items = await view.findAllByRole('menuitem')
    const active = () =>
      items.findIndex((item) => item.hasAttribute('data-active'))
    // The editor keeps focus, so its selected text stays highlighted.
    await waitFor(() => expect(active()).toBe(0))
    expect(document.activeElement).toBe(editor)
    fireEvent.keyDown(editor, { key: 'ArrowDown' })
    await waitFor(() => expect(active()).toBe(1))
    fireEvent.keyDown(editor, { key: 'ArrowUp' })
    fireEvent.keyDown(editor, { key: 'ArrowUp' })
    // Up from the first item wraps to the last (Select all).
    await waitFor(() => expect(active()).toBe(items.length - 1))
    for (let i = 0; i < 4; i++) {
      fireEvent.keyDown(editor, { key: 'ArrowUp' })
    }
    await waitFor(() => expect(active()).toBe(2))
    expect(document.activeElement).toBe(editor)
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(contextMenu.value).toBe(null)
    expect(ran).toEqual(['c'])
  })

  test('Enter runs the highlighted helper even if focus stayed in the editor', async () => {
    const ran = []
    registerHelper({ id: 'a', label: 'First', run: () => ran.push('a') })
    registerHelper({ id: 'b', label: 'Second', run: () => ran.push('b') })
    const { view, editor } = await editSnippet()
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    await view.findAllByRole('menuitem')
    fireEvent.keyDown(editor, { key: 'ArrowDown' })
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(ran).toEqual(['b'])
    expect(view.getByLabelText('Snippet markdown').value).toBe(
      'A dwarf priest.',
    )
  })

  test('a right-click in an editor lists the helpers', async () => {
    registerHelper({ id: 'a', label: 'First helper', run: () => {} })
    registerHelper({ id: 'b', label: 'Second helper', run: () => {} })
    const { view, editor } = await editSnippet()
    fireEvent.contextMenu(editor, { clientX: 40, clientY: 60 })
    const items = await view.findAllByRole('menuitem')
    const labels = [
      'First helper',
      'Second helper',
      'Cut',
      'Copy',
      'Paste',
      'Select all',
    ]
    expect(items).toHaveLength(labels.length)
    items.forEach((item, i) =>
      expect(item.textContent.trim().endsWith(labels[i])).toBe(true),
    )
    // The clipboard items sit under a divider.
    const menu = view.getByRole('menu')
    const separator = within(menu).getByRole('separator')
    expect(
      separator.compareDocumentPosition(items[2]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      separator.compareDocumentPosition(items[1]) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy()
    expect(contextMenu.value).toMatchObject({ x: 40, y: 60 })
  })

  test('without helpers the menu has only the clipboard items, with no divider', async () => {
    const { view, editor } = await editSnippet()
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    const items = await view.findAllByRole('menuitem')
    expect(items).toHaveLength(4)
    expect(within(view.getByRole('menu')).queryByRole('separator')).toBe(null)
  })

  test('the snippet editor stays open while a helper holds it', async () => {
    const { view, editor, id } = await editSnippet()
    holdEditor(id, 'panel')
    editor.blur()
    await new Promise((r) => setTimeout(r, 20))
    expect(view.queryByLabelText('Snippet markdown')).not.toBe(null)
    releaseEditor(id, 'panel')
    const again = view.getByLabelText('Snippet markdown')
    again.focus()
    again.blur()
    await waitFor(() =>
      expect(view.queryByLabelText('Snippet markdown')).toBe(null),
    )
  })

  test('closing the menu without a choice gives focus back', async () => {
    registerHelper({ id: 'a', label: 'Helper', run: () => {} })
    const { view, editor } = await editSnippet()
    fireEvent.contextMenu(editor, { clientX: 1, clientY: 1 })
    await view.findAllByRole('menuitem')
    editor.blur()
    act(() => {
      contextMenu.value = null
    })
    await waitFor(() =>
      expect(document.activeElement).toBe(
        view.getByLabelText('Snippet markdown'),
      ),
    )
  })

  test('inserting into a closed editor reports false', () => {
    expect(insertIntoEditor('editor-missing', 'x')).toBe(false)
  })
})

describe('caretPoint', () => {
  test('is below the line holding the cursor', () => {
    const textarea = document.createElement('textarea')
    textarea.value = 'one\ntwo\nthree'
    document.body.append(textarea)
    textarea.getBoundingClientRect = () => ({ left: 100, top: 50, bottom: 500 })
    textarea.style.lineHeight = '20px'
    textarea.setSelectionRange(5, 5)
    expect(caretPoint(textarea)).toEqual({ x: 116, y: 90 })
    textarea.remove()
  })
})

describe('editor clipboard items', () => {
  async function menuItem(view, editor, label) {
    fireEvent.contextMenu(editor, { clientX: 1, clientY: 1 })
    const items = await view.findAllByRole('menuitem')
    return items.find((item) => item.textContent.trim().endsWith(label))
  }
  function stubClipboard(text = '') {
    const clipboard = {
      text,
      writeText: vi.fn(async (value) => {
        clipboard.text = value
      }),
      readText: vi.fn(async () => clipboard.text),
    }
    vi.stubGlobal('navigator', { ...navigator, clipboard })
    return clipboard
  }

  test('Copy copies the selection and keeps the text', async () => {
    const clipboard = stubClipboard()
    const { view, editor } = await editSnippet()
    editor.setSelectionRange(2, 7) // "dwarf"
    fireEvent.click(await menuItem(view, editor, 'Copy'))
    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith('dwarf'),
    )
    expect(view.getByLabelText('Snippet markdown').value).toBe(
      'A dwarf priest.',
    )
  })

  test('Cut copies the selection and removes it', async () => {
    const clipboard = stubClipboard()
    const { view, editor } = await editSnippet()
    editor.setSelectionRange(1, 7) // " dwarf"
    fireEvent.click(await menuItem(view, editor, 'Cut'))
    await waitFor(() =>
      expect(view.getByLabelText('Snippet markdown').value).toBe('A priest.'),
    )
    expect(clipboard.text).toBe(' dwarf')
  })

  test('Paste puts the clipboard text at the cursor', async () => {
    stubClipboard('stern ')
    const { view, editor } = await editSnippet()
    editor.setSelectionRange(2, 2)
    fireEvent.click(await menuItem(view, editor, 'Paste'))
    await waitFor(() =>
      expect(view.getByLabelText('Snippet markdown').value).toBe(
        'A stern dwarf priest.',
      ),
    )
  })

  test('Paste explains when the page is not secure, with the Mac shortcut on a Mac', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      platform: 'MacIntel',
      clipboard: undefined,
    })
    const { view, editor } = await editSnippet()
    fireEvent.click(await menuItem(view, editor, 'Paste'))
    await view.findByText(/secure connection.*Use ⌘V to paste\.$/)
    expect(view.getByLabelText('Snippet markdown').value).toBe(
      'A dwarf priest.',
    )
  })

  test('Paste explains when the browser refuses to read the clipboard', async () => {
    const clipboard = stubClipboard()
    clipboard.readText = vi.fn(async () => {
      throw new Error('NotAllowedError')
    })
    vi.stubGlobal('navigator', {
      ...navigator,
      platform: 'Win32',
      clipboard,
    })
    const { view, editor } = await editSnippet()
    fireEvent.click(await menuItem(view, editor, 'Paste'))
    await view.findByText(/did not allow.*Use Ctrl\+V to paste\.$/)
    expect(view.getByLabelText('Snippet markdown').value).toBe(
      'A dwarf priest.',
    )
  })

  test('Select all selects the whole text', async () => {
    const { view, editor } = await editSnippet()
    editor.setSelectionRange(0, 0)
    fireEvent.click(await menuItem(view, editor, 'Select all'))
    await waitFor(() => {
      const textarea = view.getByLabelText('Snippet markdown')
      expect(textarea.selectionStart).toBe(0)
      expect(textarea.selectionEnd).toBe('A dwarf priest.'.length)
    })
  })

  test('another key closes the menu and goes on to the editor', async () => {
    registerHelper({ id: 'a', label: 'First', run: () => {} })
    const { view, editor } = await editSnippet()
    editor.focus()
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    await view.findAllByRole('menuitem')
    fireEvent.keyDown(editor, { key: 'Shift' })
    expect(contextMenu.value).not.toBe(null)
    fireEvent.keyDown(editor, { key: 'x' })
    expect(contextMenu.value).toBe(null)
  })

  test('pressing on a menu item does not take focus from the editor', async () => {
    registerHelper({ id: 'a', label: 'First', run: () => {} })
    const { view, editor } = await editSnippet()
    editor.focus()
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    const [first] = await view.findAllByRole('menuitem')
    const press = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    })
    first.dispatchEvent(press)
    expect(press.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(editor)
  })
})
