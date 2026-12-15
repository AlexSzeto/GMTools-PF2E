import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import { SAVE_STATUSES, createDocumentSession } from './document-session.mjs'
import {
  SAVE_STATUS_ICON,
  SAVE_STATUS_TEXT,
  saveStatusColor,
} from './save-status.mjs'
import { ICON_MAP } from '../../custom-ui/layout/icon.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'

let files
let answer // what the next PUT does: 'ok' | 'error' | 'offline' | 'missing' | 'conflict'
let puts
let notices

beforeEach(() => {
  files = { 'iga.md': '# Iga\n\nA dwarf priest.\n' }
  answer = 'ok'
  puts = []
  notices = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      if (u.pathname !== '/api/campaign/documents/content') {
        return Response.json({}, { status: 404 })
      }
      if (init.method !== 'PUT') {
        return new Response(files[path], { headers: { ETag: '"v1"' } })
      }
      puts.push(init.body)
      if (answer === 'offline') throw new TypeError('Failed to fetch')
      if (answer === 'error')
        return Response.json({ error: 'disk on fire' }, { status: 500 })
      if (answer === 'conflict')
        return Response.json(
          {
            error: 'The document changed',
            conflict: true,
            version: 'v9',
            text: 'Changed elsewhere',
          },
          { status: 409 },
        )
      if (answer === 'missing')
        return Response.json({ error: 'No such document' }, { status: 404 })
      files[path] = init.body
      return Response.json({ path, label: 'Iga', version: 'v2' })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const state = createWorkspaceState()
  const notify = state.notify
  state.notify = (message, options) => {
    notices.push(message)
    return notify(message, options)
  }
  state.columns.value = [
    { id: 'c', target: { kind: 'document', path: 'iga.md' }, role: 'document' },
  ]
  const session = createDocumentSession({ state, delay: 1000 })
  const status = () => session.statusFor('iga.md').value.status
  return { state, session, status }
}

describe('save status', () => {
  test('moves from unsaved to saving to saved', async () => {
    const { session, status } = setup()
    await session.load('iga.md')
    expect(status()).toBe('saved')
    const seen = []
    session.statusFor('iga.md').subscribe((value) => seen.push(value.status))
    session.update('iga.md', 'Edited')
    expect(status()).toBe('unsaved')
    expect(session.hasUnsaved()).toBe(true)
    await session.save('iga.md')
    expect(seen.filter((s, i) => s !== seen[i - 1])).toEqual([
      ...(seen[0] === 'saved' ? ['saved'] : []),
      'unsaved',
      'saving',
      'saved',
    ])
    expect(session.hasUnsaved()).toBe(false)
    // No "Saved" toast: the header shows it.
    expect(notices).toEqual([])
  })

  test('going back to the saved text is saved again', async () => {
    const { session, status } = setup()
    await session.load('iga.md')
    session.update('iga.md', 'Edited')
    session.update('iga.md', '# Iga\n\nA dwarf priest.\n')
    expect(status()).toBe('saved')
  })

  test('a server error is failed and retries by itself', async () => {
    vi.useFakeTimers()
    const { session, status } = setup()
    await session.load('iga.md')
    answer = 'error'
    session.update('iga.md', 'Edited')
    await vi.advanceTimersByTimeAsync(1000)
    expect(puts).toHaveLength(1)
    expect(status()).toBe('failed')
    expect(session.statusFor('iga.md').value.message).toBe('disk on fire')
    // Editing on while it fails keeps showing the failure.
    session.update('iga.md', 'Edited more')
    expect(status()).toBe('failed')
    await vi.advanceTimersByTimeAsync(2000)
    expect(puts).toHaveLength(2)
    answer = 'ok'
    await vi.advanceTimersByTimeAsync(4000)
    expect(puts).toHaveLength(3)
    expect(status()).toBe('saved')
    expect(files['iga.md']).toBe('Edited more')
    // One notice for the run of failures, not one per try.
    expect(notices).toHaveLength(1)
  })

  test('no answer at all is offline, and coming back online retries at once', async () => {
    vi.useFakeTimers()
    const { session, status } = setup()
    await session.load('iga.md')
    answer = 'offline'
    session.update('iga.md', 'Edited')
    await vi.advanceTimersByTimeAsync(1000)
    expect(status()).toBe('offline')
    answer = 'ok'
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(status()).toBe('saved')
    expect(puts).toHaveLength(2)
  })

  test('an edit while offline keeps showing Offline', async () => {
    vi.useFakeTimers()
    const { session, status } = setup()
    await session.load('iga.md')
    answer = 'offline'
    session.update('iga.md', 'Edited')
    await vi.advanceTimersByTimeAsync(1000)
    session.update('iga.md', 'Edited more')
    expect(status()).toBe('offline')
  })

  test('a refusal that retrying cannot fix is not retried', async () => {
    vi.useFakeTimers()
    const { session, status } = setup()
    await session.load('iga.md')
    answer = 'missing'
    session.update('iga.md', 'Edited')
    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(puts).toHaveLength(1)
    expect(status()).toBe('failed')
  })

  test('a conflict is failed until the GM chooses', async () => {
    const { session, status } = setup()
    await session.load('iga.md')
    answer = 'conflict'
    session.update('iga.md', 'Edited')
    await session.save('iga.md')
    expect(status()).toBe('failed')
    expect(session.statusFor('iga.md').value.message).toBe(
      'Changed somewhere else',
    )
    session.keepServer('iga.md')
    await waitFor(() => expect(status()).toBe('saved'))
  })
})

describe('in the workspace', () => {
  async function open() {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    await view.findByText('A dwarf priest.')
    return { ...app, view }
  }

  test('the document column header shows the status as an icon', async () => {
    const { view, state } = await open()
    const status = view.getByRole('status')
    expect(status.closest('header')).not.toBeNull()
    expect(status.getAttribute('aria-label')).toBe('Saved')
    // Material Symbols draws the icon from its name.
    expect(status.textContent).toBe('check_circle')
    const { documentSessionFor } = await import('./document-session.mjs')
    const session = documentSessionFor(state)
    session.update('iga.md', 'Edited')
    await waitFor(() =>
      expect(view.getByRole('status').getAttribute('aria-label')).toBe(
        'Unsaved',
      ),
    )
    expect(view.getByRole('status').textContent).toBe('pending')
    // Let the edit save, so this workspace's unload guard is idle again.
    await waitFor(() => expect(session.hasUnsaved()).toBe(false))
  })

  test('closing the tab asks first only while something is unsaved', async () => {
    const { state } = await open()
    const { documentSessionFor } = await import('./document-session.mjs')
    const session = documentSessionFor(state)
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(unload()).toBe(false)
    session.update('iga.md', 'Edited')
    expect(unload()).toBe(true)
    await waitFor(() => expect(files['iga.md']).toBe('Edited'))
    await waitFor(() => expect(session.hasUnsaved()).toBe(false))
    expect(unload()).toBe(false)
  })
})

describe('save status icons', () => {
  test('each status has a mapped icon and a word', () => {
    for (const status of SAVE_STATUSES) {
      expect(ICON_MAP[SAVE_STATUS_ICON[status]]).toBeTruthy()
      expect(SAVE_STATUS_TEXT[status]).toBeTruthy()
    }
    expect(SAVE_STATUS_ICON).toMatchObject({
      saved: 'check-circle',
      saving: 'sync',
      unsaved: 'dots-circle',
      failed: 'exclamation-circle',
      offline: 'unlink',
    })
  })

  test('only failed and offline are drawn in the danger colour', () => {
    const theme = currentTheme.value
    for (const status of ['failed', 'offline']) {
      expect(saveStatusColor(status, theme)).toBe(
        theme.colors.danger.background,
      )
    }
    for (const status of ['saved', 'saving', 'unsaved']) {
      expect(saveStatusColor(status, theme)).toBe(theme.colors.text.secondary)
    }
  })
})
