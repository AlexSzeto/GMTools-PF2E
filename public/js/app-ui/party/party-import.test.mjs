import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { cardsFor } from '../cards/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { partyFor } from './index.mjs'

const EXPORT = {
  success: true,
  build: {
    name: 'Valeros',
    class: 'Fighter',
    level: 3,
    ancestry: 'Human',
    sizeName: 'Medium',
    attributes: { ancestryhp: 8, classhp: 10, speed: 25 },
    abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    proficiencies: { perception: 4, fortitude: 4, reflex: 4, will: 2 },
    acTotal: { acTotal: 18 },
  },
}

let party
let puts
let cardPuts

beforeEach(() => {
  party = { level: 1, members: [] }
  puts = []
  cardPuts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      if (u.pathname === '/api/campaign/party' && method === 'GET')
        return Response.json(party)
      if (u.pathname === '/api/campaign/party' && method === 'PUT') {
        party = JSON.parse(init.body)
        puts.push(party)
        return Response.json(party)
      }
      if (u.pathname === '/api/campaign/cards' && method === 'PUT') {
        const card = JSON.parse(init.body)
        cardPuts.push(card)
        return Response.json(card)
      }
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openImport() {
  const app = createWorkspace({ extensions: [cardsFor, partyFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.menuEntries.value.find((e) => e.id === 'party').onClick()
  const panel = await waitFor(() => {
    const el = document.querySelector('[data-party-panel]')
    expect(within(el).getByText('Import from Pathbuilder')).toBeTruthy()
    return el
  })
  fireEvent.click(within(panel).getByText('Import from Pathbuilder'))
  const modal = await waitFor(() => {
    const el = document.querySelector('[data-party-import]')
    expect(el).toBeTruthy()
    return el
  })
  return { panel, modal }
}

function paste(modal, value) {
  fireEvent.input(modal.querySelector('#party-pathbuilder-json'), {
    target: { value },
  })
}

describe('Party import from Pathbuilder', () => {
  test('saves the homebrew, adds the PC tied to it', async () => {
    const { panel, modal } = await openImport()
    paste(modal, JSON.stringify(EXPORT))
    expect(modal.querySelector('[data-import-plan]').textContent).toBe(
      'This saves Valeros as a homebrew and adds them to the PCs.',
    )
    expect(modal.querySelector('#party-import-card')).toBeNull()
    fireEvent.click(document.querySelector('[data-import]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(cardPuts[0]).toMatchObject({
      name: 'Valeros',
      class: 'Fighter',
      level: 3,
    })
    expect(puts[0]).not.toHaveProperty('level')
    expect(puts[0].members).toEqual([
      {
        id: expect.any(String),
        name: 'Valeros',
        kind: 'pc',
        card: 'Valeros',
      },
    ])
    await waitFor(() =>
      expect(panel.querySelector('[data-member="Valeros"]')).toBeTruthy(),
    )
  })

  test('a second import updates the PC, tying an old one to its new homebrew', async () => {
    party = {
      level: 5,
      members: [
        {
          id: 'm-valeros',
          name: 'valeros',
          kind: 'pc',
          card: '',
          maxHp: 10,
          pet: 'Hawk',
        },
        { id: 'm-rex', name: 'Rex', kind: 'npc', card: 'Wolf' },
      ],
    }
    const { modal } = await openImport()
    paste(modal, JSON.stringify(EXPORT))
    expect(modal.querySelector('[data-import-plan]').textContent).toBe(
      "This updates valeros's homebrew.",
    )
    fireEvent.click(document.querySelector('[data-import]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(cardPuts).toHaveLength(1)
    expect(puts[0]).not.toHaveProperty('level')
    expect(puts[0].members).toEqual([
      {
        id: 'm-valeros',
        name: 'Valeros',
        kind: 'pc',
        card: 'Valeros',
        maxHp: 10,
        pet: 'Hawk',
      },
      { id: 'm-rex', name: 'Rex', kind: 'npc', card: 'Wolf' },
    ])
  })

  test('a bad paste shows the error', async () => {
    const { modal } = await openImport()
    paste(modal, '{"name": "x"}')
    fireEvent.click(document.querySelector('[data-import]'))
    await within(modal).findByText(/not a Pathbuilder 2e export/)
    expect(puts).toHaveLength(0)
  })
})
