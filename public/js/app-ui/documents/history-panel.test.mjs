import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import { documentSessionFor } from './document-session.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'Document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

// History kept on the "server": newest first.
let files
let history
let restores
let nextVersion

beforeEach(() => {
  files = { 'iga.md': '# Iga\n\nNow.\n' }
  history = [
    {
      id: '2026-12-15T20-00-00-000Z--before-restore',
      savedAt: '2026-12-15T20:00:00.000Z',
      reason: 'before-restore',
      size: 20,
      text: '# Iga\n\nYesterday.\n',
    },
    {
      id: '2026-12-14T09-30-00-000Z--earlier',
      savedAt: '2026-12-14T09:30:00.000Z',
      reason: 'earlier',
      size: 19,
      text: '# Iga\n\nLast week.\n',
    },
  ]
  restores = []
  nextVersion = 1
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      if (u.pathname === '/api/campaign/documents/content') {
        if (init.method === 'PUT') {
          files[path] = init.body
          nextVersion += 1
          return Response.json({
            path,
            label: 'Iga',
            version: `v${nextVersion}`,
          })
        }
        return new Response(files[path], {
          headers: { ETag: `"v${nextVersion}"` },
        })
      }
      if (u.pathname === '/api/campaign/documents/history') {
        return Response.json(
          history.map(({ text, ...entry }) => ({
            ...entry,
            chars: [...text].length,
          })),
        )
      }
      if (u.pathname === '/api/campaign/documents/history/content') {
        const entry = history.find((e) => e.id === u.searchParams.get('id'))
        return entry
          ? new Response(entry.text)
          : Response.json({ error: 'No such version' }, { status: 404 })
      }
      if (u.pathname === '/api/campaign/documents/history/restore') {
        const body = JSON.parse(init.body)
        restores.push(body)
        const entry = history.find((e) => e.id === body.id)
        const undo = `2026-12-15T21-00-0${restores.length}-000Z--before-restore`
        history.unshift({
          id: undo,
          savedAt: '2026-12-15T21:00:00.000Z',
          reason: 'before-restore',
          size: files[body.path].length,
          text: files[body.path],
        })
        files[body.path] = entry.text
        nextVersion += 1
        return Response.json({
          path: body.path,
          label: 'Iga',
          version: `v${nextVersion}`,
          text: entry.text,
          undo,
        })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

async function open() {
  const app = createWorkspace({ extensions: [documentsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
  await view.findByText('Now.')
  return { ...app, view }
}

async function openHistory(view) {
  await chooseAction(view, /History…$/)
  return view.findByText(/keeps a version of this document/)
}

describe('document history', () => {
  test("a document's actions menu opens its history, newest first", async () => {
    const { view } = await open()
    await openHistory(view)
    const list = await view.findByRole('list', { name: 'Kept versions' })
    const rows = [...list.querySelectorAll('small')].map((s) => s.textContent)
    // Reason · characters · size.
    expect(rows[0]).toBe('Before a restore · 18ch · 20b')
    expect(rows[1]).toMatch(/^Earlier version · 18ch · /)
  })

  test('Restore puts the chosen version back in the document', async () => {
    const { view, state } = await open()
    await openHistory(view)
    const list = await view.findByRole('list', { name: 'Kept versions' })
    fireEvent.click(list.querySelectorAll('button')[1])
    await waitFor(() =>
      expect(
        document.querySelector('[data-history-preview]')?.textContent,
      ).toBe('# Iga\n\nLast week.\n'),
    )
    expect(
      view.getByText('Restore This Version').closest('[data-modal-actions]')
        .style.marginTop,
    ).toBe('16px')
    fireEvent.click(view.getByText('Restore This Version'))
    await view.findByText('Last week.')
    expect(restores).toEqual([
      { path: 'iga.md', id: '2026-12-14T09-30-00-000Z--earlier' },
    ])
    const session = documentSessionFor(state)
    expect(session.statusFor('iga.md').value.status).toBe('saved')
    // Undo restore brings the replaced text back.
    fireEvent.click(await view.findByText('Undo Restore'))
    await waitFor(() => expect(restores).toHaveLength(2))
    expect(restores[1].id).toMatch(/--before-restore$/)
    await waitFor(() =>
      expect(session.storeFor('iga.md').value.text).toBe('# Iga\n\nNow.\n'),
    )
  })

  test('pending edits are saved before a restore', async () => {
    const { view, state } = await open()
    documentSessionFor(state).update('iga.md', '# Iga\n\nTyped just now.\n')
    await openHistory(view)
    const list = await view.findByRole('list', { name: 'Kept versions' })
    fireEvent.click(list.querySelectorAll('button')[0])
    await waitFor(() =>
      expect(
        view.getByText('Restore This Version').closest('button').disabled,
      ).toBe(false),
    )
    fireEvent.click(view.getByText('Restore This Version'))
    await waitFor(() => expect(restores).toHaveLength(1))
    // The typed text reached the server first, so the restore kept it.
    expect(history[0].text).toBe('# Iga\n\nTyped just now.\n')
  })

  test('a document with no kept versions says so', async () => {
    history = []
    const { view } = await open()
    await openHistory(view)
    await view.findByText(/No earlier versions/)
  })
})
