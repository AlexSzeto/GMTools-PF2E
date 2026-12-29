import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { helpers } from './helper-registry.mjs'
import { imageMarkdown, imageTitle } from './image-helper-panel.mjs'
import { helpersFor } from './index.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'Document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

const IMAGES = [
  {
    path: 'maps/Keep Map.png',
    name: 'Keep Map',
    label: 'Keep Map',
    subtype: 'map',
    tags: [],
  },
  {
    path: 'portrait-auric.jpg',
    name: 'portrait-auric',
    label: 'Portrait Auric',
    subtype: 'portrait',
    tags: [],
  },
  {
    path: 'portrait-iga.jpg',
    name: 'portrait-iga',
    label: 'Portrait Iga',
    subtype: 'portrait',
    tags: [],
  },
]
let files
let puts

beforeEach(() => {
  files = { 'iga.md': '# Iga\n\nA dwarf priest.\n' }
  puts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/images') return Response.json(IMAGES)
      if (u.pathname === '/api/campaign/documents/content') {
        const path = u.searchParams.get('path')
        if (init.method === 'PUT') {
          puts.push(init.body)
          files[path] = init.body
          return Response.json({})
        }
        return new Response(files[path], { status: 200 })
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

describe('image markdown', () => {
  test('titles come from the file name', () => {
    expect(imageTitle('portrait-iga')).toBe('Portrait Iga')
    expect(imageTitle('battlemap_temple floor')).toBe('Battlemap Temple Floor')
  })

  test('paths are URL-encoded per segment', () => {
    expect(imageMarkdown(IMAGES[0])).toBe('![Keep Map](maps/Keep%20Map.png)')
    expect(imageMarkdown(IMAGES[2])).toBe('![Portrait Iga](portrait-iga.jpg)')
  })

  test('library labels are the text, and a link drops the !', () => {
    const zekie = { path: 'npc-zekie.png', name: 'npc-zekie', label: 'Zekie' }
    expect(imageMarkdown(zekie)).toBe('![Zekie](npc-zekie.png)')
    expect(imageMarkdown(zekie, { asLink: true })).toBe(
      '[Zekie](npc-zekie.png)',
    )
  })
})

describe('insert image helper', () => {
  test('filters, inserts at the cursor and the formatted view shows it', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    editor.setSelectionRange(7, 7) // start of "A dwarf priest."
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Insert Image…$/ }),
    )

    await view.findByText('Portrait Iga')
    const thumbs = [...document.querySelectorAll('[aria-label="Images"] img')]
    expect(thumbs.map((i) => i.getAttribute('src'))).toEqual([
      '/campaign-media/maps/Keep%20Map.png',
      '/campaign-media/portrait-auric.jpg',
      '/campaign-media/portrait-iga.jpg',
    ])
    fireEvent.input(view.getByLabelText('Filter'), {
      target: { value: 'iga' },
    })
    await waitFor(() => expect(view.queryByText('Keep Map')).toBe(null))
    fireEvent.click(view.getByText('Portrait Iga').closest('button'))

    await waitFor(() => expect(app.registry.open.value).toHaveLength(0))
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# Iga\n\n![Portrait Iga](portrait-iga.jpg)A dwarf priest.\n',
      ),
    )
    await chooseAction(view, /Done Editing$/)
    const img = await view.findByAltText('Portrait Iga')
    expect(img.getAttribute('src')).toBe('/campaign-media/portrait-iga.jpg')
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
  })

  test('the selected text fills the filter', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    editor.setSelectionRange(2, 5) // "Iga" in the heading
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Insert Image…$/ }),
    )

    await view.findByText('Portrait Iga')
    expect(view.getByLabelText('Filter').value).toBe('Iga')
    expect(view.queryByText('Keep Map')).toBe(null)
    expect(view.queryByText('Portrait Auric')).toBe(null)
  })

  test('the picker has no library menu', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Insert Image…$/ }),
    )
    await view.findByText('Portrait Iga')
    expect(view.queryByRole('button', { name: 'Image library actions' })).toBe(
      null,
    )
  })

  test('says so when the campaign has no images', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([])),
    )
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.registry.openPanel('image-helper', {})
    await view.findByText(/has no images yet/)
  })
})
