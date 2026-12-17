import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { clearTray, trayStore } from '../workspace/tray-store.mjs'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { cardsFor } from '../cards/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { REFERENCE_DRAG_TYPE } from '../cards/reference-drag.mjs'
import { memberFromCard } from '../../shared/party-format.mjs'
import { partyFor } from './index.mjs'
import { memberFromRow, rowFromMember } from './party-panel.mjs'

let party
let puts

beforeEach(() => {
  party = {
    level: 3,
    members: [
      {
        name: 'Grom',
        class: 'Cleric',
        maxHp: 40,
        ac: 18,
        perception: 9,
        fort: null,
        ref: null,
        will: null,
        card: 'Grom',
      },
    ],
  }
  puts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      if (u.pathname === '/api/campaign/party' && method === 'GET')
        return Response.json(party)
      if (u.pathname === '/api/campaign/party' && method === 'PUT') {
        const body = JSON.parse(init.body)
        puts.push(body)
        const names = body.members.map((m) => m.name.toLowerCase())
        if (new Set(names).size !== names.length)
          return Response.json(
            { error: 'The party already has a character named "Grom"' },
            { status: 409 },
          )
        party = body
        return Response.json(body)
      }
      if (u.pathname === '/api/campaign/cards/one')
        return Response.json({ name: 'Grom', type: 'Cleric 3', stats: [] })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  clearTray()
  vi.unstubAllGlobals()
})

async function openParty() {
  const app = createWorkspace({ extensions: [cardsFor, partyFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.menuEntries.value.find((e) => e.id === 'party').onClick()
  const panel = await waitFor(() => {
    const el = document.querySelector('[data-party-panel] [data-member="Grom"]')
    expect(el).toBeTruthy()
    return el.closest('[data-party-panel]')
  })
  return { ...app, panel }
}

const memberCard = (panel, member = 'Grom') =>
  panel.querySelector(`[data-member="${member}"]`)

// Opens the section of a character card that holds a field, as a
// double-click does, and returns the field.
const input = (panel, label, member = 'Grom') => {
  const card = memberCard(panel, member)
  const found = within(card).queryByLabelText(label)
  if (found) return found
  const section = ['Name', 'Class', 'Card'].includes(label)
    ? 'heading'
    : 'numbers'
  fireEvent.dblClick(card.querySelector(`[data-section="${section}"]`))
  return within(memberCard(panel, member)).getByLabelText(label)
}

function dropCard(target, path) {
  const data = new Map([
    [REFERENCE_DRAG_TYPE, JSON.stringify({ kind: 'card', path, name: path })],
  ])
  const dataTransfer = {
    get types() {
      return [...data.keys()]
    },
    getData: (type) => data.get(type) ?? '',
    dropEffect: 'none',
  }
  for (const type of ['dragover', 'drop']) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    act(() => {
      target.dispatchEvent(event)
    })
  }
}

describe('Party panel', () => {
  test('opens floating from the menu with the party', async () => {
    const { state, panel } = await openParty()
    expect(state.floating.value.map((p) => p.id)).toContain('party:party')
    const card = memberCard(panel)
    expect(card.querySelector('[data-section="heading"]').textContent).toBe(
      'GromCleric',
    )
    expect(card.querySelector('[data-stat="Perception"]').textContent).toBe(
      'Perception +9',
    )
    expect(card.querySelector('[data-stat="Defenses"]').textContent).toBe(
      'AC 18; Fort —, Ref —, Will —',
    )
    expect(card.querySelector('[data-stat="HP"]').textContent).toBe('HP 40')
    expect(within(card).queryByLabelText('Max HP')).toBeNull()
    expect(input(panel, 'Max HP').value).toBe('40')
    expect(input(panel, 'Fort').value).toBe('')
  })

  test('a changed field is saved when it loses focus', async () => {
    const { panel } = await openParty()
    const hp = input(panel, 'Max HP')
    fireEvent.input(hp, { target: { value: '45' } })
    expect(puts).toHaveLength(0)
    fireEvent.focusOut(hp)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({
      level: 3,
      members: [{ name: 'Grom', maxHp: 45, fort: null }],
    })
  })

  test('the party level saves when it changes', async () => {
    const { panel } = await openParty()
    fireEvent.click(panel.querySelector('#party-level'))
    const popover = document.querySelector('[data-select-popover]')
    fireEvent.click(within(popover).getByRole('option', { name: '4' }))
    await waitFor(() => expect(puts.at(-1)?.level).toBe(4))
  })

  test('a new row waits for a name, then saves', async () => {
    const { panel } = await openParty()
    fireEvent.click(within(panel).getByText('Add character'))
    const row = await waitFor(() => {
      const el = panel.querySelector('[data-member=""]')
      expect(el).toBeTruthy()
      return el
    })
    const klass = within(row).getByLabelText('Class')
    fireEvent.input(klass, { target: { value: 'Druid' } })
    fireEvent.focusOut(klass)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members.map((m) => m.name)).toEqual(['Grom'])
    const name = within(row).getByLabelText('Name')
    fireEvent.input(name, { target: { value: 'Typha' } })
    fireEvent.focusOut(name)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].members.map((m) => m.name)).toEqual(['Grom', 'Typha'])
    expect(puts[1].members[1].class).toBe('Druid')
  })

  test('a name used twice shows the error and keeps the values', async () => {
    const { panel } = await openParty()
    fireEvent.click(within(panel).getByText('Add character'))
    const row = await waitFor(() => panel.querySelector('[data-member=""]'))
    const name = within(row).getByLabelText('Name')
    fireEvent.input(name, { target: { value: 'grom' } })
    fireEvent.focusOut(name)
    await within(panel).findByText(/already has a character named "Grom"/)
    expect(name.value).toBe('grom')
  })

  test('remove asks first', async () => {
    const { panel } = await openParty()
    fireEvent.click(within(panel).getByLabelText('Remove Grom'))
    const confirm = await waitFor(() => {
      const el = document.querySelector('[data-confirm="remove"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(puts).toHaveLength(0)
    fireEvent.click(confirm)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members).toEqual([])
  })

  test('the card button puts the member card in the Cards panel', async () => {
    const { state, panel } = await openParty()
    fireEvent.click(
      within(memberCard(panel)).getByRole('link', { name: 'Grom' }),
    )
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain('cards:cards'),
    )
    expect(trayStore.value.items).toEqual([{ kind: 'card', path: 'Grom' }])
  })
})

describe('editing in place', () => {
  test('Escape closes the section and saves it', async () => {
    const { panel } = await openParty()
    const ac = input(panel, 'AC')
    fireEvent.input(ac, { target: { value: '19' } })
    fireEvent.keyDown(ac, { key: 'Escape' })
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members[0].ac).toBe(19)
    expect(within(memberCard(panel)).queryByLabelText('AC')).toBeNull()
    expect(
      memberCard(panel).querySelector('[data-stat="Defenses"]').textContent,
    ).toContain('AC 19')
  })

  test('the menu removes a character after asking', async () => {
    const { panel } = await openParty()
    fireEvent.contextMenu(memberCard(panel))
    fireEvent.click(await screen.findByText('Remove from the party…'))
    const confirm = await waitFor(() => {
      const el = document.querySelector('[data-confirm="remove"]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members).toEqual([])
  })
})

describe('dropping a card', () => {
  const cards = {
    Lini: {
      name: 'Lini',
      class: 'Druid',
      hp: 38,
      ac: 19,
      perception: 10,
      saves: { fort: 8, ref: 9, will: 12 },
    },
    Grom: { name: 'Grom', hp: 99 },
  }
  beforeEach(() => {
    const fetch = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => {
        const u = new URL(url, 'http://localhost')
        if (u.pathname === '/api/campaign/cards/one')
          return Response.json(cards[u.searchParams.get('name')] ?? {})
        return fetch(url, init)
      }),
    )
  })

  test('adds a character made from the card', async () => {
    const { panel } = await openParty()
    dropCard(panel, 'Lini')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members[1]).toEqual({
      name: 'Lini',
      class: 'Druid',
      maxHp: 38,
      ac: 19,
      perception: 10,
      fort: 8,
      ref: 9,
      will: 12,
      card: 'Lini',
    })
    await waitFor(() => expect(memberCard(panel, 'Lini')).toBeTruthy())
  })

  test('links the character of the same name and keeps their numbers', async () => {
    party.members[0].card = ''
    const { panel } = await openParty()
    dropCard(memberCard(panel), 'Grom')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members).toHaveLength(1)
    expect(puts[0].members[0]).toMatchObject({ maxHp: 40, card: 'Grom' })
  })
})

describe('memberFromCard', () => {
  test('leaves numbers the card lacks blank', () => {
    expect(memberFromCard({ name: ' Pip ' })).toMatchObject({
      name: 'Pip',
      maxHp: null,
      fort: null,
      card: 'Pip',
    })
  })
})

describe('rows', () => {
  test('round-trip a member', () => {
    const member = { ...party.members[0], pet: 'Owl' }
    expect(memberFromRow(rowFromMember(member))).toEqual(member)
  })
})
