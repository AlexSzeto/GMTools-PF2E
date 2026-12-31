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
import { documentLinkMarkdown } from './link-helper-panel.mjs'
import { helpersFor } from './index.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'Document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

const FOUND = [
  { path: 'npcs/iga.md', label: 'Iga', type: 'character', excerpt: '' },
  {
    path: 'places/ferry.md',
    label: 'The Ferry',
    type: 'location',
    excerpt: 'Old Iga runs the ferry.',
  },
]
let files
let queries

beforeEach(() => {
  files = {
    'npcs/iga.md': '# Iga\n\nA dwarf priest.\n',
    'places/ferry.md': '# The Ferry\n\nOld Iga runs the ferry.\n',
  }
  queries = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/search') {
        queries.push(u.searchParams.get('q'))
        return Response.json(FOUND)
      }
      if (u.pathname === '/api/campaign/documents/content') {
        const path = u.searchParams.get('path')
        if (init.method === 'PUT') {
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

describe('document link markdown', () => {
  test('is relative to the edited document and escapes brackets', () => {
    expect(
      documentLinkMarkdown('npcs/iga.md', {
        path: 'places/ferry.md',
        label: 'The Ferry',
      }),
    ).toBe('[The Ferry](../places/ferry.md)')
    expect(
      documentLinkMarkdown('overview.md', {
        path: 'Old Town.md',
        label: 'Old [Town]',
      }),
    ).toBe('[Old \\[Town\\]](Old%20Town.md)')
  })
})

describe('link to document helper', () => {
  test('searches, leaves out the edited document and inserts a relative link that opens in the same panel', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    app.state.documents.value = [
      { path: 'npcs/iga.md', label: 'Iga', type: 'character', aliases: [] },
      {
        path: 'places/ferry.md',
        label: 'The Ferry',
        type: 'location',
        aliases: [],
      },
    ]
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'npcs/iga.md' },
      { title: 'Iga', placement: 'document' },
    )
    await chooseAction(view, /Edit$/)
    const editor = view.getByLabelText('Document markdown')
    editor.setSelectionRange(22, 22) // end of "A dwarf priest."
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Link to Document…$/ }),
    )

    fireEvent.input(await view.findByLabelText('Find a document'), {
      target: { value: 'iga' },
    })
    const result = await view.findByText('Old Iga runs the ferry.', {
      selector: 'small',
    })
    expect(queries).toEqual(['iga'])
    const list = document.querySelector('[aria-label="Documents found"]')
    expect(list.querySelectorAll('li')).toHaveLength(1)
    fireEvent.click(result.closest('button'))

    await waitFor(() => expect(app.registry.open.value).toHaveLength(0))
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# Iga\n\nA dwarf priest.[The Ferry](../places/ferry.md)\n',
      ),
    )
    await chooseAction(view, /Done Editing$/)
    const link = await waitFor(() => {
      const found = view.container.querySelector(
        '[data-snippet] [data-target="document:places/ferry.md"]',
      )
      expect(found).not.toBeNull()
      return found
    })
    fireEvent.click(link)
    await waitFor(() =>
      expect(app.state.columns.value[0].target.path).toBe('places/ferry.md'),
    )
    expect(app.state.columns.value).toHaveLength(1)
  })

  test('says so when nothing matches', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([])),
    )
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.registry.openPanel('link-helper', {})
    fireEvent.input(await view.findByLabelText('Find a document'), {
      target: { value: 'dragon' },
    })
    await view.findByText('No document matches "dragon".')
  })
})
