import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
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
import { helpers } from './helper-registry.mjs'
import {
  filterImages,
  imageMarkdown,
  imageTitle,
} from './image-helper-panel.mjs'
import { helpersFor } from './index.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'Document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

const IMAGES = [
  { path: 'maps/Keep Map.png', name: 'Keep Map' },
  { path: 'portrait-auric.jpg', name: 'portrait-auric' },
  { path: 'portrait-iga.jpg', name: 'portrait-iga' },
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

  test('filter matches tags and narrows by subtype', () => {
    const library = [
      { ...IMAGES[1], label: 'Auric', subtype: 'portrait', tags: ['ally'] },
      { ...IMAGES[2], label: 'Iga', subtype: 'portrait', tags: ['otari'] },
      { ...IMAGES[0], label: 'Keep', subtype: 'map', tags: ['otari'] },
    ]
    expect(filterImages(library, 'otari').map((i) => i.label)).toEqual([
      'Iga',
      'Keep',
    ])
    expect(
      filterImages(library, 'otari', 'portrait').map((i) => i.label),
    ).toEqual(['Iga'])
    expect(filterImages(library, '', 'map').map((i) => i.label)).toEqual([
      'Keep',
    ])
  })

  test('filter matches the path or the title', () => {
    expect(filterImages(IMAGES, 'PORTRAIT').map((i) => i.name)).toEqual([
      'portrait-auric',
      'portrait-iga',
    ])
    expect(filterImages(IMAGES, 'maps/')).toEqual([IMAGES[0]])
    expect(filterImages(IMAGES, '  ')).toBe(IMAGES)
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
      await view.findByRole('menuitem', { name: /Insert image…$/ }),
    )

    await view.findByText('Portrait Iga')
    const thumbs = [...document.querySelectorAll('[aria-label="Images"] img')]
    expect(thumbs.map((i) => i.getAttribute('src'))).toEqual([
      '/campaign-media/maps/Keep%20Map.png',
      '/campaign-media/portrait-auric.jpg',
      '/campaign-media/portrait-iga.jpg',
    ])
    fireEvent.input(view.getByLabelText('Filter images'), {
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
    await chooseAction(view, /Done editing$/)
    const img = await view.findByAltText('Portrait Iga')
    expect(img.getAttribute('src')).toBe('/campaign-media/portrait-iga.jpg')
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 })
  })

  test('inserts a link to a library image when the toggle is on', async () => {
    const library = [
      { ...IMAGES[0], label: 'Keep', subtype: 'map', tags: [] },
      { ...IMAGES[2], label: 'Iga', subtype: 'portrait', tags: ['otari'] },
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init = {}) => {
        const u = new URL(url, 'http://localhost')
        if (u.pathname === '/api/campaign/images') return Response.json(library)
        if (init.method === 'PUT') return Response.json({})
        return new Response(files[u.searchParams.get('path')], { status: 200 })
      }),
    )
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    editor.setSelectionRange(7, 7)
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Insert image…$/ }),
    )
    await view.findByText('Keep')
    fireEvent.click(document.getElementById('image-helper-subtype'))
    const popover = document.querySelector('[data-select-popover]')
    fireEvent.click(within(popover).getByRole('option', { name: 'Portrait' }))
    await waitFor(() => expect(view.queryByText('Keep')).toBe(null))
    fireEvent.click(document.getElementById('image-helper-as-link'))
    const iga = [...document.querySelectorAll('[aria-label="Images"] button')]
    expect(iga.map((b) => b.textContent.trim())).toEqual(['Iga'])
    fireEvent.click(iga[0])
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# Iga\n\n[Iga](portrait-iga.jpg)A dwarf priest.\n',
      ),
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
