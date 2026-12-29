import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { CampaignsPanel } from './campaigns-panel.mjs'
import { switchAndReload } from './leave-workspace.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

let campaigns
let requests

beforeEach(() => {
  requests = []
  campaigns = {
    current: 'shadow-of-ashes',
    campaigns: [
      { id: 'abomination-vaults', name: 'Abomination Vaults', description: '' },
      { id: 'shadow-of-ashes', name: 'Shadow of Ashes', description: 'Ash' },
    ],
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const body = init.body ? JSON.parse(init.body) : undefined
      requests.push({ url, method: init.method ?? 'GET', body })
      if (url === '/api/campaigns' && !init.method)
        return Response.json(campaigns)
      if (url === '/api/campaigns' && init.method === 'POST') {
        return Response.json({ id: 'kingmaker', ...body }, { status: 201 })
      }
      if (url.startsWith('/api/campaigns/') && init.method === 'PUT') {
        return Response.json({ id: url.split('/').pop(), ...body })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const row = (name) => document.querySelector(`[data-item="${name}"]`)
const names = () =>
  [...document.querySelectorAll('[data-item]')].map((el) => el.dataset.item)

async function open(props = {}) {
  const view = render(html`<${CampaignsPanel} ...${props} />`)
  await waitFor(() => expect(names()).toHaveLength(2))
  return view
}

/** Clicks a row's label for `key`, types `text` and presses Enter. */
async function editInPlace(name, key, text) {
  fireEvent.click(row(name).querySelector(`[data-field="${key}"]`))
  const field = await waitFor(() => {
    const el = document.querySelector(`[data-field-input="${key}"]`)
    expect(el).toBeTruthy()
    return el
  })
  fireEvent.input(field, { target: { value: text } })
  fireEvent.keyDown(field, { key: 'Enter' })
  fireEvent.focusOut(field)
}

describe('Campaigns modal', () => {
  test('a table of the campaigns, the current one with the chevron', async () => {
    await open()
    expect(names()).toEqual(['Abomination Vaults', 'Shadow of Ashes'])
    expect(row('Shadow of Ashes').getAttribute('aria-current')).toBe('true')
    expect(
      row('Shadow of Ashes').querySelector('.marker').children.length,
    ).toBeGreaterThan(0)
    expect(row('Abomination Vaults').hasAttribute('aria-current')).toBe(false)
    // A blank description shows its name, as the homebrew editor does.
    const blank = row('Abomination Vaults').querySelector(
      '[data-field="description"]',
    )
    expect(blank.textContent.trim()).toBe('description')
    expect(blank.className).toContain('blank')
    // No delete, no reorder, no forms.
    expect(document.querySelector('[data-delete]')).toBe(null)
    expect(document.body.textContent).not.toMatch(/\(current\)|Save|Revert/)
  })

  test('typing a name in the last row and pressing Enter makes a campaign', async () => {
    await open()
    const field = document.querySelector('[data-add-field]')
    expect(field.placeholder).toBe('new campaign')
    fireEvent.input(field, { target: { value: 'Kingmaker' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() =>
      expect(requests.at(-1)).toEqual({
        url: '/api/campaigns',
        method: 'POST',
        body: { name: 'Kingmaker', description: '' },
      }),
    )
    await waitFor(() => expect(names()).toContain('Kingmaker'))
  })

  test('the name and description edit in place; the open one renames the top menu', async () => {
    const state = createWorkspaceState()
    state.campaign.value = { name: 'Shadow of Ashes', description: 'Ash' }
    await open({ state })
    await editInPlace('Abomination Vaults', 'description', 'Levels 1 to 10')
    await waitFor(() =>
      expect(requests.at(-1)).toEqual({
        url: '/api/campaigns/abomination-vaults',
        method: 'PUT',
        body: { name: 'Abomination Vaults', description: 'Levels 1 to 10' },
      }),
    )
    await editInPlace('Shadow of Ashes', 'name', 'Ashes of Cinderford')
    await waitFor(() => expect(names()).toContain('Ashes of Cinderford'))
    expect(state.campaign.value.name).toBe('Ashes of Cinderford')
  })

  test('a click on a row switches to it, never to the current one', async () => {
    const switchTo = vi.fn(async () => {})
    await open({ switchTo })
    fireEvent.click(row('Shadow of Ashes'))
    fireEvent.click(row('Abomination Vaults'))
    await waitFor(() => expect(switchTo).toHaveBeenCalledTimes(1))
    expect(switchTo).toHaveBeenCalledWith('abomination-vaults')
  })
})

describe('switchAndReload', () => {
  test('saves the layout, stops it saving, switches and reloads', async () => {
    const order = []
    const session = {
      flush: async () => order.push('flush'),
      stop: () => order.push('stop'),
      start: () => order.push('start'),
    }
    await switchAndReload(async () => order.push('switch'), {
      state: createWorkspaceState(),
      session,
      reload: () => order.push('reload'),
    })
    expect(order).toEqual(['flush', 'stop', 'switch', 'reload'])
  })

  test('a failed switch keeps the layout saving and does not reload', async () => {
    const order = []
    const session = {
      flush: async () => {},
      stop: () => order.push('stop'),
      start: () => order.push('start'),
    }
    await expect(
      switchAndReload(
        async () => {
          throw new Error('nope')
        },
        {
          state: createWorkspaceState(),
          session,
          reload: () => order.push('reload'),
        },
      ),
    ).rejects.toThrow('nope')
    expect(order).toEqual(['stop', 'start'])
  })
})
