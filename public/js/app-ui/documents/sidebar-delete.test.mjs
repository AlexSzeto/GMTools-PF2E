import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { documentsFor } from './index.mjs'

let deletes

beforeEach(() => {
  deletes = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      if (init.method === 'DELETE') {
        deletes.push(url)
        return new Response(null, { status: 204 })
      }
      return Response.json([])
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  // showDialog renders outside the test's container.
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

function shell() {
  const app = createWorkspace({ extensions: [documentsFor] })
  app.state.upsertDocument({ path: 'ferry.md', label: 'The Ferry' })
  app.state.upsertDocument({ path: 'iga.md', label: 'Iga' })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return { app, view }
}

const sidebarEntry = (view, label) =>
  [...view.container.querySelectorAll('[data-documents-list] li')]
    .find((li) => li.textContent.includes(label))
    .querySelector('[data-target]')

async function rightClick(view, label) {
  fireEvent.contextMenu(sidebarEntry(view, label))
  return (await view.findAllByRole('menuitem')).map((item) =>
    item.textContent.trim(),
  )
}

/** The dialog's button: the last one so named on the page. */
const dialogButton = (view, name) =>
  view.getAllByRole('button', { name }).at(-1)

describe('Delete in the documents sidebar', () => {
  test('the document menu lists Delete last, after a divider', async () => {
    const { view } = shell()
    const items = await rightClick(view, 'The Ferry')
    expect(items.at(-1)).toMatch(/Delete$/)
    expect(items.slice(0, -1).some((text) => /Delete/.test(text))).toBe(false)
    const separator = view.getByRole('separator')
    expect(separator.nextElementSibling.textContent).toMatch(/Delete$/)
  })

  test('Cancel in the confirmation deletes nothing', async () => {
    const { app, view } = shell()
    await rightClick(view, 'The Ferry')
    fireEvent.click(view.getByRole('menuitem', { name: /Delete/ }))
    expect(await view.findByText(/Delete The Ferry\?/)).toBeTruthy()
    fireEvent.click(dialogButton(view, 'Cancel'))
    await waitFor(() =>
      expect(view.queryByText(/Delete The Ferry\?/)).toBeNull(),
    )
    expect(deletes).toEqual([])
    expect(app.state.documents.value.map((d) => d.path)).toContain('ferry.md')
  })

  test('Delete in the confirmation deletes it and it leaves the sidebar', async () => {
    const { app, view } = shell()
    await rightClick(view, 'The Ferry')
    fireEvent.click(view.getByRole('menuitem', { name: /Delete/ }))
    await view.findByText(/Delete The Ferry\?/)
    fireEvent.click(dialogButton(view, 'Delete'))
    await waitFor(() =>
      expect(deletes).toEqual(['/api/campaign/documents?path=ferry.md']),
    )
    await waitFor(() =>
      expect(app.state.documents.value.map((d) => d.path)).toEqual(['iga.md']),
    )
    expect(view.container.textContent).not.toContain('The Ferry')
  })

  test('a document link anywhere else does not list Delete', () => {
    const { app } = shell()
    const target = { kind: 'document', path: 'ferry.md' }
    const labels = (where) =>
      app.links.getLinkActions(target, where).map((a) => a.label)
    expect(labels()).not.toContain('Delete')
    expect(labels({ place: 'sidebar' })).toContain('Delete')
  })
})
