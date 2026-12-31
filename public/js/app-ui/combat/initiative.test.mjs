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
import { rulesFor } from '../rules/index.mjs'
import { combatFor } from './index.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import { clearItemLinks } from '../rules/item-links.mjs'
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

/** Item name → item entry id, as the item links route answers. */
let itemLinks = {}

beforeEach(() => {
  itemLinks = {}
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
        notes: 'Per +7',
        card: 'Abyssal Hound',
        uses: [
          { label: 'healing potion', count: 2, kind: 'item' },
          {
            label: 'Fear',
            id: 'spell/fear?rank=1',
            count: 1,
            kind: 'spell',
            rank: 1,
          },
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
      if (u.pathname === '/api/rules/item-links') {
        const links = {}
        for (const name of u.searchParams.getAll('name'))
          links[name] = itemLinks[name] ?? null
        return Response.json({ links })
      }
      if (u.pathname === '/api/rules/entries/item/healing-potion')
        return Response.json({
          entry: {
            id: 'item/healing-potion',
            kind: 'item',
            name: 'Healing Potion',
            level: 1,
          },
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
  clearConditions()
  clearSummaries()
  clearItemLinks()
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

// The encounter menu is in the panel's header.
const menu = (panel) =>
  (panel.closest('section') ?? panel).querySelector('[data-encounter-menu]')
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

/** Clicks a label in a row and returns the field that opens in its place. */
/** Opens an NPC's name field through the row menu's Rename. */
async function renameField(panel, who) {
  await pick(rowMenu(panel, who), 'Rename')
  return waitFor(() => {
    const el = row(panel, who).querySelector('[data-name-field]')
    expect(el).toBeTruthy()
    expect(document.activeElement).toBe(el)
    return el
  })
}

async function editField(panel, who, label, field) {
  fireEvent.click(row(panel, who).querySelector(label))
  return waitFor(() => {
    const el = row(panel, who).querySelector(field)
    expect(el).toBeTruthy()
    expect(document.activeElement).toBe(el)
    return el
  })
}

const initiativeText = (panel, who) =>
  row(panel, who).querySelector('[data-initiative-label]')?.textContent.trim()

const conditionLabelOf = (panel, who, condition) =>
  row(panel, who).querySelector(`[data-condition="${condition}"] button`)

/** Opens a condition's own menu with a right-click, and picks an item. */
async function pickCondition(panel, who, condition, name) {
  fireEvent.contextMenu(conditionLabelOf(panel, who, condition))
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  fireEvent.click(
    await within(document.body).findByRole('menuitem', {
      name: new RegExp(`${escaped}$`),
    }),
  )
}

const conditionText = (panel, who, condition) =>
  row(panel, who)
    .querySelector(`[data-condition="${condition}"]`)
    ?.textContent.trim()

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
      name: /Add a Creature…$/,
    })
    expect(
      within(document.body).queryByRole('menuitem', {
        name: /Start Encounter$/,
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
    // Before the encounter a blank value is a faded dashed box holding the
    // field's name, as in the homebrew editor.
    expect(initiativeText(panel, 'Typha')).toBe('init')
    for (const blank of [
      typha.querySelector('[data-initiative-label]'),
      typha.querySelector('[data-hp]'),
      typha.querySelector('[data-notes]'),
    ])
      expect(getComputedStyle(blank).borderTopStyle).toBe('dashed')
    const init = await editField(
      panel,
      'Typha',
      '[data-initiative-label]',
      '[data-initiative]',
    )
    expect(init.value).toBe('')
    expect(init.placeholder).toBe('init')
    fireEvent.keyDown(init, { key: 'Escape' })
    await waitFor(() => expect(initiativeText(panel, 'Typha')).toBe('init'))
    expect(hpText(panel, 'Typha')).toBe('hp')
    // The second line is always there, with the notes as a label.
    expect(typha.querySelector('[data-second]')).toBeTruthy()
    expect(typha.querySelector('[data-notes]').textContent.trim()).toBe('notes')
    expect(typha.querySelector('[data-notes]').className).toContain('blank')
    // A PC follows the party, so it has no remove button.
    expect(typha.querySelector('[data-remove]')).toBe(null)
    // Blank HP asks for the HP itself, not a change.
    await typeHp(panel, 'Typha', '30')
    await waitFor(() => expect(hpText(panel, 'Typha')).toBe('30'))
    expect(puts.at(-1).entries[0]).toMatchObject({ hp: 30, maxHp: 30 })
  })
})

describe('Initiative panel: before the encounter', () => {
  test('a table with a header and every value as a label, no fields', async () => {
    const { panel } = await openInitiative()
    expect(header(panel)).toEqual(['Init', 'Name', 'HP', '', ''])
    expect(names(panel)).toEqual(['Grom', 'Abyssal Hound'])
    const hound = row(panel, 'Abyssal Hound')
    expect(hound.querySelector('[data-name]').textContent).toContain(
      'Abyssal Hound',
    )
    // Every value is a label until clicked.
    expect(hound.querySelectorAll('input:not([type="checkbox"])')).toHaveLength(
      0,
    )
    expect(hound.querySelector('[data-notes]').textContent.trim()).toBe(
      'Per +7',
    )
    // No line divides the rows.
    expect(hound.className).toContain('row')
    expect(initiativeText(panel, 'Abyssal Hound')).toBe('20')
    expect(hpText(panel, 'Abyssal Hound')).toBe('18')
    expect(row(panel, 'Grom').textContent).toContain('PC')
    // Max HP and the old buttons are gone.
    expect(panel.textContent).not.toMatch(
      /max hp|damage|\bheal\b|round|roll for|\bsort\b|previous/i,
    )
    expect(panel.querySelector('[data-next]')).toBe(null)
  })

  test('initiative: a click edits it, a click outside or Enter keeps it, a bad number goes back', async () => {
    const { panel } = await openInitiative()
    const field = await editField(
      panel,
      'Grom',
      '[data-initiative-label]',
      '[data-initiative]',
    )
    expect(field.value).toBe('12')
    fireEvent.input(field, { target: { value: '15.5' } })
    // A click outside takes the focus away.
    fireEvent.focusOut(field)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].initiative).toBe(15.5)
    await waitFor(() => expect(initiativeText(panel, 'Grom')).toBe('15.5'))
    const again = await editField(
      panel,
      'Grom',
      '[data-initiative-label]',
      '[data-initiative]',
    )
    fireEvent.input(again, { target: { value: 'fast' } })
    fireEvent.focusOut(again)
    await waitFor(() => expect(initiativeText(panel, 'Grom')).toBe('15.5'))
    expect(puts).toHaveLength(1)
    // Enter keeps it too.
    const third = await editField(
      panel,
      'Grom',
      '[data-initiative-label]',
      '[data-initiative]',
    )
    fireEvent.input(third, { target: { value: '9' } })
    fireEvent.keyDown(third, { key: 'Enter' })
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[0].initiative).toBe(9)
    await waitFor(() => expect(initiativeText(panel, 'Grom')).toBe('9'))
  })

  test('initiative typed on one copy of a creature sets it on every copy', async () => {
    combat = {
      ...combat,
      entries: [
        ...combat.entries,
        entry({
          id: 'h2',
          name: 'Abyssal Hound',
          card: 'Abyssal Hound',
          initiative: 4,
        }),
        entry({ id: 'b1', name: 'Bandit', initiative: 3 }),
      ],
    }
    const { panel } = await openInitiative()
    const hound = panel.querySelectorAll('[data-entry="Abyssal Hound"]')[1]
    fireEvent.click(hound.querySelector('[data-initiative-label]'))
    const field = await waitFor(() => {
      const el = hound.querySelector('[data-initiative]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(field, { target: { value: '17' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(puts).toHaveLength(1))
    const by = (id) => puts[0].entries.find((e) => e.id === id)
    expect(
      puts[0].entries
        .filter((e) => e.card === 'Abyssal Hound')
        .map((e) => e.initiative),
    ).toEqual([17, 17])
    // Another creature and the party keep theirs.
    expect(by('b1').initiative).toBe(3)
    expect(puts[0].entries.find((e) => e.name === 'Grom').initiative).toBe(12)
  })

  test("an NPC's name edits in place from Rename; a PC's name comes from the party", async () => {
    const { panel } = await openInitiative()
    expect(row(panel, 'Grom').querySelector('[data-name] button')).toBe(null)
    const field = await renameField(panel, 'Abyssal Hound')
    expect(field.value).toBe('Abyssal Hound')
    fireEvent.input(field, { target: { value: ' Hound leader ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(names(panel)).toEqual(['Grom', 'Hound leader']))
    expect(puts.at(-1).entries[1]).toMatchObject({
      name: 'Hound leader',
      card: 'Abyssal Hound',
    })
    // A name another row has gets a number.
    const taken = await renameField(panel, 'Hound leader')
    fireEvent.input(taken, { target: { value: 'grom' } })
    fireEvent.keyDown(taken, { key: 'Enter' })
    await waitFor(() => expect(names(panel)).toEqual(['Grom', 'grom 2']))
    // A blank name keeps the old one.
    const blank = await renameField(panel, 'grom 2')
    fireEvent.input(blank, { target: { value: '  ' } })
    fireEvent.focusOut(blank)
    await waitFor(() =>
      expect(
        row(panel, 'grom 2').querySelector('[data-name-label]'),
      ).toBeTruthy(),
    )
    expect(puts).toHaveLength(2)
  })

  test('the header and rows share one set of columns, before and during the encounter', async () => {
    const { panel } = await openInitiative()
    const table = panel.querySelector('[role="table"]')
    const css = [...document.querySelectorAll('style')]
      .map((el) => el.textContent)
      .join('')
      .replace(/\s+/g, '')
    // Every row, the header included, takes the table's columns.
    expect(css).toContain('grid-template-columns:subgrid')
    // The header's smaller text is on its cells, so the em widths do not
    // shrink with it.
    expect(css).not.toMatch(/\.head\{[^}]*font-size/)
    const head = table.querySelector('.head')
    expect(head.style.gridTemplateColumns).toBe('')
    expect(table.style.getPropertyValue('--columns')).toContain('3.5em')
    // Header cells and row cells match one for one.
    const cells = (el) =>
      [...el.children].filter((c) => !c.hasAttribute('data-second')).length
    expect(cells(head)).toBe(cells(row(panel, 'Grom')))
    // No turn marker column before the encounter.
    expect(panel.querySelector('.marker')).toBe(null)
    expect(table.style.getPropertyValue('--columns').split(' ')[0]).toBe(
      '3.5em',
    )
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(panel.querySelector('[data-next]')).toBeTruthy())
    const headDuring = panel.querySelector('[role="table"] .head')
    expect(cells(headDuring)).toBe(cells(row(panel, 'Grom')))
  })

  test("the fields use lower-case onfocusout, which the browser's Preact fires", async () => {
    const { readFileSync } = await import('node:fs')
    for (const file of ['initiative-panel.mjs', 'conditions.mjs']) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8')
      expect(source).not.toMatch(/onFocus(Out|In)=/)
    }
  })

  test('Start Encounter sorts, hides Init and marks the first turn', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ active: true, turn: 0 })
    expect(puts[0]).not.toHaveProperty('round')
    expect(names(panel)).toEqual(['Abyssal Hound', 'Grom'])
    expect(header(panel)).toEqual(['', 'Name', 'HP', '', ''])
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

  test('Start Encounter is in the menu too', async () => {
    const { panel } = await openInitiative()
    await pick(menu(panel), 'Start Encounter')
    await waitFor(() => expect(puts.at(-1)?.active).toBe(true))
  })

  test('rows reorder by dragging onto an outlined row, which they take the place of', async () => {
    combat = {
      ...combat,
      entries: [
        ...combat.entries,
        entry({ id: 'bandit', name: 'Bandit', initiative: 5 }),
      ],
    }
    const { panel } = await openInitiative()
    const grom = row(panel, 'Grom')
    const hound = row(panel, 'Abyssal Hound')
    const data = dragData('grom')
    fireEvent.pointerDown(grom)
    expect(grom.draggable).toBe(true)
    fireEvent.dragStart(grom, { dataTransfer: data })
    await waitFor(() => expect(grom.hasAttribute('data-dragging')).toBe(true))
    // Over itself nothing lights up; over the Hound, the Hound is outlined.
    fireEvent.dragOver(grom, { dataTransfer: data })
    expect(grom.dataset.drop).toBeUndefined()
    fireEvent.dragOver(hound, { dataTransfer: data })
    await waitFor(() => expect(hound.dataset.drop).toBe('over'))
    fireEvent.drop(hound, { dataTransfer: data })
    await waitFor(() =>
      expect(names(panel)).toEqual(['Abyssal Hound', 'Grom', 'Bandit']),
    )
    expect(panel.querySelector('[data-drop]')).toBe(null)
    expect(puts.at(-1).entries.map((e) => e.id)).toEqual([
      'hound',
      'grom',
      'bandit',
    ])
    // Moving up, a row goes before the one it is dropped on.
    const up = dragData('bandit')
    fireEvent.dragStart(row(panel, 'Bandit'), { dataTransfer: up })
    fireEvent.drop(row(panel, 'Abyssal Hound'), { dataTransfer: up })
    await waitFor(() =>
      expect(names(panel)).toEqual(['Bandit', 'Abyssal Hound', 'Grom']),
    )
    // A press on a control does not start a drag.
    fireEvent.pointerDown(grom.querySelector('[data-initiative-label]'))
    expect(grom.draggable).toBe(false)
    // Other drags (files, cards) are not taken.
    const other = { types: ['Files'], getData: () => '' }
    fireEvent.dragOver(grom, { dataTransfer: other })
    expect(grom.dataset.drop).toBeUndefined()
  })

  test('the empty row at the end takes a dropped row, and a click adds a creature', async () => {
    const { panel } = await openInitiative()
    const end = panel.querySelector('[data-row-end]')
    expect(end.textContent.trim()).toBe('add a creature…')
    // It starts in the name column, past the labels' padding and border, so
    // its edge lines up with the names' text.
    const style = getComputedStyle(end)
    expect(style.gridColumn || style.gridColumnStart).toMatch(/^2/)
    expect(style.marginLeft).toBe('calc(4px + 2px)')
    const data = dragData('grom')
    fireEvent.dragStart(row(panel, 'Grom'), { dataTransfer: data })
    fireEvent.dragOver(end, { dataTransfer: data })
    await waitFor(() => expect(end.dataset.drop).toBe('over'))
    fireEvent.drop(end, { dataTransfer: data })
    await waitFor(() => expect(names(panel)).toEqual(['Abyssal Hound', 'Grom']))
    expect(end.dataset.drop).toBeUndefined()
    // Other drags are not taken.
    fireEvent.dragOver(end, {
      dataTransfer: { types: ['Files'], getData: () => '' },
    })
    expect(end.dataset.drop).toBeUndefined()
    fireEvent.click(end)
    await waitFor(() =>
      expect(
        within(document.body).getByRole('dialog', { name: /Add/ }),
      ).toBeTruthy(),
    )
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

  test('during the encounter a blank value is a dash, not a dashed box', async () => {
    combat = {
      ...combat,
      entries: [...combat.entries, entry({ id: 'b1', name: 'Bandit' })],
    }
    const { panel } = await openInitiative()
    const hp = row(panel, 'Bandit').querySelector('[data-hp]')
    expect(hp.textContent.trim()).toBe('—')
    expect(getComputedStyle(hp).borderTopStyle).not.toBe('dashed')
    expect(
      getComputedStyle(row(panel, 'Bandit').querySelector('[data-notes]'))
        .borderTopStyle,
    ).not.toBe('dashed')
  })

  test('Next Turn wraps; a click on a row jumps the turn there', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() =>
      expect(row(panel, 'Abyssal Hound').hasAttribute('data-current')).toBe(
        true,
      ),
    )
    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() => expect(puts.at(-1).turn).toBe(0))
    // Rename edits the name and leaves the turn.
    const field = await renameField(panel, 'Abyssal Hound')
    fireEvent.click(field)
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(puts.at(-1).turn).toBe(0)
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('.marker'))
    await waitFor(() => expect(puts.at(-1).turn).toBe(1))
    // A click on a control in the row does not move the turn.
    const count = puts.length
    fireEvent.click(row(panel, 'Grom').querySelector('[data-row-menu]'))
    await within(document.body).findByRole('menuitem', {
      name: /Add a Condition…$/,
    })
    expect(puts).toHaveLength(count)
  })

  test('HP: Apply Damage takes the number off; a minus number heals; kept between 0 and max', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-hp]'))
    const prompt = await waitFor(() => {
      const el = document.querySelector('[data-number-prompt]')
      expect(el).toBeTruthy()
      return el
    })
    expect(prompt.querySelector('label').textContent).toBe('Apply Damage')
    expect(prompt.querySelector('small')).toBe(null)
    fireEvent.keyDown(prompt.querySelector('input'), { key: 'Escape' })
    await typeHp(panel, 'Abyssal Hound', '5')
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('13'))
    await typeHp(panel, 'Abyssal Hound', '-50')
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('18'))
    await typeHp(panel, 'Abyssal Hound', '99')
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('0'))
    expect(row(panel, 'Abyssal Hound').hasAttribute('data-down')).toBe(true)
    expect(puts.at(-1).entries[1]).toMatchObject({ hp: 0, maxHp: 18 })
  })

  test('HP: a click outside applies what is typed; with nothing typed it just closes', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-hp]'))
    // The change field has the focus as the pop-up opens.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        document.querySelector('[data-number-prompt] input'),
      ),
    )
    fireEvent.mouseDown(document.body)
    await typeHp(panel, 'Abyssal Hound', '4', 'Tab')
    fireEvent.mouseDown(document.body)
    await waitFor(() => expect(hpText(panel, 'Abyssal Hound')).toBe('14'))
    expect(document.querySelector('[data-number-prompt]')).toBe(null)
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-hp]'))
    await waitFor(() =>
      expect(document.querySelector('[data-number-prompt]')).toBeTruthy(),
    )
    fireEvent.mouseDown(document.body)
    await waitFor(() =>
      expect(document.querySelector('[data-number-prompt]')).toBe(null),
    )
    expect(puts).toHaveLength(1)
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

  test('items and spells sit in popups, not checkboxes', async () => {
    const { panel } = await openInitiative()
    const hound = row(panel, 'Abyssal Hound')
    expect(hound.querySelector('input[type="checkbox"]')).toBe(null)
    const items = hound.querySelector('[data-uses-button="item"]')
    expect(items.textContent.trim()).toBe('Items (1)')
    expect(
      hound.querySelector('[data-uses-button="spell"]').textContent.trim(),
    ).toBe('Spells (1)')
    fireEvent.click(items)
    const popup = await waitFor(() => {
      const el = document.querySelector('[data-uses-panel="item"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(popup.getAttribute('aria-label')).toBe('Items: Abyssal Hound')
    expect(popup.textContent).toContain('healing potion ×2')
    // Its button toggles it.
    fireEvent.mouseDown(items)
    fireEvent.click(items)
    await waitFor(() =>
      expect(document.querySelector('[data-uses-panel]')).toBe(null),
    )
  })

  test("the second line's conditions and uses have the name's box, so their text lines up", async () => {
    const { panel } = await openInitiative()
    const hound = row(panel, 'Abyssal Hound')
    const box = (el) => {
      const style = getComputedStyle(el)
      return [style.paddingLeft, style.borderLeftWidth]
    }
    const name = box(hound.querySelector('.label'))
    expect(name).toEqual(['4px', '2px'])
    expect(
      box(
        hound.querySelector('[data-condition="condition/frightened"] button'),
      ),
    ).toEqual(name)
    expect(box(hound.querySelector('[data-uses-button="item"]'))).toEqual(name)
  })

  test('a use counts down from its menu while the popup stays open', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(
      row(panel, 'Abyssal Hound').querySelector('[data-uses-button="item"]'),
    )
    const potion = () =>
      document.querySelector('[data-uses-panel="item"] [data-use="0"] button')
    await waitFor(() => expect(potion()).toBeTruthy())
    fireEvent.contextMenu(potion())
    const subtract = await within(document.body).findByRole('menuitem', {
      name: /Subtract one \(1\)$/,
    })
    // A click in the menu is not a click outside the popup under it.
    fireEvent.mouseDown(subtract)
    fireEvent.click(subtract)
    await waitFor(() => expect(puts.at(-1)?.entries[1].uses[0].count).toBe(1))
    expect(document.querySelector('[data-uses-panel="item"]')).toBeTruthy()
    expect(potion().textContent.trim()).toBe('healing potion')

    // Set the number…: the prompt is a third layer.
    fireEvent.contextMenu(potion())
    const set = await within(document.body).findByRole('menuitem', {
      name: /Set the Number…$/,
    })
    fireEvent.mouseDown(set)
    fireEvent.click(set)
    const input = await waitFor(() => {
      const el = document.querySelector('#number-prompt-input')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.mouseDown(input)
    fireEvent.input(input, { target: { value: '0' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(puts.at(-1)?.entries[1].uses[0].count).toBe(0))
    expect(document.querySelector('[data-uses-panel="item"]')).toBeTruthy()
    await waitFor(() =>
      expect(
        document.querySelector('[data-uses-panel="item"] [data-use="0"]')
          .dataset.spent,
      ).toBe(''),
    )
    // Escape closes the popup; a click outside would too.
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() =>
      expect(document.querySelector('[data-uses-panel]')).toBe(null),
    )
  })

  test('an item use with no id links to the item entry of its name', async () => {
    itemLinks = { 'healing potion': 'item/healing-potion' }
    const { panel } = await openInitiative()
    fireEvent.click(
      row(panel, 'Abyssal Hound').querySelector('[data-uses-button="item"]'),
    )
    const potion = () =>
      document.querySelector('[data-uses-panel="item"] [data-use="0"] button')
    await waitFor(() =>
      expect(potion()?.hasAttribute('aria-haspopup')).toBe(false),
    )
    fireEvent.click(potion())
    await waitFor(() =>
      expect(
        document.querySelector('[data-rules-view="item/healing-potion"]'),
      ).toBeTruthy(),
    )
    // The use itself is not rewritten.
    expect(puts.every((put) => !put.entries[1].uses[0].id)).toBe(true)
  })

  test('an item use whose name matches no item entry keeps its count menu', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(
      row(panel, 'Abyssal Hound').querySelector('[data-uses-button="item"]'),
    )
    const potion = await waitFor(() => {
      const el = document.querySelector(
        '[data-uses-panel="item"] [data-use="0"] button',
      )
      expect(el).toBeTruthy()
      return el
    })
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(potion.getAttribute('aria-haspopup')).toBe('menu')
  })

  test('spells are grouped by rank, and a click opens the spell', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(
      row(panel, 'Abyssal Hound').querySelector('[data-uses-button="spell"]'),
    )
    const rank = await waitFor(() => {
      const el = document.querySelector(
        '[data-uses-panel="spell"] [data-rank="1"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(rank.textContent.replace(/\s+/g, ' ').trim()).toBe('1st Fear')
    fireEvent.click(rank.querySelector('button'))
    await waitFor(() =>
      expect(
        document.querySelector('[data-rules-view="spell/fear?rank=1"]'),
      ).toBeTruthy(),
    )
    // Opening the spell keeps the popup open.
    expect(document.querySelector('[data-uses-panel="spell"]')).toBeTruthy()
  })

  test("a condition's label opens its own menu: rules, raise, lower to 0, set, remove", async () => {
    const { panel, state } = await openInitiative()
    await waitFor(() =>
      expect(
        conditionText(panel, 'Abyssal Hound', 'condition/frightened'),
      ).toBe('Frightened 2'),
    )
    // The row menu no longer carries condition actions.
    fireEvent.click(rowMenu(panel, 'Abyssal Hound'))
    await within(document.body).findByRole('menuitem', {
      name: /Add a Condition…$/,
    })
    expect(
      within(document.body).queryByRole('menuitem', { name: /Frightened/ }),
    ).toBe(null)
    hideContextMenu()

    await pickCondition(
      panel,
      'Abyssal Hound',
      'condition/frightened',
      'Raise to Frightened 3',
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[1].conditions).toEqual([
      { id: 'condition/frightened', value: 3 },
    ])
    for (const [to, count] of [
      [2, 2],
      [1, 3],
      [0, 4],
    ]) {
      await pickCondition(
        panel,
        'Abyssal Hound',
        'condition/frightened',
        `Lower to Frightened ${to}`,
      )
      await waitFor(() => expect(puts).toHaveLength(count))
    }
    // At 0 it stays on, and cannot go lower.
    await waitFor(() =>
      expect(
        conditionText(panel, 'Abyssal Hound', 'condition/frightened'),
      ).toBe('Frightened 0'),
    )
    fireEvent.contextMenu(
      conditionLabelOf(panel, 'Abyssal Hound', 'condition/frightened'),
    )
    await within(document.body).findByRole('menuitem', {
      name: /Raise to Frightened 1$/,
    })
    // The rules are on the left click, not in the menu.
    expect(
      within(document.body).queryByRole('menuitem', { name: /rules/ }),
    ).toBe(null)
    expect(
      within(document.body).queryByRole('menuitem', { name: /Lower to/ }),
    ).toBe(null)
    hideContextMenu()

    // Set the number: a pop-up by the label.
    await pickCondition(
      panel,
      'Abyssal Hound',
      'condition/frightened',
      'Set the Number…',
    )
    const input = await waitFor(() => {
      const el = document.querySelector('[data-number-prompt] input')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(input, { target: { value: '4' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() =>
      expect(
        conditionText(panel, 'Abyssal Hound', 'condition/frightened'),
      ).toBe('Frightened 4'),
    )

    // A left click shows its rules beside, at its number, and changes nothing.
    const count = puts.length
    fireEvent.click(
      conditionLabelOf(panel, 'Abyssal Hound', 'condition/frightened'),
    )
    expect(document.querySelector('[role="menu"]')).toBe(null)
    expect(puts).toHaveLength(count)
    await waitFor(() =>
      expect(
        state.floating.value.some((p) => p.target?.kind === 'rules') ||
          document.querySelector(
            '[data-rules-view="condition/frightened?value=4"]',
          ),
      ).toBeTruthy(),
    )

    await pickCondition(
      panel,
      'Abyssal Hound',
      'condition/frightened',
      'Remove Frightened 4',
    )
    await waitFor(() => expect(puts.at(-1).entries[1].conditions).toEqual([]))
  })

  test('a condition without a number can be given one', async () => {
    combat.entries[0].conditions = [{ id: 'condition/off-guard', value: null }]
    const { panel } = await openInitiative()
    await pickCondition(
      panel,
      'Grom',
      'condition/off-guard',
      'Raise to Off Guard 1',
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].conditions).toEqual([
      { id: 'condition/off-guard', value: 1 },
    ])
  })

  test('the condition search adds from the library or takes the text typed, at 0', async () => {
    const { panel } = await openInitiative()
    await pick(rowMenu(panel, 'Grom'), 'Add a Condition…')
    const picker = await waitFor(() => {
      const el = document.querySelector('[data-condition-picker]')
      expect(
        el.querySelector('[data-pick-condition="condition/off-guard"]'),
      ).toBeTruthy()
      return el
    })
    expect(picker.textContent).toContain('Find a condition, or type your own')
    expect(picker.querySelector('#condition-picker-value')).toBe(null)
    expect(document.body.textContent).toContain('Add Condition')
    // A condition with a value says so in its name, on one line.
    expect(
      picker
        .querySelector('[data-pick-condition="condition/frightened"]')
        .textContent.trim(),
    ).toBe('Frightened (has a value)')
    expect(
      picker.querySelector(
        '[data-pick-condition="condition/frightened"] small',
      ),
    ).toBe(null)
    fireEvent.click(
      picker.querySelector('[data-pick-condition="condition/frightened"]'),
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].conditions).toEqual([
      { id: 'condition/frightened', value: 1 },
    ])
    await waitFor(() =>
      expect(conditionText(panel, 'Grom', 'condition/frightened')).toBe(
        'Frightened 1',
      ),
    )

    // Text that matches no condition: an action takes it as typed.
    await pick(rowMenu(panel, 'Grom'), 'Add a Condition…')
    const filter = await waitFor(() =>
      document.querySelector('#condition-picker-filter'),
    )
    fireEvent.input(filter, { target: { value: 'Marked by the ranger' } })
    const action = await waitFor(() => {
      const el = document.querySelector('[data-pick-text]')
      expect(el).toBeTruthy()
      return el
    })
    expect(action.textContent).toContain('Add "Marked by the ranger"')
    fireEvent.click(action)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[0].conditions).toEqual([
      { id: 'condition/frightened', value: 1 },
      { text: 'Marked by the ranger', value: 0 },
    ])
    await waitFor(() =>
      expect(conditionText(panel, 'Grom', 'Marked by the ranger')).toBe(
        'Marked by the ranger 0',
      ),
    )
    // It has no rules, so a left click opens its menu.
    fireEvent.click(conditionLabelOf(panel, 'Grom', 'Marked by the ranger'))
    await within(document.body).findByRole('menuitem', {
      name: /Remove Marked by the ranger 0$/,
    })
    hideContextMenu()
    // It goes up and down like any other.
    await pickCondition(
      panel,
      'Grom',
      'Marked by the ranger',
      'Raise to Marked by the ranger 1',
    )
    await waitFor(() =>
      expect(conditionText(panel, 'Grom', 'Marked by the ranger')).toBe(
        'Marked by the ranger 1',
      ),
    )

    // Enter on a library name picks it; other text is taken as typed.
    await pick(rowMenu(panel, 'Grom'), 'Add a Condition…')
    const again = await waitFor(() =>
      document.querySelector('#condition-picker-filter'),
    )
    fireEvent.input(again, { target: { value: 'off-guard' } })
    fireEvent.keyDown(again, { key: 'Enter' })
    await waitFor(() =>
      expect(puts.at(-1).entries[0].conditions.at(-1)).toEqual({
        id: 'condition/off-guard',
        value: null,
      }),
    )
    await pick(rowMenu(panel, 'Grom'), 'Add a Condition…')
    const third = await waitFor(() =>
      document.querySelector('#condition-picker-filter'),
    )
    fireEvent.input(third, { target: { value: 'Hasted' } })
    fireEvent.keyDown(third, { key: 'Enter' })
    await waitFor(() =>
      expect(puts.at(-1).entries[0].conditions.at(-1)).toEqual({
        text: 'Hasted',
        value: 0,
      }),
    )
  })

  test('notes: always on the second line as a label; a click edits, a click outside or Enter keeps, Escape puts back', async () => {
    const { panel } = await openInitiative()
    const label = () => row(panel, 'Grom').querySelector('[data-notes]')
    expect(label().textContent.trim()).toBe('notes')
    expect(row(panel, 'Grom').querySelector('[data-notes-field]')).toBe(null)
    // The row menu has no notes item: the label is always there.
    fireEvent.click(rowMenu(panel, 'Grom'))
    await within(document.body).findByRole('menuitem', {
      name: /Add a Condition…$/,
    })
    expect(
      within(document.body).queryByRole('menuitem', { name: /notes/i }),
    ).toBe(null)
    hideContextMenu()

    const field = await editField(
      panel,
      'Grom',
      '[data-notes]',
      '[data-notes-field]',
    )
    expect(field.value).toBe('')
    fireEvent.input(field, { target: { value: ' hiding behind the cart ' } })
    fireEvent.focusOut(field)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].notes).toBe('hiding behind the cart')
    await waitFor(() =>
      expect(label().textContent.trim()).toBe('hiding behind the cart'),
    )
    // Escape puts back what was saved.
    const again = await editField(
      panel,
      'Grom',
      '[data-notes]',
      '[data-notes-field]',
    )
    fireEvent.input(again, { target: { value: 'gone' } })
    fireEvent.keyDown(again, { key: 'Escape' })
    await waitFor(() =>
      expect(label().textContent.trim()).toBe('hiding behind the cart'),
    )
    expect(puts).toHaveLength(1)
    // Enter keeps an edit.
    const third = await editField(
      panel,
      'Grom',
      '[data-notes]',
      '[data-notes-field]',
    )
    fireEvent.input(third, { target: { value: 'behind the cart' } })
    fireEvent.keyDown(third, { key: 'Enter' })
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[0].notes).toBe('behind the cart')
    // Leaving it unchanged saves nothing.
    const fourth = await editField(
      panel,
      'Grom',
      '[data-notes]',
      '[data-notes-field]',
    )
    fireEvent.focusOut(fourth)
    await waitFor(() => expect(label()).toBeTruthy())
    expect(puts).toHaveLength(2)
    // Clicking the notes does not move the turn.
    expect(puts.at(-1).turn).toBe(0)
    // Another window's change shows.
    streams[0].push({
      ...combat,
      entries: [
        { ...combat.entries[0], notes: 'on the roof' },
        combat.entries[1],
      ],
    })
    await waitFor(() => expect(label().textContent.trim()).toBe('on the roof'))
  })

  test('the trash and the row menu remove an NPC; the turn stays put', async () => {
    combat.turn = 0
    const { panel } = await openInitiative()
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-remove]'))
    await waitFor(() => expect(names(panel)).toEqual(['Grom']))
    expect(puts.at(-1)).toMatchObject({ turn: 0 })
  })

  test("a click on a name floats the row's card, or does nothing", async () => {
    // Grom's card is his party member's, which his row follows.
    party.members[0].card = 'Grom'
    combat = {
      ...combat,
      entries: [
        ...combat.entries.map((e) =>
          e.id === 'grom' ? { ...e, card: 'Grom' } : e,
        ),
        entry({ id: 'bandit', name: 'Bandit', initiative: 5 }),
      ],
    }
    const { panel, state } = await openInitiative()
    const name = (who) => row(panel, who).querySelector('[data-name-label]')
    expect(name('Abyssal Hound').getAttribute('aria-label')).toBe(
      "Show Abyssal Hound's homebrew",
    )
    fireEvent.click(name('Abyssal Hound'))
    fireEvent.click(name('Grom'))
    const cards = () =>
      state.floating.value
        .map((c) => c.id)
        .filter((id) => id.startsWith('card:'))
    await waitFor(() =>
      expect(cards()).toEqual(['card:Abyssal Hound', 'card:Grom']),
    )
    // A name that shows something is a dotted-underline button.
    const look = getComputedStyle(name('Abyssal Hound'))
    expect(look.textDecorationStyle).toBe('dotted')
    expect(look.cursor).toBe('pointer')
    expect(getComputedStyle(name('Grom')).textDecorationStyle).toBe('dotted')
    expect(getComputedStyle(name('Bandit')).textDecorationLine).not.toBe(
      'underline',
    )
    // A row with no card: the click changes nothing and opens no field.
    expect(name('Bandit').getAttribute('aria-label')).toBe('Bandit')
    fireEvent.click(name('Bandit'))
    expect(row(panel, 'Bandit').querySelector('[data-name-field]')).toBe(null)
    expect(cards()).toHaveLength(2)
    expect(puts).toEqual([])
  })

  test('the row menu floats the card', async () => {
    const { panel, state } = await openInitiative()
    await pick(rowMenu(panel, 'Abyssal Hound'), 'Show the Homebrew')
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain(
        'card:Abyssal Hound',
      ),
    )
  })

  test('an elite row shows its card elite', async () => {
    combat = {
      ...combat,
      entries: combat.entries.map((entry) =>
        entry.card === 'Abyssal Hound'
          ? { ...entry, name: 'Elite Abyssal Hound', adjustment: 'elite' }
          : entry,
      ),
    }
    const { panel, state } = await openInitiative()
    await pick(rowMenu(panel, 'Elite Abyssal Hound'), 'Show the Homebrew')
    await waitFor(() =>
      expect(state.floating.value).toContainEqual(
        expect.objectContaining({
          id: 'card:Abyssal Hound?adjustment=elite',
          title: 'Elite Abyssal Hound',
        }),
      ),
    )
  })

  test('a creature added from the menu joins at the end, with no initiative asked', async () => {
    combat = {
      ...combat,
      entries: [
        { ...combat.entries[1] }, // Hound, 20
        { ...combat.entries[0] }, // Grom, 12
      ],
      turn: 1,
    }
    const { panel } = await openInitiative()
    await pick(menu(panel), 'Add a Creature…')
    const form = await waitFor(() => {
      const el = document.querySelector('[data-add-form]')
      expect(el).toBeTruthy()
      return el
    })
    expect(form.querySelector('#combat-add-initiative')).toBe(null)
    // A name is needed.
    fireEvent.click(document.querySelector('[data-confirm="add"]'))
    await within(form).findByText('Give the creature a name.')
    fireEvent.input(form.querySelector('#combat-add-name'), {
      target: { value: 'Goblin' },
    })
    fireEvent.input(form.querySelector('#combat-add-hp'), {
      target: { value: '6' },
    })
    fireEvent.keyDown(form.querySelector('#combat-add-hp'), { key: 'Enter' })
    await waitFor(() =>
      expect(names(panel)).toEqual(['Abyssal Hound', 'Grom', 'Goblin']),
    )
    expect(puts.at(-1).entries[2]).toMatchObject({
      name: 'Goblin',
      kind: 'npc',
      initiative: null,
      hp: 6,
      maxHp: 6,
      notes: '',
    })
    // Grom's turn stays Grom's.
    expect(row(panel, 'Grom').hasAttribute('data-current')).toBe(true)
  })

  test('Count adds copies under one name, each with a token number', async () => {
    const { panel } = await openInitiative()
    await pick(menu(panel), 'Add a Creature…')
    const form = await waitFor(() => {
      const el = document.querySelector('[data-add-form]')
      expect(el).toBeTruthy()
      return el
    })
    expect(form.textContent).not.toContain('It joins in initiative order')
    expect(form.querySelector('#combat-add-count').value).toBe('1')
    fireEvent.input(form.querySelector('#combat-add-name'), {
      target: { value: 'Goblin' },
    })
    fireEvent.input(form.querySelector('#combat-add-hp'), {
      target: { value: '6' },
    })
    // Nothing is added for a count out of range.
    fireEvent.input(form.querySelector('#combat-add-count'), {
      target: { value: '0' },
    })
    const before = puts.length
    fireEvent.click(document.querySelector('[data-confirm="add"]'))
    await within(form).findByText('Count is a whole number from 1 to 20.')
    expect(puts).toHaveLength(before)
    fireEvent.input(form.querySelector('#combat-add-count'), {
      target: { value: '3' },
    })
    fireEvent.click(document.querySelector('[data-confirm="add"]'))
    await waitFor(() =>
      expect(names(panel).filter((n) => n === 'Goblin')).toHaveLength(3),
    )
    const goblins = puts
      .at(-1)
      .entries.filter((entry) => entry.name === 'Goblin')
    expect(goblins.map((entry) => entry.notes)).toEqual([
      'Token 1',
      'Token 2',
      'Token 3',
    ])
    expect(new Set(goblins.map((entry) => entry.id)).size).toBe(3)
    for (const goblin of goblins)
      expect(goblin).toMatchObject({ initiative: null, hp: 6, maxHp: 6 })
  })

  test('End Encounter asks first, then keeps the party only', async () => {
    const { panel } = await openInitiative()
    await pick(menu(panel), 'End Encounter…')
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
  test('a party NPC joins under its party name, tagged NPC, renamed and removed only in the Party panel', async () => {
    party = {
      level: 1,
      members: [
        { id: 'm1', name: 'Grom', kind: 'pc', maxHp: 40 },
        { id: 'm2', name: 'Rex', kind: 'npc', card: 'Wolf', maxHp: 24 },
      ],
    }
    const { panel } = await openInitiative('[data-entry="Rex"]')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries.find((e) => e.name === 'Rex')).toMatchObject({
      kind: 'npc',
      member: 'm2',
      card: 'Wolf',
      hp: 24,
    })
    const rex = row(panel, 'Rex')
    expect(rex.querySelector('.kind').textContent).toBe('NPC')
    expect(rex.querySelector('[data-remove]')).toBe(null)
    fireEvent.click(rex.querySelector('[data-row-menu]'))
    const items = await within(document.body).findAllByRole('menuitem')
    const labels = items.map((item) => item.textContent)
    expect(labels.some((label) => /Add a Condition…$/.test(label))).toBe(true)
    expect(labels.some((label) => /Rename$|Remove Rex$/.test(label))).toBe(
      false,
    )
    // Renamed in the party, the row keeps its place and takes the name.
    const before = puts.at(-1).entries.find((e) => e.member === 'm2').id
    partyStore.value = {
      level: 1,
      members: [party.members[0], { ...party.members[1], name: 'Fang' }],
    }
    await waitFor(() => expect(row(panel, 'Fang')).toBeTruthy())
    expect(puts.at(-1).entries.find((e) => e.member === 'm2').id).toBe(before)
  })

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
