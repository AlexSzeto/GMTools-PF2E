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
import { rulesFor } from '../rules/index.mjs'
import { combatFor } from './index.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import { clearConditions } from './conditions.mjs'
import { parseNumber } from './initiative-panel.mjs'
import { REFERENCE_DRAG_TYPE } from '../cards/reference-drag.mjs'

const FRIGHTENED = {
  id: 'condition/frightened',
  kind: 'condition',
  name: 'Frightened',
  valued: true,
  modifiers: [{ type: 'status', selector: 'all', value: '-value' }],
  body: 'You take a status penalty equal to this value to all your checks and DCs.',
}

const entry = (fields) => ({
  kind: 'npc',
  initiative: null,
  hp: null,
  maxHp: null,
  notes: '',
  card: '',
  uses: [],
  ...fields,
})

let combat
let puts
let streams

/** A stand-in EventSource the tests push messages through. */
class FakeEventSource {
  constructor(url) {
    this.url = url
    streams.push(this)
  }
  push(state) {
    this.onmessage?.({ data: JSON.stringify(state) })
  }
  close() {
    this.closed = true
  }
}

beforeEach(() => {
  combat = {
    active: false,
    round: 0,
    turn: 0,
    entries: [
      entry({
        id: 'grom',
        name: 'Grom',
        kind: 'pc',
        initiative: 12,
        hp: 40,
        maxHp: 40,
      }),
      entry({
        id: 'hound',
        name: 'Abyssal Hound',
        initiative: 20,
        hp: 18,
        maxHp: 18,
        notes: 'Per +7',
        card: 'Abyssal Hound',
        uses: [
          { label: 'healing potion', used: false },
          { label: 'healing potion', used: false },
          { label: 'Fear', id: 'spell/fear?rank=1', used: false },
        ],
        conditions: [{ id: 'condition/frightened', value: 2 }],
      }),
    ],
  }
  puts = []
  streams = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      if (u.pathname === '/api/combat' && method === 'GET')
        return Response.json(combat)
      if (u.pathname === '/api/combat' && method === 'PUT') {
        combat = JSON.parse(init.body)
        puts.push(combat)
        return Response.json(combat)
      }
      if (u.pathname === '/api/campaign/cards/one')
        return Response.json({ name: 'Abyssal Hound', level: 1 })
      if (u.pathname === '/api/rules/entries/condition/frightened')
        return Response.json({ entry: FRIGHTENED })
      if (u.pathname === '/api/rules/entries/spell/fear')
        return Response.json({
          entry: { id: 'spell/fear', kind: 'spell', name: 'Fear', rank: 1 },
        })
      if (u.pathname === '/api/rules/summaries') {
        const summaries = {}
        for (const id of u.searchParams.get('ids').split(','))
          summaries[id] = { id, kind: id.split('/')[0], name: id }
        return Response.json({ summaries })
      }
      if (u.pathname === '/api/rules/search')
        return Response.json({
          total: 2,
          results: [
            {
              id: 'condition/frightened',
              kind: 'condition',
              name: 'Frightened',
              valued: true,
            },
            { id: 'condition/off-guard', kind: 'condition', name: 'Off-Guard' },
          ],
        })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  clearTray()
  clearConditions()
  clearSummaries()
  vi.unstubAllGlobals()
})

async function openInitiative() {
  const app = createWorkspace({ extensions: [cardsFor, combatFor, rulesFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.menuEntries.value.find((e) => e.id === 'initiative').onClick()
  const panel = await waitFor(() => {
    const el = document.querySelector(
      '[data-initiative-panel] [data-entry="Grom"]',
    )
    expect(el).toBeTruthy()
    return el.closest('[data-initiative-panel]')
  })
  return { ...app, panel }
}

const row = (panel, name) => panel.querySelector(`[data-entry="${name}"]`)

// Picks an item from a row's ⋯ menu, or with `rightClick` from its
// right-click menu.
async function menuPick(entryRow, label, rightClick = false) {
  if (rightClick) fireEvent.contextMenu(entryRow)
  else fireEvent.click(entryRow.querySelector('[data-row-menu]'))
  fireEvent.click(await screen.findByText(label))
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
  const fire = (type) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    act(() => {
      target.dispatchEvent(event)
    })
  }
  fire('dragover')
  expect(
    target.closest('[data-initiative-panel]').hasAttribute('data-drop-over'),
  ).toBe(true)
  fire('drop')
}
const names = (panel) =>
  [...panel.querySelectorAll('[data-entry]')].map((el) => el.dataset.entry)

describe('Initiative panel', () => {
  test('opens floating from the menu and follows the combat stream', async () => {
    const { state, panel } = await openInitiative()
    expect(state.floating.value.map((p) => p.id)).toContain(
      'initiative:initiative',
    )
    expect(streams.map((s) => s.url)).toContain('/api/combat/events')
    expect(within(row(panel, 'Abyssal Hound')).getByLabelText('HP').value).toBe(
      '18',
    )
    // A change from another window shows here.
    streams[0].push({
      ...combat,
      entries: [combat.entries[0], { ...combat.entries[1], hp: 5 }],
    })
    await waitFor(() =>
      expect(
        within(row(panel, 'Abyssal Hound')).getByLabelText('HP').value,
      ).toBe('5'),
    )
  })

  test('start sorts and marks the first turn; next turn wraps and counts rounds', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ active: true, round: 1, turn: 0 })
    expect(names(panel)).toEqual(['Abyssal Hound', 'Grom'])
    expect(row(panel, 'Abyssal Hound').hasAttribute('data-current')).toBe(true)
    expect(panel.querySelector('[data-round]').textContent).toBe('Round 1')

    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() =>
      expect(row(panel, 'Grom').hasAttribute('data-current')).toBe(true),
    )
    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() =>
      expect(panel.querySelector('[data-round]').textContent).toBe('Round 2'),
    )
    expect(puts.at(-1)).toMatchObject({ round: 2, turn: 0 })
    fireEvent.click(panel.querySelector('[data-previous]'))
    await waitFor(() =>
      expect(puts.at(-1)).toMatchObject({ round: 1, turn: 1 }),
    )
  })

  test('damage and heal stay between 0 and max HP', async () => {
    const { panel } = await openInitiative()
    const hound = within(row(panel, 'Abyssal Hound'))
    fireEvent.input(hound.getByLabelText('Amount'), { target: { value: '7' } })
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-damage]'))
    await waitFor(() => expect(hound.getByLabelText('HP').value).toBe('11'))
    expect(hound.getByLabelText('Amount').value).toBe('')
    fireEvent.input(hound.getByLabelText('Amount'), { target: { value: '30' } })
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-heal]'))
    await waitFor(() => expect(hound.getByLabelText('HP').value).toBe('18'))
    expect(puts.map((p) => p.entries[1].hp)).toEqual([11, 18])
  })

  test('typed fields save when they lose focus; a bad number goes back', async () => {
    const { panel } = await openInitiative()
    const grom = within(row(panel, 'Grom'))
    const init = grom.getByLabelText('Init')
    fireEvent.input(init, { target: { value: '17.5' } })
    expect(puts).toHaveLength(0)
    fireEvent.focusOut(init)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].initiative).toBe(17.5)

    const hp = grom.getByLabelText('HP')
    fireEvent.input(hp, { target: { value: 'lots' } })
    fireEvent.focusOut(hp)
    await waitFor(() => expect(hp.value).toBe('40'))
    expect(puts).toHaveLength(1)

    const name = grom.getByLabelText('Name')
    fireEvent.input(name, { target: { value: 'abyssal hound' } })
    fireEvent.focusOut(name)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[0].name).toBe('abyssal hound 2')
  })

  test('ticking a use saves it', async () => {
    const { panel } = await openInitiative()
    const uses = row(panel, 'Abyssal Hound').querySelectorAll(
      '[data-uses] input[type="checkbox"]',
    )
    expect(uses).toHaveLength(3)
    fireEvent.click(uses[1])
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[1].uses.map((use) => use.used)).toEqual([
      false,
      true,
      false,
    ])
  })

  test('a spell use opens its library entry at its rank', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(
      within(row(panel, 'Abyssal Hound')).getByRole('button', {
        name: 'Open Fear (rank 1)',
      }),
    )
    await waitFor(() =>
      expect(trayStore.value.items).toEqual([
        { kind: 'rules', path: 'spell/fear?rank=1' },
      ]),
    )
  })

  test('conditions show their value and penalty, lower, come off and are added', async () => {
    const { panel } = await openInitiative()
    const hound = row(panel, 'Abyssal Hound')
    await waitFor(() =>
      expect(
        hound.querySelector('[data-condition="condition/frightened"]')
          .textContent,
      ).toContain('Frightened 2(-2 status to checks and DCs)'),
    )
    fireEvent.click(hound.querySelector('[data-lower="condition/frightened"]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[1].conditions).toEqual([
      { id: 'condition/frightened', value: 1 },
    ])
    await waitFor(() =>
      expect(
        hound.querySelector('[data-condition="condition/frightened"]')
          .textContent,
      ).toContain('-1 status'),
    )
    fireEvent.click(hound.querySelector('[data-lower="condition/frightened"]'))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[1].conditions).toEqual([])

    fireEvent.click(panel.querySelector('[data-add-condition="grom"]'))
    const picker = await waitFor(() => {
      const el = document.querySelector('[data-condition-picker]')
      expect(
        el.querySelector('[data-pick-condition="condition/off-guard"]'),
      ).toBeTruthy()
      return el
    })
    fireEvent.input(picker.querySelector('#condition-picker-value'), {
      target: { value: '3' },
    })
    fireEvent.click(
      picker.querySelector('[data-pick-condition="condition/frightened"]'),
    )
    await waitFor(() => expect(puts).toHaveLength(3))
    expect(puts[2].entries[0].conditions).toEqual([
      { id: 'condition/frightened', value: 3 },
    ])
    fireEvent.click(panel.querySelector('[data-add-condition="grom"]'))
    fireEvent.click(
      await waitFor(() =>
        document.querySelector('[data-pick-condition="condition/off-guard"]'),
      ),
    )
    await waitFor(() => expect(puts).toHaveLength(4))
    expect(puts[3].entries[0].conditions).toEqual([
      { id: 'condition/frightened', value: 3 },
      { id: 'condition/off-guard', value: null },
    ])
    fireEvent.click(
      row(panel, 'Grom').querySelector(
        '[data-remove-condition="condition/off-guard"]',
      ),
    )
    await waitFor(() => expect(puts).toHaveLength(5))
    expect(puts[4].entries[0].conditions).toEqual([
      { id: 'condition/frightened', value: 3 },
    ])
  })

  test('add row, move, make current and remove', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(within(panel).getByText('Add row'))
    await waitFor(() => expect(names(panel)).toContain('Creature'))
    await menuPick(row(panel, 'Creature'), 'Move up')
    await waitFor(() =>
      expect(names(panel)).toEqual(['Grom', 'Creature', 'Abyssal Hound']),
    )
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts.at(-1)?.active).toBe(true))
    await menuPick(row(panel, 'Grom'), 'Make current turn')
    await waitFor(() =>
      expect(row(panel, 'Grom').hasAttribute('data-current')).toBe(true),
    )
    await menuPick(row(panel, 'Grom'), 'Remove Grom', true)
    await waitFor(() => expect(names(panel)).not.toContain('Grom'))
    expect(puts.at(-1).entries.map((e) => e.name)).not.toContain('Grom')
  })

  test('end combat asks first, then keeps the party only', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    fireEvent.click(within(panel).getByText('End combat'))
    const confirm = await waitFor(() => {
      const el = document.querySelector('[data-confirm="end"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(puts).toHaveLength(1)
    fireEvent.click(confirm)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ active: false, round: 0 })
    expect(puts[1].entries.map((e) => [e.name, e.initiative])).toEqual([
      ['Grom', null],
    ])
    await waitFor(() => expect(names(panel)).toEqual(['Grom']))
  })

  test('the card button puts the card in the Cards panel', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(
      within(row(panel, 'Abyssal Hound')).getByTitle('Show the card'),
    )
    await waitFor(() =>
      expect(trayStore.value.items).toEqual([
        { kind: 'card', path: 'Abyssal Hound' },
      ]),
    )
  })
})

describe('the table', () => {
  test('has a header and the two lines of each row', async () => {
    const { panel } = await openInitiative()
    expect(
      [...panel.querySelectorAll('[role="columnheader"]')].map(
        (el) => el.textContent,
      ),
    ).toEqual(['', 'Init', 'Name', 'HP', 'Damage / heal', 'AC', 'Per', ''])
    const hound = within(row(panel, 'Abyssal Hound'))
    // Perception written in notes before entries had the number still shows.
    expect(hound.getByLabelText('Perception').value).toBe('7')
    expect(hound.getByLabelText('Max HP').value).toBe('18')
    expect(
      row(panel, 'Abyssal Hound').querySelector('.second [data-uses]'),
    ).toBeTruthy()
  })

  test('AC and Perception save as numbers', async () => {
    const { panel } = await openInitiative()
    const grom = within(row(panel, 'Grom'))
    fireEvent.input(grom.getByLabelText('AC'), { target: { value: '18' } })
    fireEvent.focusOut(grom.getByLabelText('AC'))
    await waitFor(() => expect(puts).toHaveLength(1))
    fireEvent.input(grom.getByLabelText('Perception'), {
      target: { value: '9' },
    })
    fireEvent.focusOut(grom.getByLabelText('Perception'))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[0]).toMatchObject({ ac: 18, perception: 9 })
  })

  test('the row menu adds a condition', async () => {
    const { panel } = await openInitiative()
    await menuPick(row(panel, 'Grom'), 'Add a condition…')
    await waitFor(() =>
      expect(document.querySelector('[data-condition-picker]')).toBeTruthy(),
    )
  })

  test('a card dropped on the panel joins the fight', async () => {
    const { panel } = await openInitiative()
    dropCard(row(panel, 'Grom'), 'Abyssal Hound')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries.map((e) => e.name)).toEqual([
      'Grom',
      'Abyssal Hound',
      'Abyssal Hound 2',
    ])
    expect(puts[0].entries[2]).toMatchObject({
      kind: 'npc',
      card: 'Abyssal Hound',
    })
    expect(panel.hasAttribute('data-drop-over')).toBe(false)
  })
})

describe('numbers', () => {
  test('blank is null, text is not a number', () => {
    expect(parseNumber(' ', true)).toBeNull()
    expect(parseNumber('12', true)).toBe(12)
    expect(parseNumber('1.5', true)).toBeUndefined()
    expect(parseNumber('1.5', false)).toBe(1.5)
    expect(parseNumber('x', false)).toBeUndefined()
  })
})
