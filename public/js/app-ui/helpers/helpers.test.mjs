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
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    const items = await view.findAllByRole('menuitem')
    await waitFor(() => expect(document.activeElement).toBe(items[0]))
    fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' })
    await waitFor(() => expect(document.activeElement).toBe(items[1]))
    fireEvent.keyDown(document.activeElement, { key: 'ArrowUp' })
    fireEvent.keyDown(document.activeElement, { key: 'ArrowUp' })
    // Up from the first item wraps to the last.
    await waitFor(() => expect(document.activeElement).toBe(items[2]))
    expect(items[2].hasAttribute('data-active')).toBe(true)
    fireEvent.keyDown(document.activeElement, { key: 'Enter' })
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
    expect(items.map((i) => i.textContent.trim())).toEqual([
      'First helper',
      'Second helper',
    ])
    expect(contextMenu.value).toMatchObject({ x: 40, y: 60 })
  })

  test('without helpers there is no menu', async () => {
    const { editor } = await editSnippet()
    fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true })
    expect(contextMenu.value).toBe(null)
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
    await view.findByRole('menuitem')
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
