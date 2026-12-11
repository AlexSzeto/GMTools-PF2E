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
import { helpersFor } from './index.mjs'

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
    fireEvent.click(await view.findByText('Edit'))
    const editor = view.getByLabelText('Document markdown')
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Link known names…$/ }),
    )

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
})
