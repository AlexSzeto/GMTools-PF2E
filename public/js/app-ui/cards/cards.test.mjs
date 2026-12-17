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
import { documentsFor } from '../documents/index.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import { cardsFor } from './index.mjs'
import { cardFromDraft, draftFromCard } from './card-fields.mjs'
import { addToTray, clearTray, trayStore } from '../workspace/tray-store.mjs'
import { EditableCard, cardMenuItems, sectionAt } from './editable-card.mjs'
import { cardTarget } from './card-api.mjs'
import { REFERENCE_DRAG_TYPE } from './reference-drag.mjs'
import { clearReferenceCache } from './reference-block.mjs'

const DOC = [
  '# Ambush',
  '',
  'The [priest](card:Dagon) and [two hounds](<card:Abyssal Hound>) wait.',
  '',
  'Lineup: ![Dagon](card:Dagon) ![Hound](card:Abyssal%20Hound)',
  '',
].join('\n')

let cards
let requests

function seed() {
  return [
    { name: 'Abyssal Hound', level: 1, traits: ['fiend'], hp: 18 },
    {
      name: 'Dagon',
      class: 'Cleric',
      level: 2,
      size: 'med',
      traits: ['dwarf'],
      perception: 8,
      hp: 28,
      entry: 'kept',
    },
  ]
}

beforeEach(() => {
  cards = seed()
  requests = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      requests.push({ method, url: u, init })
      const name = u.searchParams.get('name')
      const find = (n) =>
        cards.find((c) => c.name.toLowerCase() === n?.toLowerCase())
      if (u.pathname === '/api/campaign/documents/content')
        return new Response(DOC, { status: 200 })
      if (u.pathname === '/api/campaign/cards' && method === 'GET')
        return Response.json(cards)
      if (u.pathname === '/api/campaign/cards/one') {
        const card = find(name)
        return card
          ? Response.json(card)
          : Response.json({ error: `No card named "${name}"` }, { status: 404 })
      }
      if (u.pathname === '/api/campaign/cards' && method === 'PUT') {
        const body = JSON.parse(init.body)
        const taken = find(body.name)
        if (taken && taken.name.toLowerCase() !== (name ?? '').toLowerCase())
          return Response.json(
            { error: `There is already a card named "${taken.name}"` },
            { status: 409 },
          )
        const old = name ? find(name) : null
        cards = old
          ? cards.map((c) => (c === old ? body : c))
          : [...cards, body]
        return Response.json(body)
      }
      if (u.pathname === '/api/campaign/cards' && method === 'DELETE') {
        cards = cards.filter((c) => c !== find(name))
        return new Response(null, { status: 204 })
      }
      if (u.pathname === '/api/campaign/cards/illustrations')
        return Response.json(['dagon.png'])
      if (u.pathname === '/api/campaign/images')
        return Response.json([{ path: 'portrait-zekie.png' }])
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
  clearTray()
  clearReferenceCache()
  clearSummaries()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

function open() {
  const app = createWorkspace({ extensions: [documentsFor, cardsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return { ...app, view }
}

describe('card links in documents', () => {
  async function openDoc() {
    const app = open()
    app.state.openColumn(
      { kind: 'document', path: 'ambush.md' },
      { title: 'Ambush' },
    )
    await app.view.findByText('priest')
    return app
  }

  test('a card link puts the card in the Cards panel', async () => {
    const { state, view } = await openDoc()
    const link = view.getByText('priest')
    expect(link.closest('[data-scheme-link]').dataset.schemeLink).toBe(
      'card:Dagon',
    )
    fireEvent.click(link)
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain('cards:cards'),
    )
    expect(trayStore.value.items).toEqual([{ kind: 'card', path: 'Dagon' }])
    expect(state.floating.value.map((p) => p.id)).not.toContain('card:Dagon')
    const block = await waitFor(() => {
      const el = document.querySelector(
        '[data-tray-item="card:Dagon"] [data-stat-block]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(block.textContent).toContain('HP 28')
  })

  test('a name with spaces works in an angle-bracket link', async () => {
    const { view } = await openDoc()
    expect(
      view.getByText('two hounds').closest('[data-scheme-link]').dataset
        .schemeLink,
    ).toBe('card:Abyssal Hound')
  })

  test('right-click lists the card actions', async () => {
    const { state, view } = await openDoc()
    fireEvent.contextMenu(view.getByText('priest'))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(
      expect.arrayContaining(['Open in a column', 'Edit card']),
    )
    items.find((item) => item.label === 'Open in a column').run()
    expect(state.columns.value.map((c) => c.id)).toContain('card:Dagon')
  })

  test('a card written as an image shows in full, side by side', async () => {
    const { view } = await openDoc()
    const embeds = await waitFor(() => {
      const found = view.container.querySelectorAll('[data-reference-embed]')
      expect(found).toHaveLength(2)
      expect(found[1].textContent).toContain('Abyssal Hound')
      return found
    })
    expect(embeds[0].dataset.referenceEmbed).toBe('card:Dagon')
    expect(embeds[0].closest('[data-snippet]')).toBe(
      embeds[1].closest('[data-snippet]'),
    )
    await waitFor(() => expect(embeds[0].textContent).toContain('HP 28'))
    fireEvent.contextMenu(embeds[0])
    expect(contextMenu.value.items.map((item) => item.label)).toEqual(
      expect.arrayContaining(['Edit card']),
    )
  })

  test('a card dropped on a shown card goes to its right', async () => {
    const { view } = await openDoc()
    const embeds = await waitFor(() => {
      const found = view.container.querySelectorAll('[data-reference-embed]')
      expect(found).toHaveLength(2)
      return found
    })
    const data = new Map([
      [
        REFERENCE_DRAG_TYPE,
        JSON.stringify({ kind: 'card', path: 'Abyssal Hound', name: 'Hound' }),
      ],
    ])
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      dropEffect: 'none',
    }
    const drag = (type) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      act(() => {
        embeds[0].dispatchEvent(event)
      })
    }
    drag('dragover')
    expect(embeds[0].hasAttribute('data-drop-after')).toBe(true)
    drag('drop')
    expect(embeds[0].hasAttribute('data-drop-after')).toBe(false)
    const put = await waitFor(() => {
      const found = requests.find(
        (r) =>
          r.method === 'PUT' &&
          r.url.pathname === '/api/campaign/documents/content',
      )
      expect(found).toBeTruthy()
      return found
    })
    expect(put.init.body).toContain(
      'Lineup: ![Dagon](card:Dagon) ![Hound](card:Abyssal%20Hound) ![Hound](card:Abyssal%20Hound)',
    )
  })

  test('a missing card shows an error', async () => {
    const { state } = open()
    state.openFloating({ kind: 'card', path: 'Nobody' }, { title: 'Nobody' })
    await waitFor(() =>
      expect(document.body.textContent).toContain('No card named "Nobody"'),
    )
  })
})

describe('Cards panel', () => {
  test('the Cards menu entry floats the tray, which grids or stacks', async () => {
    const { state } = open()
    state.menuEntries.value.find((entry) => entry.id === 'cards').onClick()
    expect(state.floating.value.map((p) => p.id)).toContain('cards:cards')
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-cards-panel]')
      expect(el).toBeTruthy()
      return el
    })
    expect(panel.querySelectorAll('[data-tray-item]')).toHaveLength(0)
    act(() => {
      trayStore.value = {
        ...trayStore.value,
        items: [
          { kind: 'card', path: 'Dagon' },
          { kind: 'card', path: 'Abyssal Hound' },
        ],
      }
    })
    await waitFor(() =>
      expect(
        document.querySelectorAll('[data-cards-panel] [data-tray-item]'),
      ).toHaveLength(2),
    )
    const tray = () => document.querySelector('[data-cards-panel]')
    fireEvent.click(tray().querySelector('[data-tray-layout="stack"]'))
    expect(trayStore.value.layout).toBe('stack')
    await waitFor(() =>
      expect(tray().querySelector('[data-layout]').dataset.layout).toBe(
        'stack',
      ),
    )
    fireEvent.click(
      tray().querySelector('[data-tray-item="card:Dagon"] [data-tray-remove]'),
    )
    expect(trayStore.value.items).toEqual([
      { kind: 'card', path: 'Abyssal Hound' },
    ])
  })

  test('Find searches cards and sends the pick to the tray', async () => {
    const { state, registry } = open()
    state.menuEntries.value.find((entry) => entry.id === 'find').onClick()
    const modal = await waitFor(() => {
      const el = document.querySelector('#find-query')
      expect(el).toBeTruthy()
      return el.closest('[role="dialog"]') ?? document.body
    })
    fireEvent.input(modal.querySelector('#find-query'), {
      target: { value: 'cleric' },
    })
    const row = await waitFor(() => {
      const el = modal.querySelector('[data-find-result="card:Dagon"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(modal.querySelector('[data-find-result="card:Abyssal Hound"]')).toBe(
      null,
    )
    fireEvent.click(row)
    expect(trayStore.value.items).toEqual([{ kind: 'card', path: 'Dagon' }])
    expect(state.floating.value.map((p) => p.id)).toContain('cards:cards')
    expect(registry.open.value.map((p) => p.id)).not.toContain(
      'reference-search',
    )
  })

  test('New card saves a free name and opens it for editing in the panel', async () => {
    cards.push({ name: 'New card', level: 1 })
    const { state } = open()
    state.openFloating({ kind: 'cards', path: 'cards' }, { title: 'Cards' })
    const button = await waitFor(() => {
      const el = document.querySelector('[data-cards-panel] [data-tray-new]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(button)
    const put = await waitFor(() => {
      const found = requests.find((r) => r.method === 'PUT')
      expect(found).toBeTruthy()
      return found
    })
    expect(JSON.parse(put.init.body)).toMatchObject({ name: 'New card 2' })
    expect(trayStore.value.items[0]).toEqual({
      kind: 'card',
      path: 'New card 2',
    })
    const name = await waitFor(() => {
      const el = document.querySelector(
        '[data-tray-item="card:New card 2"] [data-section-editor="heading"] input[id$="-name"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(name.value).toBe('New card 2')
  })

  test('Edit card opens the card at its name in the panel', async () => {
    const { state, links } = open()
    act(() => {
      links
        .getLinkActions(cardTarget('Dagon'))
        .find((action) => action.id === 'edit')
        .run()
    })
    expect(state.floating.value.map((p) => p.id)).toContain('cards:cards')
    await waitFor(() =>
      expect(
        document.querySelector(
          '[data-tray-item="card:Dagon"] [data-section-editor="heading"]',
        ),
      ).toBeTruthy(),
    )
  })

  test('a card in the panel is deleted from its menu, after asking', async () => {
    const { state } = open()
    act(() => {
      trayStore.value = {
        ...trayStore.value,
        items: [{ kind: 'card', path: 'Dagon' }],
      }
    })
    state.openFloating({ kind: 'cards', path: 'cards' }, { title: 'Cards' })
    const block = await waitFor(() => {
      const el = document.querySelector(
        '[data-tray-item="card:Dagon"] [data-stat-block]',
      )
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.contextMenu(block)
    const labels = contextMenu.value.items.map((item) => item.label)
    expect(labels).toEqual(
      expect.arrayContaining([
        'Edit strikes',
        'Build from tables…',
        'Delete card…',
        'Remove from the panel',
      ]),
    )
    expect(labels).not.toContain('Edit card')
    act(() => {
      contextMenu.value.items.find((item) => item.id === 'delete-card').run()
    })
    const confirm = await waitFor(() => {
      const el = document.querySelector('[data-confirm="delete"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(requests.some((r) => r.method === 'DELETE')).toBe(false)
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(cards.map((c) => c.name)).toEqual(['Abyssal Hound']),
    )
    await waitFor(() => expect(trayStore.value.items).toEqual([]))
  })
})

describe('editing a card in place', () => {
  let lastMenu = []
  function showDagon({ save = vi.fn(async (card) => card) } = {}) {
    addToTray({ kind: 'card', path: 'Dagon' })
    const view = render(
      html`<div
        onContextMenu=${(event) => {
          lastMenu = cardMenuItems(event)
        }}
      >
        <${EditableCard}
          card=${seed()[1]}
          find=${async () => null}
          save=${save}
          delay=${10}
        />
      </div>`,
    )
    const card = view.container.querySelector('[data-editable-card]')
    return { view, save, card }
  }
  const field = (card, id) =>
    card.querySelector(`[data-section-editor] [id$="-${id}"]`)

  test('double-clicking a section opens its fields there and saves on its own', async () => {
    const { card, save } = showDagon()
    fireEvent.dblClick(
      card.querySelector('[data-stat="Skills"]') ??
        card.querySelector('[data-stat="Perception"]'),
    )
    expect(card.querySelector('[data-section-editor="senses"]')).toBeTruthy()
    fireEvent.input(field(card, 'skills'), {
      target: { value: 'Religion +9, Athletics +4' },
    })
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    const [saved, from] = save.mock.calls[0]
    expect(from).toBe('Dagon')
    expect(saved.skills).toEqual({ Religion: 9, Athletics: 4 })
    expect(saved.entry).toBe('kept')
    // Another section opens in its place; the first shows its new text.
    fireEvent.dblClick(card.querySelector('[data-stat="HP"]'))
    expect(card.querySelector('[data-section-editor="defenses"]')).toBeTruthy()
    expect(card.querySelector('[data-section-editor="senses"]')).toBeNull()
    expect(card.querySelector('[data-stat="Skills"]').textContent).toContain(
      'Religion +9, Athletics +4',
    )
    fireEvent.input(field(card, 'hp'), { target: { value: '35' } })
    fireEvent.click(card.querySelector('[data-section-done]'))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[1][0].hp).toBe(35)
    await waitFor(() =>
      expect(card.querySelector('[data-section-editor]')).toBeNull(),
    )
  })

  test('a new name is saved when the section closes', async () => {
    const { card, save } = showDagon()
    fireEvent.dblClick(card.querySelector('[data-section="heading"]'))
    fireEvent.input(field(card, 'name'), {
      target: { value: 'Dagon the Grey' },
    })
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0][0].name).toBe('Dagon')
    fireEvent.keyDown(field(card, 'name'), { key: 'Escape' })
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[1][0].name).toBe('Dagon the Grey')
    expect(save.mock.calls[1][1]).toBe('Dagon')
    expect(trayStore.value.items).toEqual([
      { kind: 'card', path: 'Dagon the Grey' },
    ])
  })

  test('a taken name shows as an error and the section stays open', async () => {
    const save = vi.fn(async (card, from) => {
      if (card.name !== from)
        throw new Error('There is already a card named "Abyssal Hound"')
      return card
    })
    const { card } = showDagon({ save })
    fireEvent.dblClick(card.querySelector('[data-section="heading"]'))
    fireEvent.input(field(card, 'name'), { target: { value: 'abyssal hound' } })
    fireEvent.click(card.querySelector('[data-section-done]'))
    await waitFor(() =>
      expect(card.textContent).toContain('There is already a card named'),
    )
    expect(card.querySelector('[data-section-editor="heading"]')).toBeTruthy()
  })

  test('strikes add, move and remove from the menu', async () => {
    const { card } = showDagon()
    fireEvent.contextMenu(card.querySelector('[data-stat-block]'))
    act(() => {
      lastMenu.find((item) => item.id === 'edit-strikes').run()
    })
    const editor = card.querySelector('[data-section-editor="strikes"]')
    fireEvent.click(within(editor).getByText('Add strike'))
    fireEvent.click(within(editor).getByText('Add strike'))
    await waitFor(() =>
      expect(
        editor.querySelectorAll('[data-rows="strikes"] [data-row]'),
      ).toHaveLength(2),
    )
    fireEvent.input(field(card, 'strike-0-name'), { target: { value: 'mace' } })
    fireEvent.input(field(card, 'strike-1-name'), {
      target: { value: 'sling' },
    })
    fireEvent.click(
      editor
        .querySelector('[data-rows="strikes"] [data-row="1"]')
        .querySelector('[aria-label="Move up"]'),
    )
    await waitFor(() =>
      expect(field(card, 'strike-0-name').value).toBe('sling'),
    )
    fireEvent.click(
      editor
        .querySelector('[data-rows="strikes"] [data-row="0"]')
        .querySelector('[aria-label="Remove strike"]'),
    )
    await waitFor(() => expect(field(card, 'strike-0-name').value).toBe('mace'))
  })

  test('the picker sets the illustration', async () => {
    const { card } = showDagon()
    fireEvent.dblClick(card.querySelector('[data-section="heading"]'))
    fireEvent.click(card.querySelector('[title="Pick a picture"]'))
    const pick = await waitFor(() => {
      const el = document.querySelector(
        '[data-picture="card-illustrations/dagon.png"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(
      document.querySelector('[data-picture="portrait-zekie.png"]'),
    ).toBeTruthy()
    fireEvent.click(pick)
    await waitFor(() =>
      expect(field(card, 'illustration').value).toBe(
        'card-illustrations/dagon.png',
      ),
    )
  })

  test('sections map to their parts of the stat block', () => {
    const { card } = showDagon()
    const at = (selector) => sectionAt(card.querySelector(selector))
    expect(at('[data-section="heading"] span')).toBe('heading')
    expect(at('[data-traits]')).toBe('heading')
    expect(at('[data-stat="Perception"]')).toBe('senses')
    expect(at('[data-stat="HP"]')).toBe('defenses')
  })

  test('a draft drops empty fields and keeps unknown ones when saved', () => {
    const draft = draftFromCard({
      id: 'card/x',
      kind: 'creature',
      name: ' X ',
      level: 3,
      traits: ['a'],
      hp: 5,
      body: 'old',
      mystery: 1,
    })
    draft.traits = 'a, , b'
    draft.body = ' '
    draft.ac = '+16'
    draft.strikes = [
      {
        name: '',
        range: 'melee',
        actions: '1',
        bonus: '',
        traits: '',
        damage: '',
      },
    ]
    expect(cardFromDraft(draft)).toEqual({
      name: 'X',
      level: 3,
      size: 'med',
      traits: ['a', 'b'],
      hp: 5,
      ac: 16,
      mystery: 1,
    })
  })
})
