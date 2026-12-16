import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import { helpers } from '../helpers/helper-registry.mjs'
import { helpersFor } from '../helpers/index.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import {
  afterKeep,
  generationRequest,
  imageGenerationFor,
  placeKeptImage,
} from './index.mjs'

const DOC = ['# Iga', '', 'A dwarf priest.', ''].join('\n')
const IMAGE = { path: 'misty-tower.png', label: 'Misty Tower' }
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
      if (u.pathname === '/api/campaign/images') return Response.json([IMAGE])
      if (u.pathname === '/api/image-generation/status')
        return Response.json({ reachable: false, url: 'http://vision:3000' })
      if (u.pathname === '/api/image-generation/jobs') return Response.json([])
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  helpers.value = []
  generationRequest.value = null
  contextMenu.value = null
  vi.unstubAllGlobals()
})

async function editSnippet() {
  const app = createWorkspace({
    extensions: [documentsFor, helpersFor, imageGenerationFor],
  })
  app.state.upsertDocument({ path: 'iga.md', label: 'Iga', type: 'character' })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
  fireEvent.dblClick(await view.findByText('A dwarf priest.'))
  const editor = view.getByLabelText('Snippet markdown')
  return { ...app, view, editor, id: editor.dataset.editor }
}

describe('Generate image helper', () => {
  test('opens the floating panel with the selection and the subtype of the document type', async () => {
    const { state, editor, id, view } = await editSnippet()
    editor.setSelectionRange(2, 14)
    helpers.value.find((h) => h.id === 'generate-image').run({ editor: id })
    expect(generationRequest.value).toEqual({
      prompt: 'dwarf priest',
      subtype: 'portrait',
      context: { editor: id, path: 'iga.md' },
    })
    expect(state.floating.value.map((c) => c.target.kind)).toContain(
      'image-generation',
    )
    // AnyTale is down here: the panel says so and the document still works.
    await view.findByText(/AnyTale isn't reachable/)
  })

  test('the top menu has a Generate image entry', () => {
    const app = createWorkspace({ extensions: [imageGenerationFor] })
    const entry = app.state.menuEntries.value.find(
      (e) => e.id === 'image-generation',
    )
    expect(entry.label).toBe('Generate image')
    entry.onClick()
    expect(app.state.floating.value[0].target.kind).toBe('image-generation')
    expect(app.state.columns.value).toEqual([])
  })
})

describe('a kept image', () => {
  test('goes in at the cursor while the editor is open', async () => {
    const { state, editor, id } = await editSnippet()
    editor.setSelectionRange(editor.value.length, editor.value.length)
    expect(
      await placeKeptImage(state, IMAGE, { editor: id, path: 'iga.md' }),
    ).toBe('inserted')
    await waitFor(() =>
      expect(editor.value).toContain('![Misty Tower](misty-tower.png)'),
    )
  })

  test('is added to the end of the document once the editor has closed', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    const placed = await placeKeptImage(app.state, IMAGE, {
      editor: 'editor-gone',
      path: 'iga.md',
    })
    expect(placed).toBe('appended')
    expect(puts).toEqual([
      '# Iga\n\nA dwarf priest.\n\n![Misty Tower](misty-tower.png)\n',
    ])
  })

  test('leaves the columns as they are and gives a note', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    await afterKeep(app.state, { image: IMAGE, context: null })
    expect(app.state.columns.value.map((c) => c.target.kind)).not.toContain(
      'images',
    )
    expect(app.state.notifications.value.at(-1).message).toBe(
      'Kept Misty Tower in the image library.',
    )
  })
})
