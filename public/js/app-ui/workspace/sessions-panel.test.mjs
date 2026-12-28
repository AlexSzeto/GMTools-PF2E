import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { reorderedIds, SessionsPanel } from './sessions-panel.mjs'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

let sessions
let current
let requests

beforeEach(() => {
  requests = []
  current = 's1'
  sessions = [
    { id: 's1', name: 'Ash on the Water' },
    { id: 's2', name: 'The Kiln Below' },
  ]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const method = init.method ?? 'GET'
      const body = init.body ? JSON.parse(init.body) : undefined
      requests.push({ url, method, body })
      const list = () => Response.json({ sessions, current })
      if (url === '/api/campaign/sessions' && method === 'GET') return list()
      if (url === '/api/campaign/sessions' && method === 'POST') {
        const made = { id: 's3', name: body.name }
        sessions = [...sessions, made]
        return Response.json(made, { status: 201 })
      }
      if (url === '/api/campaign/sessions/order') {
        sessions = body.ids.map((id) => sessions.find((s) => s.id === id))
        return list()
      }
      const one = url.match(/^\/api\/campaign\/sessions\/(.+)$/)
      if (one && method === 'PUT') return Response.json({ id: one[1], ...body })
      if (one && method === 'DELETE') {
        sessions = sessions.filter((s) => s.id !== one[1])
        return list()
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  // showDialog renders outside the test's container.
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

/** The confirmation dialog's button: the last one so named on the page. */
const dialogButton = (view, name) =>
  view.getAllByRole('button', { name }).at(-1)

const leaves = () =>
  [...document.querySelectorAll('[data-sessions-panel] *')]
    .filter((el) => el.children.length === 0)
    .map((el) => el.textContent)

/** Opens a row by its header. */
async function openRow(view, name) {
  fireEvent.click(await view.findByText(name))
}

describe('reorderedIds', () => {
  test('is the new order only when a drag moved the same sessions', () => {
    const rows = (ids) => ids.map((id) => ({ id }))
    expect(reorderedIds(['a', 'b'], rows(['b', 'a']))).toEqual(['b', 'a'])
    expect(reorderedIds(['a', 'b'], rows(['a', 'b']))).toBeNull()
    expect(reorderedIds(['a', 'b'], rows(['a']))).toBeNull()
    expect(
      reorderedIds(['a', 'b'], [{ id: 'b' }, { _localId: 'x' }, { id: 'a' }]),
    ).toEqual(['b', 'a'])
  })
})

describe('Sessions modal', () => {
  test('the footer shows the session and opens the modal', async () => {
    const app = createWorkspace()
    app.state.campaignSession.value = { id: 's1', name: 'Ash on the Water' }
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    const button = view.getByRole('button', { name: /Ash on the Water/ })
    fireEvent.click(button)
    await waitFor(() =>
      expect(app.registry.open.value.map((p) => p.id)).toEqual(['sessions']),
    )
    view.getByRole('dialog', { name: 'Sessions' })
  })

  test('lists the sessions in play order, the current one marked', async () => {
    render(html`<${SessionsPanel} />`)
    await waitFor(() =>
      expect(leaves()).toContain('Ash on the Water (current)'),
    )
    const names = leaves().filter((t) => /Water|Kiln/.test(t))
    expect(names).toEqual(['Ash on the Water (current)', 'The Kiln Below'])
  })

  test('a new session is created by its Create, then a rename of the current one shows in the footer', async () => {
    const state = createWorkspaceState()
    state.campaignSession.value = { id: 's1', name: 'Ash on the Water' }
    const view = render(html`<${SessionsPanel} state=${state} />`)
    fireEvent.click(await view.findByRole('button', { name: 'Add session' }))
    const form = await waitFor(() => {
      const forms = document.querySelectorAll('[data-session-form]')
      expect(forms).toHaveLength(3)
      return forms[2]
    })
    fireEvent.input(within(form).getByLabelText('Name'), {
      target: { value: 'Masks at the Fair' },
    })
    fireEvent.click(
      await waitFor(() =>
        within(form).getByRole('button', { name: /Create$/ }),
      ),
    )
    await waitFor(() =>
      expect(requests).toContainEqual({
        url: '/api/campaign/sessions',
        method: 'POST',
        body: { name: 'Masks at the Fair' },
      }),
    )
    // Already last: no reorder needed.
    expect(requests.some((r) => r.url.endsWith('/order'))).toBe(false)

    await openRow(view, 'Ash on the Water (current)')
    const first = document.querySelector('[data-session-form="s1"]')
    fireEvent.input(within(first).getByLabelText('Name'), {
      target: { value: 'Ash and Water' },
    })
    fireEvent.click(
      await waitFor(() => within(first).getByRole('button', { name: /Save$/ })),
    )
    await waitFor(() =>
      expect(state.campaignSession.value).toEqual({
        id: 's1',
        name: 'Ash and Water',
      }),
    )
  })

  test('Delete asks first, then deletes a session that is not current', async () => {
    const view = render(html`<${SessionsPanel} />`)
    await openRow(view, 'The Kiln Below')
    const form = document.querySelector('[data-session-form="s2"]')
    fireEvent.click(
      await waitFor(() =>
        within(form).getByRole('button', { name: /Delete$/ }),
      ),
    )
    const text = await view.findByText(/favorites and the layouts/)
    expect(text.textContent).not.toMatch(/loads again/)
    fireEvent.click(dialogButton(view, 'Delete'))
    await waitFor(() =>
      expect(requests.at(-1)).toMatchObject({
        url: '/api/campaign/sessions/s2',
        method: 'DELETE',
      }),
    )
    await waitFor(() => expect(leaves()).not.toContain('The Kiln Below'))
  })

  test('deleting the current session leaves the page through leaveWith', async () => {
    const leaveWith = vi.fn(async (change) => change())
    const view = render(html`<${SessionsPanel} leaveWith=${leaveWith} />`)
    await openRow(view, 'Ash on the Water (current)')
    const form = document.querySelector('[data-session-form="s1"]')
    fireEvent.click(
      await waitFor(() =>
        within(form).getByRole('button', { name: /Delete$/ }),
      ),
    )
    const text = await view.findByText(/favorites and the layouts/)
    expect(text.textContent).toMatch(/loads again/)
    fireEvent.click(dialogButton(view, 'Delete'))
    await waitFor(() => expect(leaveWith).toHaveBeenCalledTimes(1))
    expect(requests.at(-1)).toMatchObject({
      url: '/api/campaign/sessions/s1',
      method: 'DELETE',
    })
  })

  test('switch goes to another session, never the current one', async () => {
    const switchTo = vi.fn(async () => {})
    const view = render(html`<${SessionsPanel} switchTo=${switchTo} />`)
    await view.findByText('The Kiln Below')
    const buttons = view.getAllByRole('button', {
      name: 'Switch to this session',
    })
    fireEvent.click(buttons[0])
    fireEvent.click(buttons[1])
    await waitFor(() => expect(switchTo).toHaveBeenCalledTimes(1))
    expect(switchTo).toHaveBeenCalledWith('s2')
  })
})
