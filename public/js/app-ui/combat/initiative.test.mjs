import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { clearTray, trayStore } from '../workspace/tray-store.mjs'
import { REFERENCE_DRAG_TYPE } from '../cards/reference-drag.mjs'
import { cardsFor } from '../cards/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { rulesFor } from '../rules/index.mjs'
import { combatFor } from './index.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import { clearConditions } from './conditions.mjs'
import { partyStore } from '../party/party-api.mjs'
import { hideContextMenu } from '../workspace/context-menu.mjs'
import { hideNumberPrompt } from '../workspace/number-prompt.mjs'
import { addRequest } from './combat-api.mjs'
import { ROW_DRAG_TYPE } from './initiative-panel.mjs'
import { parseNumber } from './initiative-panel.mjs'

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
let party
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
  party = { level: 1, members: [{ name: 'Grom', maxHp: 40 }] }
  combat = {
    active: false,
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
        ac: 21,
        perception: 7,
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
      if (u.pathname === '/api/campaign/party') {
        if (!party) return Response.json({ error: 'No party' }, { status: 500 })
        return Response.json(party)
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
  partyStore.value = null
  hideContextMenu()
  hideNumberPrompt()
  addRequest.value = null
  clearTray()
  clearConditions()
  clearSummaries()
  vi.unstubAllGlobals()
})

async function openInitiative(ready = '[data-entry="Grom"]') {
  const app = createWorkspace({ extensions: [cardsFor, combatFor, rulesFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.menuEntries.value.find((e) => e.id === 'initiative').onClick()
  const panel = await waitFor(() => {
    const el = document.querySelector(`[data-initiative-panel] ${ready}`)
    expect(el).toBeTruthy()
    return el.closest('[data-initiative-panel]')
  })
  return { ...app, panel }
}

/** Opens a menu (the encounter menu or a row's) and picks an item. */
async function pick(button, name) {
  fireEvent.click(button)
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  fireEvent.click(
    await within(document.body).findByRole('menuitem', {
      name: new RegExp(`${escaped}$`),
    }),
  )
}

const menu = (panel) => panel.querySelector('[data-encounter-menu]')
const rowMenu = (panel, who) => row(panel, who).querySelector('[data-row-menu]')

/** Opens the HP pop-up on a row and types into it. */
async function typeHp(panel, who, text, key = 'Enter') {
  fireEvent.click(row(panel, who).querySelector('[data-hp]'))
  const input = await waitFor(() => {
    const el = document.querySelector('[data-number-prompt] input')
    expect(el).toBeTruthy()
    return el
  })
  fireEvent.input(input, { target: { value: text } })
  fireEvent.keyDown(input, { key })
  return input
}

const hpText = (panel, who) =>
  row(panel, who).querySelector('[data-hp]').textContent.trim()

/** A drag's data, as the browser hands it to each event. */
function dragData(id) {
  const data = { [ROW_DRAG_TYPE]: id }
  return {
    types: Object.keys(data),
    getData: (type) => data[type] ?? '',
    setData: (type, value) => (data[type] = value),
    effectAllowed: 'move',
    dropEffect: 'move',
  }
}

const row = (panel, name) => panel.querySelector(`[data-entry="${name}"]`)
const names = (panel) =>
  [...panel.querySelectorAll('[data-entry]')].map((el) => el.dataset.entry)

const header = (panel) =>
  [...panel.querySelectorAll('[role="columnheader"]')].map((el) =>
    el.textContent.trim(),
  )

/** Drags a card from the Cards panel or a document onto `target`. */
function dropCard(target, path) {
  const data = new Map([
    [REFERENCE_DRAG_TYPE, JSON.stringify({ kind: 'card', path, name: path })],
  ])
  const dataTransfer = {
    get types() {
      return [...data.keys()]
    },
    getData: (type) => data.get(type) ?? '',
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

describe('Initiative panel: empty', () => {
  test('no party and nobody added: a way in, Start off, no table', async () => {
    party = { level: 1, members: [] }
    combat = { active: false, turn: 0, entries: [] }
    const { panel } = await openInitiative('[data-empty]')
    expect(
      panel.querySelector('[data-empty]').textContent.replace(/\s+/g, ' '),
    ).toContain('Add a creature from the menu')
    expect(panel.querySelector('[role="table"]')).toBe(null)
    expect(panel.querySelector('[data-start]').disabled).toBe(true)
    expect(panel.textContent).not.toMatch(/round/i)
    // The menu offers adding, and no Start while nobody is here.
    fireEvent.click(menu(panel))
    await within(document.body).findByRole('menuitem', {
      name: /Add a creature…$/,
    })
    expect(
      within(document.body).queryByRole('menuitem', {
        name: /Start encounter$/,
      }),
    ).toBe(null)
  })

  test('a party that cannot load leaves the rows as they are', async () => {
    party = null
    const { panel } = await openInitiative()
    await new Promise((r) => setTimeout(r, 20))
    expect(names(panel)).toEqual(['Grom', 'Abyssal Hound'])
    expect(puts).toEqual([])
  })

  test('a creature with nothing filled in shows blanks, one line, and can be set', async () => {
    party = { level: 1, members: [{ name: 'Typha' }] }
    combat = { active: false, turn: 0, entries: [] }
    const { panel } = await openInitiative('[data-entry="Typha"]')
    const typha = row(panel, 'Typha')
    expect(typha.querySelector('[data-initiative]').value).toBe('')
    expect(typha.querySelector('[data-initiative]').placeholder).toBe('Init')
    expect(hpText(panel, 'Typha')).toBe('—')
    expect(typha.querySelector('[data-second]')).toBe(null)
    // A PC follows the party, so it has no remove button.
    expect(typha.querySelector('[data-remove]')).toBe(null)
    // Blank HP asks for the HP itself, not a change.
    await typeHp(panel, 'Typha', '30')
    await waitFor(() => expect(hpText(panel, 'Typha')).toBe('30'))
    expect(puts.at(-1).entries[0]).toMatchObject({ hp: 30, maxHp: 30 })
  })
})

describe('Initiative panel: before the encounter', () => {
  test('a table with a header, initiative fields and labels, not name fields', async () => {
    const { panel } = await openInitiative()
    expect(header(panel)).toEqual([
      '',
      'Init',
      'Name',
      'HP',
      'AC',
      'Per',
      '',
      '',
    ])
    expect(names(panel)).toEqual(['Grom', 'Abyssal Hound'])
    const hound = row(panel, 'Abyssal Hound')
    expect(hound.querySelector('[data-name]').textContent).toContain(
      'Abyssal Hound',
    )
    expect(hound.querySelectorAll('input:not([type="checkbox"])')).toHaveLength(
      1,
    )
    expect(hpText(panel, 'Abyssal Hound')).toBe('18')
    // AC and Perception are shown, not edited; blank ones are a dash.
    expect(hound.querySelector('[data-ac]').textContent.trim()).toBe('21')
    expect(hound.querySelector('[data-perception]').textContent.trim()).toBe(
      '+7',
    )
    const grom = row(panel, 'Grom')
    expect(grom.querySelector('[data-ac]').textContent.trim()).toBe('—')
    expect(grom.querySelector('[data-perception]').textContent.trim()).toBe('—')
    expect(row(panel, 'Grom').textContent).toContain('PC')
    // Max HP and the old buttons are gone.
    expect(panel.textContent).not.toMatch(
      /max hp|damage|\bheal\b|round|roll for|\bsort\b|previous/i,
    )
    expect(panel.querySelector('[data-next]')).toBe(null)
  })

  test('initiative saves when it loses focus; a bad number goes back', async () => {
    const { panel } = await openInitiative()
    const field = row(panel, 'Grom').querySelector('[data-initiative]')
    fireEvent.input(field, { target: { value: '15.5' } })
    fireEvent.focusOut(field)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].initiative).toBe(15.5)
    fireEvent.input(field, { target: { value: 'fast' } })
    fireEvent.focusOut(field)
    await waitFor(() => expect(field.value).toBe('15.5'))
    expect(puts).toHaveLength(1)
  })

  test('Start encounter sorts, hides Init and marks the first turn', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ active: true, turn: 0 })
    expect(puts[0]).not.toHaveProperty('round')
    expect(names(panel)).toEqual(['Abyssal Hound', 'Grom'])
    expect(header(panel)).toEqual(['', 'Name', 'HP', 'AC', 'Per', '', ''])
    expect(panel.querySelector('[data-initiative]')).toBe(null)
    const hound = row(panel, 'Abyssal Hound')
    expect(hound.hasAttribute('data-current')).toBe(true)
    expect(hound.querySelector('.marker').getAttribute('aria-label')).toBe(
      'Current turn',
    )
    expect(hound.querySelector('.marker').textContent).toContain(
      'chevron_right',
    )
    expect(panel.querySelector('[data-start]')).toBe(null)
    expect(panel.querySelector('[data-next]')).toBeTruthy()
  })

  test('Start encounter is in the menu too', async () => {
    const { panel } = await openInitiative()
    await pick(menu(panel), 'Start encounter')
    await waitFor(() => expect(puts.at(-1)?.active).toBe(true))
  })

  test('rows reorder by dragging, with the drop line on the row under it', async () => {
    const { panel } = await openInitiative()
    const grom = row(panel, 'Grom')
    const hound = row(panel, 'Abyssal Hound')
    const data = dragData('grom')
    fireEvent.pointerDown(grom)
    expect(grom.draggable).toBe(true)
    fireEvent.dragStart(grom, { dataTransfer: data })
    await waitFor(() => expect(grom.hasAttribute('data-dragging')).toBe(true))
    // The lower half of the row under the pointer: the line goes below it.
    fireEvent.dragOver(hound, { dataTransfer: data })
    await waitFor(() => expect(hound.dataset.drop).toBe('after'))
    fireEvent.drop(hound, { dataTransfer: data })
    await waitFor(() => expect(names(panel)).toEqual(['Abyssal Hound', 'Grom']))
    expect(panel.querySelector('[data-drop]')).toBe(null)
    expect(puts.at(-1).entries.map((e) => e.id)).toEqual(['hound', 'grom'])
    // A press on a control does not start a drag.
    fireEvent.pointerDown(grom.querySelector('[data-initiative]'))
    expect(grom.draggable).toBe(false)
    // Other drags (files, cards) are not taken.
    const other = { types: ['Files'], getData: () => '' }
    fireEvent.dragOver(grom, { dataTransfer: other })
    expect(grom.dataset.drop).toBeUndefined()
  })
})

describe('Initiative panel: a card dropped on it', () => {
  test('before the encounter, it joins at the end', async () => {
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

  test('on an empty panel, it joins too', async () => {
    party = { level: 1, members: [] }
    combat = { active: false, turn: 0, entries: [] }
    const { panel } = await openInitiative('[data-empty]')
    dropCard(panel.querySelector('[data-empty]'), 'Abyssal Hound')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries.map((e) => e.name)).toEqual(['Abyssal Hound'])
  })

  test('during the encounter, it asks for initiative first', async () => {
    combat = { ...combat, active: true, turn: 0 }
    const { panel } = await openInitiative()
    dropCard(row(panel, 'Grom'), 'Abyssal Hound')
    await waitFor(() =>
      expect(document.querySelector('#combat-add-initiative')).toBeTruthy(),
    )
    expect(puts).toHaveLength(0)
  })
})

describe('Initiative panel: during the encounter', () => {
  beforeEach(() => {
    combat = { ...combat, active: true, turn: 0 }
  })

  test('follows the combat stream', async () => {
    const { state, panel } = await openInitiative()
    expect(state.floating.value.map((p) => p.id)).toContain(
      'initiative:initiative',
    )
    expect(streams.map((s) => s.url)).toContain('/api/combat/events')
    streams[0].push({
      ...combat,
      entries: [combat.entries[0], { ...combat.entries[1], hp: 5 }],
    })
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('5'))
  })

  test('Next turn wraps; a click on a row jumps the turn there', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() =>
      expect(row(panel, 'Abyssal Hound').hasAttribute('data-current')).toBe(
        true,
      ),
    )
    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() => expect(puts.at(-1).turn).toBe(0))
    fireEvent.click(
      row(panel, 'Abyssal Hound').querySelector('[data-name] button'),
    )
    // The name is a card link: it shows the card and leaves the turn.
    await waitFor(() => expect(puts.at(-1).turn).toBe(0))
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('.marker'))
    await waitFor(() => expect(puts.at(-1).turn).toBe(1))
    // A click on a control in the row does not move the turn.
    const count = puts.length
    fireEvent.click(row(panel, 'Grom').querySelector('[data-row-menu]'))
    await within(document.body).findByRole('menuitem', { name: /Add notes$/ })
    expect(puts).toHaveLength(count)
  })

  test('HP: minus is damage, plus heals, kept between 0 and max', async () => {
    const { panel } = await openInitiative()
    await typeHp(panel, 'Abyssal Hound', '-5')
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('13'))
    await typeHp(panel, 'Abyssal Hound', '+50')
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('18'))
    await typeHp(panel, 'Abyssal Hound', '-99')
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('0'))
    expect(row(panel, 'Abyssal Hound').hasAttribute('data-down')).toBe(true)
    expect(puts.at(-1).entries[1]).toMatchObject({ hp: 0, maxHp: 18 })
  })

  test('HP: a bad number stays open and marked; Escape closes without a change', async () => {
    const { panel } = await openInitiative()
    const input = await typeHp(panel, 'Grom', 'lots')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(document.querySelector('[data-number-prompt]')).toBeTruthy()
    fireEvent.keyDown(input, { key: 'Escape' })
    await waitFor(() =>
      expect(document.querySelector('[data-number-prompt]')).toBe(null),
    )
    expect(puts).toEqual([])
    expect(hpText(panel, 'Grom')).toBe('40')
  })

  test('ticking a use saves it; a spell use opens its entry', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(
      within(row(panel, 'Abyssal Hound')).getAllByLabelText(
        'healing potion',
      )[1],
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[1].uses.map((u) => u.used)).toEqual([
      false,
      true,
      false,
    ])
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

  test('conditions show as links by name; the row menu adds, lowers and removes', async () => {
    const { panel } = await openInitiative()
    const hound = row(panel, 'Abyssal Hound')
    await waitFor(() =>
      expect(
        hound
          .querySelector('[data-condition="condition/frightened"]')
          .textContent.trim(),
      ).toBe('Frightened 2'),
    )
    await pick(rowMenu(panel, 'Abyssal Hound'), 'Lower Frightened 2')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[1].conditions).toEqual([
      { id: 'condition/frightened', value: 1 },
    ])
    await waitFor(() =>
      expect(hound.querySelector('[data-condition]').textContent.trim()).toBe(
        'Frightened 1',
      ),
    )
    await pick(rowMenu(panel, 'Abyssal Hound'), 'Remove Frightened 1')
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[1].conditions).toEqual([])

    // Grom has no second line until something is on it.
    expect(row(panel, 'Grom').querySelector('[data-second]')).toBe(null)
    await pick(rowMenu(panel, 'Grom'), 'Add a condition…')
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
    await waitFor(() =>
      expect(row(panel, 'Grom').querySelector('[data-second]')).toBeTruthy(),
    )
  })

  test('notes: added from the row menu, edited in place, Escape keeps the old', async () => {
    const { panel } = await openInitiative()
    await pick(rowMenu(panel, 'Grom'), 'Add notes')
    const field = await waitFor(() => {
      const el = row(panel, 'Grom').querySelector('[data-notes-field]')
      expect(el).toBeTruthy()
      return el
    })
    expect(document.activeElement).toBe(field)
    fireEvent.input(field, { target: { value: ' hiding behind the cart ' } })
    fireEvent.focusOut(field)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].notes).toBe('hiding behind the cart')
    const notes = await waitFor(() => {
      const el = row(panel, 'Grom').querySelector('[data-notes]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(notes)
    const again = row(panel, 'Grom').querySelector('[data-notes-field]')
    fireEvent.input(again, { target: { value: 'gone' } })
    fireEvent.keyDown(again, { key: 'Escape' })
    await waitFor(() =>
      expect(row(panel, 'Grom').querySelector('[data-notes]').textContent).toBe(
        'hiding behind the cart',
      ),
    )
    expect(puts).toHaveLength(1)
    // Clicking the notes does not move the turn.
    expect(puts.at(-1).turn).toBe(0)
  })

  test('the trash and the row menu remove an NPC; the turn stays put', async () => {
    combat.turn = 0
    const { panel } = await openInitiative()
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-remove]'))
    await waitFor(() => expect(names(panel)).toEqual(['Grom']))
    expect(puts.at(-1)).toMatchObject({ turn: 0 })
  })

  test('the card name and the row menu put the card in the Cards panel', async () => {
    const { panel } = await openInitiative()
    await pick(rowMenu(panel, 'Abyssal Hound'), 'Show the card')
    await waitFor(() =>
      expect(trayStore.value.items).toEqual([
        { kind: 'card', path: 'Abyssal Hound' },
      ]),
    )
    clearTray()
    fireEvent.click(
      row(panel, 'Abyssal Hound').querySelector('[data-name] button'),
    )
    await waitFor(() =>
      expect(trayStore.value.items).toEqual([
        { kind: 'card', path: 'Abyssal Hound' },
      ]),
    )
  })

  test('a creature added from the menu joins in initiative order', async () => {
    combat = {
      ...combat,
      entries: [
        { ...combat.entries[1] }, // Hound, 20
        { ...combat.entries[0] }, // Grom, 12
      ],
      turn: 1,
    }
    const { panel } = await openInitiative()
    await pick(menu(panel), 'Add a creature…')
    const form = await waitFor(() => {
      const el = document.querySelector('[data-add-form]')
      expect(el).toBeTruthy()
      return el
    })
    // A name is needed.
    fireEvent.click(document.querySelector('[data-confirm="add"]'))
    await within(form).findByText('Give the creature a name.')
    fireEvent.input(form.querySelector('#combat-add-name'), {
      target: { value: 'Goblin' },
    })
    fireEvent.input(form.querySelector('#combat-add-initiative'), {
      target: { value: '15' },
    })
    fireEvent.input(form.querySelector('#combat-add-hp'), {
      target: { value: '6' },
    })
    fireEvent.keyDown(form.querySelector('#combat-add-hp'), { key: 'Enter' })
    await waitFor(() =>
      expect(names(panel)).toEqual(['Abyssal Hound', 'Goblin', 'Grom']),
    )
    expect(puts.at(-1).entries[1]).toMatchObject({
      name: 'Goblin',
      kind: 'npc',
      initiative: 15,
      hp: 6,
      maxHp: 6,
    })
    // Grom's turn stays Grom's.
    expect(row(panel, 'Grom').hasAttribute('data-current')).toBe(true)
  })

  test('End encounter asks first, then keeps the party only', async () => {
    const { panel } = await openInitiative()
    await pick(menu(panel), 'End encounter…')
    fireEvent.click(
      await waitFor(() => document.querySelector('[data-confirm="end"]')),
    )
    await waitFor(() => expect(names(panel)).toEqual(['Grom']))
    expect(puts.at(-1)).toEqual({
      active: false,
      turn: 0,
      entries: [expect.objectContaining({ name: 'Grom', initiative: null })],
    })
    expect(panel.querySelector('[data-start]')).toBeTruthy()
  })
})

describe('Initiative panel: the party', () => {
  test('a member who joins the party gets a row; one who leaves loses it', async () => {
    party = {
      level: 1,
      members: [
        { name: 'Grom', maxHp: 40 },
        { name: 'Typha', maxHp: 30 },
      ],
    }
    const { panel } = await openInitiative('[data-entry="Typha"]')
    expect(names(panel)).toEqual(['Grom', 'Abyssal Hound', 'Typha'])
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[2]).toMatchObject({ kind: 'pc', hp: 30 })
    // The Party panel saves the party without Grom.
    partyStore.value = { level: 1, members: [{ name: 'Typha', maxHp: 30 }] }
    await waitFor(() =>
      expect(names(panel)).toEqual(['Abyssal Hound', 'Typha']),
    )
    expect(puts.at(-1).entries.map((e) => e.name)).toEqual([
      'Abyssal Hound',
      'Typha',
    ])
  })
})

describe('numbers', () => {
  test('blank is null, text is not a number', () => {
    expect(parseNumber('', true)).toBe(null)
    expect(parseNumber(' 7 ', true)).toBe(7)
    expect(parseNumber('1.5', true)).toBe(undefined)
    expect(parseNumber('1.5', false)).toBe(1.5)
    expect(parseNumber('x', false)).toBe(undefined)
  })
})
