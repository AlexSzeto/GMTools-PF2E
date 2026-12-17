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
import { cardFromDraft, draftFromCard } from './card-editor.mjs'
import { clearTray, trayStore } from '../workspace/tray-store.mjs'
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
    // Let the panel start listening to the tray before it changes.
    await new Promise((resolve) => setTimeout(resolve, 20))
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

  test('New card opens the editor beside', async () => {
    const { state } = open()
    state.openFloating({ kind: 'cards', path: 'cards' }, { title: 'Cards' })
    const button = await waitFor(() => {
      const el = [
        ...document.querySelectorAll('[data-cards-panel] button'),
      ].find((b) => b.textContent.includes('New card'))
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(button)
    const editor = state.columns.value.find(
      (c) => c.target.kind === 'card-editor',
    )
    expect(editor.title).toBe('New card')
  })
})

describe('card editor', () => {
  async function editDagon() {
    const app = open()
    app.state.openColumn(
      { kind: 'card-editor', path: 'Dagon' },
      { title: 'Edit Dagon' },
    )
    const editor = await waitFor(() => {
      const el = document.querySelector('[data-card-editor="Dagon"]')
      expect(el.querySelector('#card-editor-name').value).toBe('Dagon')
      return el
    })
    return { ...app, editor }
  }

  test('loads the card and updates the preview as fields change', async () => {
    const { editor } = await editDagon()
    expect(editor.querySelector('#card-editor-traits').value).toBe('dwarf')
    expect(editor.querySelector('#card-editor-class').value).toBe('Cleric')
    fireEvent.input(editor.querySelector('#card-editor-hp'), {
      target: { value: '35' },
    })
    fireEvent.input(editor.querySelector('#card-editor-skills'), {
      target: { value: 'Religion +9, Athletics +4' },
    })
    await waitFor(() => {
      const block = editor.querySelector('[data-stat-block]')
      expect(block.querySelector('[data-stat="HP"]').textContent).toContain(
        '35',
      )
      expect(block.querySelector('[data-stat="Skills"]').textContent).toContain(
        'Religion +9, Athletics +4',
      )
    })
  })

  test('adds, moves and removes strikes', async () => {
    const { editor } = await editDagon()
    fireEvent.click(within(editor).getByText('Add strike'))
    fireEvent.click(within(editor).getByText('Add strike'))
    await waitFor(() =>
      expect(
        editor.querySelectorAll('[data-rows="strikes"] [data-row]'),
      ).toHaveLength(2),
    )
    fireEvent.input(editor.querySelector('#card-strike-0-name'), {
      target: { value: 'mace' },
    })
    fireEvent.input(editor.querySelector('#card-strike-1-name'), {
      target: { value: 'sling' },
    })
    fireEvent.click(
      editor
        .querySelector('[data-rows="strikes"] [data-row="1"]')
        .querySelector('[aria-label="Move up"]'),
    )
    await waitFor(() =>
      expect(editor.querySelector('#card-strike-0-name').value).toBe('sling'),
    )
    fireEvent.click(
      editor
        .querySelector('[data-rows="strikes"] [data-row="0"]')
        .querySelector('[aria-label="Remove strike"]'),
    )
    await waitFor(() =>
      expect(editor.querySelector('#card-strike-0-name').value).toBe('mace'),
    )
    expect(
      editor.querySelector('[data-stat-block] [data-strike="mace"]'),
    ).toBeTruthy()
  })

  test('saves with the original name and follows a rename', async () => {
    const { state, editor } = await editDagon()
    fireEvent.input(editor.querySelector('#card-editor-name'), {
      target: { value: 'Dagon the Grey' },
    })
    fireEvent.click(within(editor).getByText('Save'))
    await waitFor(() =>
      expect(
        state.columns.value.find((c) => c.target.kind === 'card-editor').target
          .path,
      ).toBe('Dagon the Grey'),
    )
    const put = requests.find((r) => r.method === 'PUT')
    expect(put.url.searchParams.get('name')).toBe('Dagon')
    const body = JSON.parse(put.init.body)
    expect(body.name).toBe('Dagon the Grey')
    expect(body.entry).toBe('kept')
    expect(body.base).toBeUndefined()
    expect(body.traits).toEqual(['dwarf'])
  })

  test('shows a taken name as an error', async () => {
    const { editor } = await editDagon()
    fireEvent.input(editor.querySelector('#card-editor-name'), {
      target: { value: 'abyssal hound' },
    })
    fireEvent.click(within(editor).getByText('Save'))
    await waitFor(() =>
      expect(editor.textContent).toContain('There is already a card named'),
    )
  })

  test('asks before deleting', async () => {
    const { state, editor } = await editDagon()
    fireEvent.click(within(editor).getByText('Delete'))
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
    await waitFor(() =>
      expect(
        state.columns.value.some((c) => c.target.kind === 'card-editor'),
      ).toBe(false),
    )
  })

  test('the picker sets the illustration', async () => {
    const { editor } = await editDagon()
    fireEvent.click(editor.querySelector('[title="Pick a picture"]'))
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
      expect(editor.querySelector('#card-editor-illustration').value).toBe(
        'card-illustrations/dagon.png',
      ),
    )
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
