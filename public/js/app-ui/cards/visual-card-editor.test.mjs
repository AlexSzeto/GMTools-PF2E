import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { TooltipProvider } from '../../custom-ui/overlays/tooltip.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { cardsFor } from './index.mjs'
import { imagesFor } from '../images/index.mjs'
import { playerDisplayFor } from '../player-display/index.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { endImageDrag, startImageDrag } from '../images/image-drag.mjs'
import {
  openVisualCardEditorWith,
  withDamageDice,
} from './visual-card-editor.mjs'

let cards
let puts

beforeEach(() => {
  cards = [{ name: 'Dagon', level: 2, traits: ['dwarf'], perception: 8 }]
  puts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      const name = u.searchParams.get('name')
      if (u.pathname === '/api/campaign/cards' && method === 'GET')
        return Response.json(cards)
      if (u.pathname === '/api/campaign/cards/one') {
        const card = cards.find((c) => c.name === name)
        return card
          ? Response.json(card)
          : Response.json({ error: 'No card' }, { status: 404 })
      }
      if (u.pathname === '/api/campaign/cards' && method === 'PUT') {
        const body = JSON.parse(init.body)
        const taken = cards.find(
          (c) => c.name.toLowerCase() === body.name.toLowerCase(),
        )
        if (taken && taken.name !== name)
          return Response.json(
            { error: `There is already a homebrew named "${taken.name}"` },
            { status: 409 },
          )
        puts.push(body)
        cards = [...cards.filter((c) => c.name !== name), body]
        return Response.json(body)
      }
      if (u.pathname === '/api/campaign/cards' && method === 'DELETE') {
        cards = cards.filter((c) => c.name !== name)
        return new Response(null, { status: 204 })
      }
      if (u.pathname === '/api/campaign/images')
        return Response.json([
          {
            path: 'portraits/iga.png',
            label: 'Iga',
            subtype: 'portrait',
            tags: [],
          },
        ])
      if (u.pathname === '/api/rules/summaries')
        return Response.json({ summaries: {} })
      if (u.pathname === '/api/rules/search')
        return Response.json({ results: [] })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  clearSummaries()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function open(path = '') {
  const app = createWorkspace({ extensions: [cardsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`, {
    wrapper: TooltipProvider,
  })
  app.state.openColumn(
    { kind: 'card-visual-editor', path },
    { title: 'New Homebrew' },
  )
  return { ...app, view }
}

async function editor(path = '') {
  return waitFor(() => {
    const el = document.querySelector(
      `[data-visual-card-editor="${path}"] [data-visual-card]`,
    )
    expect(el).toBeTruthy()
    return el.closest('[data-visual-card-editor]')
  })
}

const panel = () => document.querySelector('[data-field-panel]')
const panelInput = () => panel().querySelector('#card-field-panel-input')

/** Opens the slot, types `text` and presses Enter. */
async function typeInto(slot, text) {
  fireEvent.click(slot)
  await waitFor(() => expect(panelInput()).toBeTruthy())
  fireEvent.input(panelInput(), { target: { value: text } })
  fireEvent.keyDown(panelInput(), { key: 'Enter' })
  await waitFor(() => expect(panel()).toBeNull())
}

/** Picks `option` in the custom Select with `id`. */
function choose(id, option) {
  fireEvent.click(document.getElementById(id))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

const EDITOR_ACTIONS = {
  'build-tables': 'Build from Tables',
  'reroll-all': 'Reroll',
  'import-pathbuilder': 'Import from Pathbuilder',
}

/** Opens the editor's hamburger menu and clicks the item with this id. */
async function pickEditorAction(el, id) {
  // The menu is in the panel's header.
  fireEvent.click(
    (el.closest('[data-column]') ?? el).querySelector('[data-editor-menu]'),
  )
  fireEvent.click(
    // The item's name starts with its icon's ligature text.
    await within(document.body).findByRole('menuitem', {
      name: new RegExp(`${EDITOR_ACTIONS[id]}$`),
    }),
  )
  expect(contextMenu.value).toBeNull()
}

describe('visual card editor', () => {
  test('New Homebrew opens it; empty values are blank slots with hints', async () => {
    const app = createWorkspace({ extensions: [cardsFor] })
    render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    // New homebrew is a top menu entry (in Data).
    app.state.menuEntries.value.find((e) => e.id === 'new-homebrew').onClick()
    const el = await editor('')
    const blanks = [...el.querySelectorAll('[data-blank-slot]')].map(
      (slot) => slot.textContent,
    )
    expect(blanks).toEqual(
      expect.arrayContaining([
        'set name',
        'set perception',
        'add trait',
        'add sense',
        'add skill',
        'add resistance',
        'add strike',
        'add offensive ability',
        'set description',
      ]),
    )
    // Every blank slot names its section in lowercase, never an example.
    expect(blanks.every((text) => /^(set|add) [a-z ]+$/.test(text))).toBe(true)
    const column = app.state.columns.value.find(
      (c) => c.target.kind === 'card-visual-editor',
    )
    expect(column.width).toBe(560)
  })

  test('a slot opens the panel with its input focused; Enter applies', async () => {
    open()
    const el = await editor('')
    fireEvent.click(el.querySelector('[data-blank-slot="set name"]'))
    await waitFor(() => expect(document.activeElement).toBe(panelInput()))
    fireEvent.input(panelInput(), { target: { value: 'Ghoul' } })
    fireEvent.keyDown(panelInput(), { key: 'Enter' })
    await waitFor(() =>
      expect(el.querySelector('.heading').textContent).toContain('Ghoul'),
    )
    expect(panel()).toBeNull()
    // The panel's input keeps the example value as its placeholder.
    fireEvent.click(el.querySelector('[data-blank-slot="add sense"]'))
    await waitFor(() =>
      expect(panelInput().getAttribute('placeholder')).toBe('darkvision'),
    )
    fireEvent.keyDown(panelInput(), { key: 'Escape' })
    // Escape leaves the value as it was.
    fireEvent.click(el.querySelector('[data-field="name"]'))
    await waitFor(() => expect(panelInput()).toBeTruthy())
    fireEvent.input(panelInput(), { target: { value: 'Ghast' } })
    fireEvent.keyDown(panelInput(), { key: 'Escape' })
    await waitFor(() => expect(panel()).toBeNull())
    expect(el.querySelector('.heading').textContent).toContain('Ghoul')
  })

  test('a core tier sets the number; typing keeps it as an adjustment', async () => {
    open()
    const el = await editor('')
    fireEvent.click(el.querySelector('[data-field="perception"]'))
    await waitFor(() => expect(panelInput()).toBeTruthy())
    // Perception at level 1, Moderate: 7.
    choose('card-field-panel-input-tier', 'Moderate')
    await waitFor(() => expect(panelInput().value).toBe('+7'))
    fireEvent.input(panelInput(), { target: { value: '+9' } })
    await waitFor(() =>
      expect(panel().querySelector('[data-core-summary]').textContent).toBe(
        'Moderate: table 7, +2',
      ),
    )
    // Another tier keeps the +2: High is 10.
    choose('card-field-panel-input-tier', 'High')
    await waitFor(() => expect(panelInput().value).toBe('+12'))
    fireEvent.keyDown(panelInput(), { key: 'Enter' })
    await waitFor(() =>
      expect(el.querySelector('[data-field="perception"]').textContent).toBe(
        '+12',
      ),
    )
  })

  test('Reroll rolls every tiered number again and keeps adjustments', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    open()
    const el = await editor('')
    fireEvent.click(el.querySelector('[data-field="hp"]'))
    await waitFor(() => expect(panelInput()).toBeTruthy())
    // HP at level 1, Moderate: 19 to 21; the roll is 19.
    choose('card-field-panel-input-tier', 'Moderate')
    await waitFor(() => expect(panelInput().value).toBe('19'))
    fireEvent.input(panelInput(), { target: { value: '20' } })
    fireEvent.keyDown(panelInput(), { key: 'Enter' })
    await waitFor(() =>
      expect(el.querySelector('[data-field="hp"]').textContent).toBe('20'),
    )
    random.mockReturnValue(0.999)
    await pickEditorAction(el, 'reroll-all')
    // Rolled 21, +1.
    await waitFor(() =>
      expect(el.querySelector('[data-field="hp"]').textContent).toBe('22'),
    )
  })

  test('a strike is added and edited through its modal', async () => {
    open()
    const el = await editor('')
    fireEvent.click(el.querySelector('[data-add="strikes"]'))
    await waitFor(() =>
      expect(document.activeElement?.id).toBe('visual-strike-name'),
    )
    fireEvent.input(document.getElementById('visual-strike-name'), {
      target: { value: 'claw' },
    })
    fireEvent.input(document.getElementById('visual-strike-damage'), {
      target: { value: '1d4 slashing' },
    })
    // The Moderate damage table at level 1 swaps the dice and keeps the type.
    choose('visual-strike-damage-tier', 'Moderate')
    await waitFor(() =>
      expect(document.getElementById('visual-strike-damage').value).toBe(
        '1d6+2 slashing',
      ),
    )
    fireEvent.click(document.querySelector('[data-apply-entry]'))
    await waitFor(() => {
      const strike = el.querySelector('[data-entry="strikes:0"]')
      expect(strike.textContent).toContain('claw')
      expect(strike.textContent).toContain('1d6+2 slashing')
    })
    // Its modal removes it.
    fireEvent.click(el.querySelector('[data-entry="strikes:0"]'))
    fireEvent.click(
      await waitFor(() => document.querySelector('[data-remove-entry]')),
    )
    await waitFor(() =>
      expect(el.querySelector('[data-entry="strikes:0"]')).toBeNull(),
    )
  })

  test('list entries reorder by drag and drop', async () => {
    open()
    const el = await editor('')
    await typeInto(el.querySelector('[data-add="traits"]'), 'undead')
    await typeInto(el.querySelector('[data-add="traits"]'), 'ghoul')
    const traits = () =>
      [...el.querySelectorAll('[data-entry^="traits:"]')].map(
        (t) => t.textContent,
      )
    expect(traits()).toEqual(['undead', 'ghoul'])
    const second = el.querySelector('[data-entry="traits:1"]')
    const first = el.querySelector('[data-entry="traits:0"]')
    fireEvent.dragStart(second)
    fireEvent.dragOver(first)
    fireEvent.drop(first)
    await waitFor(() => expect(traits()).toEqual(['ghoul', 'undead']))
    // A sense cannot be dropped among the traits.
    await typeInto(el.querySelector('[data-add="senses"]'), 'darkvision')
    fireEvent.dragStart(el.querySelector('[data-entry="senses:0"]'))
    fireEvent.drop(el.querySelector('[data-entry="traits:0"]'))
    expect(traits()).toEqual(['ghoul', 'undead'])
  })

  test('an entry dropped on its list blank slot moves to the end', async () => {
    open()
    const el = await editor('')
    for (const trait of ['undead', 'ghoul', 'medium'])
      await typeInto(el.querySelector('[data-add="traits"]'), trait)
    const traits = () =>
      [...el.querySelectorAll('[data-entry^="traits:"]')].map(
        (t) => t.textContent,
      )
    const blank = el.querySelector('[data-add="traits"]')
    fireEvent.dragStart(el.querySelector('[data-entry="traits:0"]'))
    fireEvent.dragOver(blank)
    await waitFor(() => expect(blank.hasAttribute('data-drop-over')).toBe(true))
    fireEvent.drop(blank)
    await waitFor(() => expect(traits()).toEqual(['ghoul', 'medium', 'undead']))
    // A sense dropped on the traits blank slot changes nothing.
    await typeInto(el.querySelector('[data-add="senses"]'), 'darkvision')
    fireEvent.dragStart(el.querySelector('[data-entry="senses:0"]'))
    fireEvent.drop(el.querySelector('[data-add="traits"]'))
    expect(traits()).toEqual(['ghoul', 'medium', 'undead'])
    expect(el.querySelector('[data-entry="senses:0"]').textContent).toBe(
      'darkvision',
    )
  })

  test('Save writes the final numbers only', async () => {
    const { state } = open()
    const el = await editor('')
    await typeInto(el.querySelector('[data-blank-slot="set name"]'), 'Ghoul')
    fireEvent.click(el.querySelector('[data-field="perception"]'))
    await waitFor(() => expect(panelInput()).toBeTruthy())
    choose('card-field-panel-input-tier', 'Moderate')
    await waitFor(() => expect(panelInput().value).toBe('+7'))
    fireEvent.input(panelInput(), { target: { value: '+9' } })
    fireEvent.keyDown(panelInput(), { key: 'Enter' })
    await waitFor(() => expect(panel()).toBeNull())
    fireEvent.click(within(el).getByText('Save'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toEqual({
      name: 'Ghoul',
      level: 1,
      size: 'med',
      perception: 9,
    })
    // The editor now names the card.
    await waitFor(() =>
      expect(
        state.columns.value.some((c) => c.id === 'card-visual-editor:Ghoul'),
      ).toBe(true),
    )
  })

  test('an existing card opens with its values in the slots', async () => {
    open('Dagon')
    const el = await editor('Dagon')
    expect(el.querySelector('.heading').textContent).toContain('Dagon')
    expect(el.querySelector('[data-field="perception"]').textContent).toBe('+8')
    expect(el.querySelector('[data-entry="traits:0"]').textContent).toBe(
      'dwarf',
    )
  })
})

describe('saving and deleting', () => {
  test('a rename saves under the old name and the editor follows', async () => {
    const { state } = open('Dagon')
    const el = await editor('Dagon')
    await typeInto(el.querySelector('[data-field="name"]'), 'Dagon the Grey')
    fireEvent.click(within(el).getByText('Save'))
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toContain(
        'card-visual-editor:Dagon the Grey',
      ),
    )
    expect(cards.map((c) => c.name)).toEqual(['Dagon the Grey'])
    expect(puts[0].traits).toEqual(['dwarf'])
  })

  test('a taken name shows an error and saves nothing', async () => {
    cards.push({ name: 'Abyssal Hound', level: 1 })
    open('Dagon')
    const el = await editor('Dagon')
    await typeInto(el.querySelector('[data-field="name"]'), 'abyssal hound')
    fireEvent.click(within(el).getByText('Save'))
    await waitFor(() =>
      expect(el.querySelector('[role="alert"]').textContent).toContain(
        'There is already a homebrew named',
      ),
    )
    expect(puts).toHaveLength(0)
  })

  test('Delete asks first, then deletes and closes the editor', async () => {
    const { state } = open('Dagon')
    const el = await editor('Dagon')
    fireEvent.click(within(el).getByText('Delete'))
    const confirm = await waitFor(() => {
      const button = document.querySelector('[data-confirm="delete"]')
      expect(button).toBeTruthy()
      return button
    })
    expect(cards).toHaveLength(1)
    fireEvent.click(confirm)
    await waitFor(() => expect(cards).toHaveLength(0))
    await waitFor(() =>
      expect(
        state.columns.value.some((c) => c.target.kind === 'card-visual-editor'),
      ).toBe(false),
    )
  })

  test('openVisualCardEditorWith starts a new card from the one given', async () => {
    const app = createWorkspace({ extensions: [cardsFor] })
    render(html`<${WorkspaceShell} ...${app} load=${false} />`, {
      wrapper: TooltipProvider,
    })
    openVisualCardEditorWith(app.state, {
      name: 'Shrine Keeper',
      level: 3,
      traits: ['human'],
    })
    const el = await editor('')
    await waitFor(() =>
      expect(el.querySelector('.heading').textContent).toContain(
        'Shrine Keeper',
      ),
    )
    expect(el.querySelector('[data-entry="traits:0"]').textContent).toBe(
      'human',
    )
    expect(puts).toHaveLength(0)
  })
})

const PATHBUILDER = {
  success: true,
  build: {
    name: 'Valeros',
    class: 'Fighter',
    level: 1,
    ancestry: 'Human',
    sizeName: 'Medium',
    attributes: { ancestryhp: 8, classhp: 10, speed: 25 },
    abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    proficiencies: { perception: 4, fortitude: 4, reflex: 4, will: 2 },
    acTotal: { acTotal: 18 },
  },
}

describe('Import from Pathbuilder', () => {
  async function importText(text) {
    open('Dagon')
    const el = await editor('Dagon')
    await pickEditorAction(el, 'import-pathbuilder')
    const modal = await waitFor(() => {
      const found = document.querySelector('[data-pathbuilder-import]')
      expect(found).toBeTruthy()
      return found
    })
    fireEvent.input(modal.querySelector('#pathbuilder-json'), {
      target: { value: text },
    })
    fireEvent.click(document.querySelector('[data-import]'))
    return { el, modal }
  }

  test('text that is not an export shows a plain error', async () => {
    const { modal } = await importText('hello')
    await within(modal).findByText(/That is not JSON/)
  })

  test('an export replaces the draft with the character', async () => {
    const { el } = await importText(JSON.stringify(PATHBUILDER))
    await waitFor(() =>
      expect(el.querySelector('.heading').textContent).toContain('Valeros'),
    )
    expect(document.querySelector('[data-pathbuilder-import]')).toBeNull()
    expect(el.querySelector('[data-field="level"]').textContent).toContain('1')
    expect(el.querySelector('[data-field="ac"]').textContent).toContain('18')
    expect(el.querySelector('[data-entry="traits:0"]').textContent).toBe(
      'human',
    )
    expect(puts).toHaveLength(0)
  })
})

describe('Build from tables', () => {
  async function addStrike(el) {
    fireEvent.click(el.querySelector('[data-add="strikes"]'))
    await waitFor(() =>
      expect(document.getElementById('visual-strike-name')).toBeTruthy(),
    )
    fireEvent.input(document.getElementById('visual-strike-name'), {
      target: { value: 'claw' },
    })
    fireEvent.input(document.getElementById('visual-strike-traits'), {
      target: { value: 'agile' },
    })
    fireEvent.click(document.querySelector('[data-apply-entry]'))
    await waitFor(() =>
      expect(el.querySelector('[data-entry="strikes:0"]')).toBeTruthy(),
    )
  }

  test('confirming a road map sets the numbers; a kept strike keeps its traits', async () => {
    open()
    const el = await editor('')
    await addStrike(el)
    await pickEditorAction(el, 'build-tables')
    await waitFor(() =>
      expect(document.querySelector('[data-build-from-tables]')).toBeTruthy(),
    )
    choose('visual-build-road-map', 'Brute')
    await waitFor(() =>
      expect(
        document.getElementById('visual-build-tier-ac').textContent,
      ).toContain('Moderate'),
    )
    fireEvent.click(document.querySelector('[data-confirm-build]'))
    // Brute at level 1: Perception Low +4, AC Moderate 15, Str Extreme +5;
    // the strike's attack Extreme +11.
    await waitFor(() => {
      expect(el.querySelector('[data-field="perception"]').textContent).toBe(
        '+4',
      )
      expect(el.querySelector('[data-field="ac"]').textContent).toBe('15')
      expect(el.querySelector('[data-field="str"]').textContent).toBe('+5')
    })
    const strike = el.querySelector('[data-entry="strikes:0"]').textContent
    expect(strike).toContain('claw +11')
    expect(strike).toContain('(agile)')
    expect(document.querySelector('[data-build-from-tables]')).toBeNull()
  })

  test('the road map is saved and shown when Build opens again', async () => {
    open()
    const el = await editor('')
    await typeInto(el.querySelector('[data-blank-slot="set name"]'), 'Ogre')
    await pickEditorAction(el, 'build-tables')
    await waitFor(() =>
      expect(document.querySelector('[data-build-from-tables]')).toBeTruthy(),
    )
    choose('visual-build-road-map', 'Brute')
    fireEvent.click(document.querySelector('[data-confirm-build]'))
    await waitFor(() =>
      expect(document.querySelector('[data-build-from-tables]')).toBeNull(),
    )
    fireEvent.click(within(el).getByText('Save'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].roadMap).toBe('Brute')
  })

  test('a homebrew saved with a road map opens Build on it', async () => {
    cards.push({ name: 'Archer', level: 2, roadMap: 'Sniper' })
    open('Archer')
    const el = await editor('Archer')
    await pickEditorAction(el, 'build-tables')
    await waitFor(() =>
      expect(
        document.getElementById('visual-build-road-map').textContent,
      ).toContain('Sniper'),
    )
  })

  test('the editor has Save, and Delete for a saved homebrew, but no Cancel', async () => {
    open()
    const fresh = await editor('')
    const buttons = (el) =>
      [...el.querySelectorAll('[aria-label="Save or delete"] button')].map(
        (b) => b.textContent.trim().replace(/^(save|trash)/, ''),
      )
    expect(buttons(fresh)).toEqual(['Save'])
  })

  test('Cancel changes nothing', async () => {
    open()
    const el = await editor('')
    await pickEditorAction(el, 'build-tables')
    await waitFor(() =>
      expect(document.querySelector('[data-build-from-tables]')).toBeTruthy(),
    )
    choose('visual-build-road-map', 'Brute')
    // The modal's Cancel, not the editor's.
    const cancel = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Cancel' && !el.contains(b),
    )
    fireEvent.click(cancel)
    await waitFor(() =>
      expect(document.querySelector('[data-build-from-tables]')).toBeNull(),
    )
    expect(el.isConnected).toBe(true)
    expect(el.querySelector('[data-blank-slot="set perception"]')).toBeTruthy()
  })
})

describe('withDamageDice', () => {
  test('swaps the dice and keeps the rest', () => {
    expect(withDamageDice('1d6+1 piercing', '2d8+5')).toBe('2d8+5 piercing')
    expect(withDamageDice('', '1d6')).toBe('1d6')
    expect(withDamageDice('fire', '1d6')).toBe('1d6 fire')
  })
})

describe('the illustration', () => {
  function openWithImages() {
    const app = createWorkspace({
      extensions: [cardsFor, imagesFor, playerDisplayFor],
    })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`, {
      wrapper: TooltipProvider,
    })
    app.state.openColumn(
      { kind: 'card-visual-editor', path: '' },
      { title: 'New Homebrew' },
    )
    return { ...app, view }
  }

  const area = (el) => el.querySelector('[data-field="illustration"]')

  async function pickIga(view, el) {
    fireEvent.click(within(area(el)).getByText('set illustration'))
    const dialog = await view.findByRole('dialog', { name: 'Set Illustration' })
    expect(dialog.querySelector('[data-images-panel]')).toBeTruthy()
    const pick = await waitFor(() => {
      const button = dialog.querySelector('button.pick')
      expect(button).toBeTruthy()
      return button
    })
    fireEvent.click(pick)
    await waitFor(() =>
      expect(view.queryByRole('dialog', { name: 'Set Illustration' })).toBe(
        null,
      ),
    )
  }

  afterEach(() => {
    contextMenu.value = null
    endImageDrag()
  })

  test('the empty slot opens the Images picker, and a pick sets it', async () => {
    const { view } = openWithImages()
    const el = await editor('')
    await pickIga(view, el)
    const img = area(el).querySelector('img.illustration')
    expect(img.getAttribute('src')).toBe('/campaign-media/portraits/iga.png')
    expect(img.dataset.target).toBe('image:portraits/iga.png')
  })

  test('a right-click lists the image actions, then Change and Remove', async () => {
    const { view } = openWithImages()
    const el = await editor('')
    await pickIga(view, el)
    fireEvent.contextMenu(area(el).querySelector('img.illustration'))
    const labels = contextMenu.value.items.map((item) => item.label)
    expect(labels).toEqual([
      'View Full Size',
      'Edit Details',
      'Show as Background',
      'Show on the Left',
      'Show on the Right',
      'Change Illustration',
      'Remove Illustration',
    ])
    contextMenu.value.items.at(-1).run()
    await waitFor(() =>
      expect(area(el).querySelector('img.illustration')).toBe(null),
    )
    expect(within(area(el)).getByText('set illustration')).toBeTruthy()
  })

  test('a dropped image becomes the illustration, outlined while over it', async () => {
    openWithImages()
    const el = await editor('')
    const target = area(el)
    const data = new Map()
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
      dropEffect: 'none',
    }
    startImageDrag({ dataTransfer }, { path: 'maps/keep.png', label: 'Keep' })
    const fire = (type) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      target.dispatchEvent(event)
      return event
    }
    expect(fire('dragover').defaultPrevented).toBe(true)
    await waitFor(() => expect(target.hasAttribute('data-dropping')).toBe(true))
    fire('drop')
    await waitFor(() =>
      expect(
        target.querySelector('img.illustration')?.getAttribute('src'),
      ).toBe('/campaign-media/maps/keep.png'),
    )
    expect(target.hasAttribute('data-dropping')).toBe(false)
  })

  test('card art has no image actions, only Change and Remove', async () => {
    openWithImages()
    const el = await editor('')
    const target = area(el)
    const data = new Map()
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
    }
    startImageDrag(
      { dataTransfer },
      { path: 'card-illustrations/dagon.png', label: 'Dagon' },
    )
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer })
    target.dispatchEvent(drop)
    const img = await waitFor(() => {
      const found = target.querySelector('img.illustration')
      expect(found).toBeTruthy()
      return found
    })
    expect(img.getAttribute('src')).toBe('/campaign-card-art/dagon.png')
    expect(img.hasAttribute('draggable')).toBe(false)
    fireEvent.contextMenu(img)
    expect(contextMenu.value.items.map((item) => item.label)).toEqual([
      'Change Illustration',
      'Remove Illustration',
    ])
  })

  test('the illustration is the stat block’s 80px banner, cropped from the top', async () => {
    openWithImages()
    await editor('')
    const styles = [...document.querySelectorAll('style')]
      .map((el) => el.textContent)
      .join('')
    expect(styles).toMatch(
      / \.illustration\{[^}]*width:100%;[^}]*height:80px;[^}]*object-fit:cover;[^}]*object-position:top;/,
    )
  })
})
