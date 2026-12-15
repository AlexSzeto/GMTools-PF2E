import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import { documentSessionFor } from '../documents/document-session.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { helpers } from './helper-registry.mjs'
import { helpersFor } from './index.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'Document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

let files

beforeEach(() => {
  files = {
    'sessions/one.md': '# One\n\nBrisa met Iga at the Keep. Iga waved.\n',
  }
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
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

describe('link known names helper', () => {
  test('links one name, links all of another and skips a third', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    app.state.documents.value = [
      { path: 'npcs/iga.md', label: 'Iga', type: 'character', aliases: [] },
      { path: 'npcs/brisa.md', label: 'Brisa', type: 'character', aliases: [] },
      {
        path: 'keep.md',
        label: 'Ash Keep',
        type: 'location',
        aliases: ['Keep'],
      },
    ]
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'sessions/one.md' },
      { title: 'One', placement: 'document' },
    )
    await chooseAction(view, /Edit$/)
    await chooseAction(view, /Link names$/)

    const list = await view.findByRole('list', { name: 'Link suggestions' })
    expect(list.querySelectorAll('li')).toHaveLength(3)
    view.getByText(/Keep → Ash Keep/)

    fireEvent.click(view.getByRole('button', { name: /Skip Keep$/ }))
    await waitFor(() => expect(list.querySelectorAll('li')).toHaveLength(2))

    fireEvent.click(view.getByRole('button', { name: /^(.*\s)?Link Brisa$/ }))
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# One\n\n[Brisa](../npcs/brisa.md) met Iga at the Keep. Iga waved.\n',
      ),
    )
    await waitFor(() => expect(list.querySelectorAll('li')).toHaveLength(1))

    fireEvent.click(view.getByRole('button', { name: /Link all Iga$/ }))
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# One\n\n[Brisa](../npcs/brisa.md) met [Iga](../npcs/iga.md) at the Keep. [Iga](../npcs/iga.md) waved.\n',
      ),
    )
    await view.findByText(/No unlinked names/)
  })

  test('works on the document without editing; Link all waits for two places', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    app.state.documents.value = [
      { path: 'npcs/brisa.md', label: 'Brisa', type: 'character', aliases: [] },
    ]
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'sessions/one.md' },
      { title: 'One', placement: 'document' },
    )
    await chooseAction(view, /Link names$/)
    const dialog = await view.findByRole('dialog')
    const linkAll = await view.findByRole('button', { name: /Link all Brisa$/ })
    expect(linkAll.disabled).toBe(true)
    // Every action has an icon, in the same order on every row.
    const actions = [...linkAll.parentElement.querySelectorAll('button')]
    expect(actions.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Link Brisa',
      'Link all Brisa',
      'Skip Brisa',
    ])
    for (const button of actions)
      expect(button.textContent.length).toBeGreaterThan(4)
    fireEvent.click(view.getByRole('button', { name: /^(.*\s)?Link Brisa$/ }))
    await view.findByText(/No unlinked names/)
    expect(dialog.isConnected).toBe(true)
    expect(
      documentSessionFor(app.state).storeFor('sessions/one.md').value.text,
    ).toBe(
      '# One\n\n[Brisa](../npcs/brisa.md) met Iga at the Keep. Iga waved.\n',
    )
  })

  test('is not in the editor helper menu', async () => {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'sessions/one.md' },
      { title: 'One', placement: 'document' },
    )
    await chooseAction(view, /Edit$/)
    fireEvent.contextMenu(view.getByLabelText('Document markdown'), {
      clientX: 5,
      clientY: 5,
    })
    const labels = contextMenu.value.items.map((item) => item.label)
    expect(labels).not.toContain('Link known names…')
    expect(labels).toContain('Link to document…')
  })
})
