import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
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

const titles = () =>
  [...document.querySelectorAll('[data-campaigns-panel] *')]
    .filter((el) => el.children.length === 0)
    .map((el) => el.textContent)

describe('Campaigns modal', () => {
  test('lists the campaigns, the current one marked', async () => {
    render(html`<${CampaignsPanel} />`)
    await waitFor(() => expect(titles()).toContain('Shadow of Ashes (current)'))
    expect(titles()).toContain('Abomination Vaults')
  })

  test('a new campaign is created by its Save', async () => {
    const view = render(html`<${CampaignsPanel} />`)
    fireEvent.click(await view.findByRole('button', { name: 'Add campaign' }))
    const form = await waitFor(() => {
      const forms = document.querySelectorAll('[data-campaign-form]')
      expect(forms).toHaveLength(3)
      return forms[2]
    })
    const create = await waitFor(() =>
      within(form).getByRole('button', { name: /Create$/ }),
    )
    expect(create.disabled).toBe(true)
    fireEvent.input(within(form).getByLabelText('Name'), {
      target: { value: 'Kingmaker' },
    })
    fireEvent.click(create)
    await waitFor(() =>
      expect(requests.at(-1)).toEqual({
        url: '/api/campaigns',
        method: 'POST',
        body: { name: 'Kingmaker', description: '' },
      }),
    )
    await waitFor(() => expect(titles()).toContain('Kingmaker'))
  })

  test('an edit saves with PUT and enables Revert until saved', async () => {
    const view = render(html`<${CampaignsPanel} />`)
    // A row opens by its header.
    fireEvent.click(await view.findByText('Abomination Vaults'))
    const form = document.querySelector(
      '[data-campaign-form="abomination-vaults"]',
    )
    const revert = await waitFor(() =>
      within(form).getByRole('button', { name: /Revert$/ }),
    )
    expect(revert.disabled).toBe(true)
    fireEvent.input(within(form).getByLabelText('Description'), {
      target: { value: 'Levels 1 to 10' },
    })
    expect(revert.disabled).toBe(false)
    fireEvent.click(within(form).getByRole('button', { name: /Save$/ }))
    await waitFor(() =>
      expect(requests.at(-1)).toEqual({
        url: '/api/campaigns/abomination-vaults',
        method: 'PUT',
        body: { name: 'Abomination Vaults', description: 'Levels 1 to 10' },
      }),
    )
    await waitFor(() => expect(revert.disabled).toBe(true))
  })

  test('switch goes to another campaign, never the current one', async () => {
    const switchTo = vi.fn(async () => {})
    const view = render(html`<${CampaignsPanel} switchTo=${switchTo} />`)
    await view.findByText('Abomination Vaults')
    const buttons = view.getAllByRole('button', {
      name: 'Switch to this campaign',
    })
    fireEvent.click(buttons[1])
    fireEvent.click(buttons[0])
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
