import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { rowDragType } from './item-table.mjs'
import { SessionsPanel } from './sessions-panel.mjs'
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
    { id: 's4', name: 'Death on the Horizon' },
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

const row = (name) => document.querySelector(`[data-item="${name}"]`)
const names = () =>
  [...document.querySelectorAll('[data-item]')].map((el) => el.dataset.item)

/** Renders the panel and waits for its rows. */
async function open(props = {}) {
  const view = render(html`<${SessionsPanel} ...${props} />`)
  await waitFor(() => expect(names()).toHaveLength(sessions.length))
  return view
}

/** A row drag's data, as ItemTable's rows carry it. */
function dragOf(id) {
  const data = {
    [rowDragType('sessions')]: JSON.stringify({ id, list: 'items' }),
  }
  return {
    types: Object.keys(data),
    getData: (type) => data[type] ?? '',
    setData: () => {},
    dropEffect: 'move',
    effectAllowed: 'move',
  }
}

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

  test('a table of the sessions in play order, the current one marked with the chevron', async () => {
    await open()
    expect(names()).toEqual([
      'Ash on the Water',
      'The Kiln Below',
      'Death on the Horizon',
    ])
    const table = document.querySelector('[role="table"]')
    expect(
      [...table.querySelectorAll('[role="columnheader"]')].map((h) =>
        h.textContent.trim(),
      ),
    ).toContain('Session')
    expect(row('Ash on the Water').getAttribute('aria-current')).toBe('true')
    // The chevron is in the current row's first cell only.
    expect(
      row('Ash on the Water').querySelector('.marker').children.length,
    ).toBeGreaterThan(0)
    expect(
      row('The Kiln Below').querySelector('.marker').children,
    ).toHaveLength(0)
    expect(row('The Kiln Below').hasAttribute('aria-current')).toBe(false)
    // No badges, forms or switch buttons.
    expect(document.body.textContent).not.toMatch(/\(current\)|Save|Revert/)
    expect(
      [...document.querySelectorAll('button')].filter((b) =>
        /^Switch to/.test(b.getAttribute('aria-label') ?? ''),
      ),
    ).toEqual([])
  })

  test('a click on a row switches to it; the current row does nothing', async () => {
    const switchTo = vi.fn(async () => {})
    await open({ switchTo })
    fireEvent.click(row('Ash on the Water'))
    expect(switchTo).not.toHaveBeenCalled()
    fireEvent.click(row('The Kiln Below'))
    await waitFor(() => expect(switchTo).toHaveBeenCalledWith('s2'))
    // A click on a row's controls does not switch.
    fireEvent.click(
      row('Death on the Horizon').querySelector('[data-field="name"]'),
    )
    expect(switchTo).toHaveBeenCalledTimes(1)
  })

  test('a failed switch says so', async () => {
    await open({
      switchTo: async () => {
        throw new Error('Save first')
      },
    })
    fireEvent.click(row('The Kiln Below'))
    await screenFind(/Could not switch to The Kiln Below: Save first/)
  })

  test('a name edits in place: Enter keeps it, Escape drops it; the current one shows in the footer', async () => {
    const state = createWorkspaceState()
    state.campaignSession.value = { id: 's1', name: 'Ash on the Water' }
    await open({ state })
    fireEvent.click(
      row('Ash on the Water').querySelector('[data-field="name"]'),
    )
    const field = await waitFor(() => {
      const el = document.querySelector('[data-field-input="name"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(document.activeElement).toBe(field)
    fireEvent.input(field, { target: { value: 'Ash and Cinders' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.focusOut(field)
    await waitFor(() => expect(names()[0]).toBe('Ash and Cinders'))
    expect(requests.at(-1)).toMatchObject({
      url: '/api/campaign/sessions/s1',
      method: 'PUT',
      body: { name: 'Ash and Cinders' },
    })
    expect(state.campaignSession.value.name).toBe('Ash and Cinders')
    const puts = requests.length
    fireEvent.click(row('The Kiln Below').querySelector('[data-field="name"]'))
    const second = await waitFor(() =>
      document.querySelector('[data-field-input="name"]'),
    )
    fireEvent.input(second, { target: { value: 'Nope' } })
    fireEvent.keyDown(second, { key: 'Escape' })
    await waitFor(() =>
      expect(document.querySelector('[data-field-input="name"]')).toBe(null),
    )
    expect(names()[1]).toBe('The Kiln Below')
    expect(requests).toHaveLength(puts)
  })

  test('typing a name in the last row and pressing Enter adds it at the end', async () => {
    await open()
    const field = document.querySelector('[data-add-field]')
    expect(field.placeholder).toBe('new session')
    fireEvent.input(field, { target: { value: 'Into the Caldera' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(names().at(-1)).toBe('Into the Caldera'))
    expect(requests.at(-1)).toMatchObject({
      url: '/api/campaign/sessions',
      method: 'POST',
      body: { name: 'Into the Caldera' },
    })
    await waitFor(() => expect(field.value).toBe(''))
    // There is no add button.
    expect(
      document.querySelector('[data-sessions-panel] button[aria-label*="Add"]'),
    ).toBe(null)
  })

  test('the trash asks first; the current session has none', async () => {
    const view = await open()
    expect(row('Ash on the Water').querySelector('[data-delete]')).toBe(null)
    fireEvent.click(row('The Kiln Below').querySelector('[data-delete]'))
    fireEvent.click(dialogButton(view, 'Cancel'))
    await new Promise((r) => setTimeout(r, 0))
    expect(names()).toContain('The Kiln Below')
    fireEvent.click(row('The Kiln Below').querySelector('[data-delete]'))
    await view.findByText(
      /Its favorites and the layouts kept for it go with it/,
    )
    fireEvent.click(dialogButton(view, 'Delete'))
    await waitFor(() => expect(names()).not.toContain('The Kiln Below'))
    expect(requests.at(-1)).toMatchObject({
      url: '/api/campaign/sessions/s2',
      method: 'DELETE',
    })
  })

  test('the last session left has no trash', async () => {
    sessions = [{ id: 's1', name: 'Ash on the Water' }]
    await open()
    expect(document.querySelector('[data-delete]')).toBe(null)
  })

  test('dragging a row onto another takes its slot and stores the order', async () => {
    await open()
    const drag = dragOf('s1')
    fireEvent.dragOver(row('Death on the Horizon'), { dataTransfer: drag })
    await waitFor(() =>
      expect(row('Death on the Horizon').dataset.drop).toBe('over'),
    )
    fireEvent.drop(row('Death on the Horizon'), { dataTransfer: drag })
    await waitFor(() =>
      expect(names()).toEqual([
        'The Kiln Below',
        'Death on the Horizon',
        'Ash on the Water',
      ]),
    )
    expect(requests.at(-1)).toMatchObject({
      url: '/api/campaign/sessions/order',
      method: 'PUT',
      body: { ids: ['s2', 's4', 's1'] },
    })
    // Back up to the top by the first row.
    fireEvent.drop(row('The Kiln Below'), { dataTransfer: dragOf('s1') })
    await waitFor(() => expect(names()[0]).toBe('Ash on the Water'))
  })
})

/** Waits for text anywhere on the page. */
const screenFind = (text) =>
  waitFor(() => expect(document.body.textContent).toMatch(text))
