import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import { createDocumentSession } from './document-session.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'

// A small server: each document has a text and a version that changes on
// every write, and a save from another version is refused with 409.
let files
let versions
let requests
let nextVersion

function serverWrite(path, text) {
  files[path] = text
  nextVersion += 1
  versions[path] = `v${nextVersion}`
}

beforeEach(() => {
  files = {}
  versions = {}
  requests = []
  nextVersion = 0
  serverWrite('iga.md', '# Iga\n\nA dwarf priest.\n')
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      const ifMatch = init.headers?.['If-Match'] ?? null
      requests.push({
        method: init.method ?? 'GET',
        url: u.pathname,
        path,
        force: u.searchParams.get('force'),
        ifMatch,
        body: init.body,
      })
      if (u.pathname === '/api/campaign/documents/content') {
        if (init.method === 'PUT') {
          const force = u.searchParams.get('force') === '1'
          if (!force && ifMatch !== `"${versions[path]}"`) {
            return Response.json(
              {
                error: 'changed',
                conflict: true,
                text: files[path],
                version: versions[path],
              },
              { status: 409 },
            )
          }
          serverWrite(path, init.body)
          return Response.json({
            path,
            label: init.body.match(/^# (.+)$/m)?.[1] ?? path,
            version: versions[path],
          })
        }
        return new Response(files[path], {
          status: 200,
          headers: { ETag: `"${versions[path]}"` },
        })
      }
      if (u.pathname === '/api/campaign/documents/copy') {
        const copyPath = path.replace(/\.md$/, '-copy.md')
        serverWrite(copyPath, init.body)
        return Response.json(
          { path: copyPath, label: 'Iga (copy)', version: versions[copyPath] },
          { status: 201 },
        )
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const puts = () => requests.filter((r) => r.method === 'PUT')

function sessionWithColumn() {
  const state = createWorkspaceState()
  state.columns.value = [
    { id: 'c', target: { kind: 'document', path: 'iga.md' }, role: 'document' },
  ]
  return { state, session: createDocumentSession({ state, delay: 60_000 }) }
}

describe('versioned saves', () => {
  test('a save names the version it was edited from, then the new one', async () => {
    const { session } = sessionWithColumn()
    await session.load('iga.md')
    session.update('iga.md', '# Iga\n\nFirst edit.\n')
    await session.save('iga.md')
    session.update('iga.md', '# Iga\n\nSecond edit.\n')
    await session.save('iga.md')
    expect(puts().map((r) => r.ifMatch)).toEqual(['"v1"', '"v2"'])
    expect(files['iga.md']).toBe('# Iga\n\nSecond edit.\n')
  })

  test('an edit made during a save is saved right after it', async () => {
    const { session } = sessionWithColumn()
    await session.load('iga.md')
    session.update('iga.md', 'one')
    const first = session.save('iga.md')
    await waitFor(() => expect(puts()).toHaveLength(1))
    session.update('iga.md', 'two')
    const second = session.save('iga.md')
    await Promise.all([first, second])
    // Run one after another, each from the version the one before saved.
    expect(puts().map((r) => [r.body, r.ifMatch])).toEqual([
      ['one', '"v1"'],
      ['two', '"v2"'],
    ])
  })

  test('a refused save lists the conflict and stops saving', async () => {
    const { session } = sessionWithColumn()
    const seen = []
    session.onConflict((path) => seen.push(path))
    await session.load('iga.md')
    serverWrite('iga.md', '# Iga\n\nChanged on the laptop.\n')
    session.update('iga.md', '# Iga\n\nMy edit.\n')
    await session.save('iga.md')
    expect(session.conflicts.value).toEqual(['iga.md'])
    expect(session.conflictFor('iga.md')).toEqual({
      text: '# Iga\n\nChanged on the laptop.\n',
      version: 'v2',
    })
    expect(seen).toEqual(['iga.md'])
    session.update('iga.md', '# Iga\n\nMy edit, longer.\n')
    await session.save('iga.md')
    expect(puts()).toHaveLength(1)
    // Editing on asks again.
    expect(seen).toEqual(['iga.md', 'iga.md'])
    expect(files['iga.md']).toBe('# Iga\n\nChanged on the laptop.\n')
  })

  test('Keep the Saved Version shows the server text and saves nothing', async () => {
    const { session } = sessionWithColumn()
    await session.load('iga.md')
    serverWrite('iga.md', 'Server text')
    session.update('iga.md', 'Mine')
    await session.save('iga.md')
    session.keepServer('iga.md')
    expect(session.storeFor('iga.md').value.text).toBe('Server text')
    expect(session.conflicts.value).toEqual([])
    await session.save('iga.md')
    expect(puts()).toHaveLength(1)
    // Later edits save from the server's version.
    session.update('iga.md', 'Server text, edited')
    await session.save('iga.md')
    expect(puts().at(-1).ifMatch).toBe('"v2"')
    expect(files['iga.md']).toBe('Server text, edited')
  })

  test('Overwrite with Mine forces the save', async () => {
    const { session } = sessionWithColumn()
    await session.load('iga.md')
    serverWrite('iga.md', 'Server text')
    session.update('iga.md', 'Mine')
    await session.save('iga.md')
    await session.overwrite('iga.md')
    expect(puts().at(-1)).toMatchObject({ force: '1', body: 'Mine' })
    expect(files['iga.md']).toBe('Mine')
    expect(session.conflicts.value).toEqual([])
  })

  test('Save Mine as a Copy posts my text and shows the server text', async () => {
    const { state, session } = sessionWithColumn()
    await session.load('iga.md')
    serverWrite('iga.md', 'Server text')
    session.update('iga.md', 'Mine')
    await session.save('iga.md')
    const copy = await session.saveCopy('iga.md')
    expect(copy.path).toBe('iga-copy.md')
    expect(files['iga-copy.md']).toBe('Mine')
    expect(files['iga.md']).toBe('Server text')
    expect(session.storeFor('iga.md').value.text).toBe('Server text')
    expect(state.documents.value.some((d) => d.path === 'iga-copy.md')).toBe(
      true,
    )
  })

  test('a document in conflict is kept when its column closes', async () => {
    const { state, session } = sessionWithColumn()
    await session.load('iga.md')
    serverWrite('iga.md', 'Server text')
    session.update('iga.md', 'Mine')
    await session.save('iga.md')
    state.columns.value = []
    await waitFor(() => expect(session.conflictFor('iga.md')).not.toBeNull())
    expect(session.storeFor('iga.md').value.text).toBe('Mine')
  })
})

describe('conflict modal', () => {
  async function openConflict() {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await view.findByText('A dwarf priest.')
    serverWrite('iga.md', '# Iga\n\nChanged on the laptop.\n')
    const session = (await import('./document-session.mjs')).documentSessionFor(
      app.state,
    )
    session.update('iga.md', '# Iga\n\nMy edit.\n')
    await session.save('iga.md')
    await view.findByText(/was changed somewhere else/)
    return { ...app, view, session }
  }

  test('opens on a refused save and keeps the saved version', async () => {
    const { view, session } = await openConflict()
    fireEvent.click(view.getByText('Keep the Saved Version'))
    await view.findByText('Changed on the laptop.')
    expect(session.conflicts.value).toEqual([])
    await waitFor(() =>
      expect(view.queryByText(/was changed somewhere else/)).toBeNull(),
    )
  })

  test('Overwrite with Mine writes my text', async () => {
    const { view } = await openConflict()
    expect(
      view.getByText('Overwrite with Mine').closest('[data-modal-actions]')
        .style.marginTop,
    ).toBe('16px')
    fireEvent.click(view.getByText('Overwrite with Mine'))
    await waitFor(() => expect(files['iga.md']).toBe('# Iga\n\nMy edit.\n'))
    expect(puts().at(-1).force).toBe('1')
  })

  test('Save Mine as a Copy opens the copy beside the document', async () => {
    const { view, state } = await openConflict()
    fireEvent.click(view.getByText('Save Mine as a Copy'))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.target.path)).toEqual([
        'iga.md',
        'iga-copy.md',
      ]),
    )
    expect(files['iga-copy.md']).toBe('# Iga\n\nMy edit.\n')
  })
})
