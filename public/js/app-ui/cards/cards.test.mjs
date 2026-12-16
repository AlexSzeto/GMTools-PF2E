import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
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
import { cardsFor } from './index.mjs'
import { cardFromDraft, draftFromCard } from './card-editor.mjs'

const DOC = [
  '# Ambush',
  '',
  'The [priest](card:Dagon) and [two hounds](<card:Abyssal Hound>) wait.',
  '',
].join('\n')

let cards
let requests

function seed() {
  return [
    {
      name: 'Abyssal Hound',
      type: 'Creature 1',
      traits: ['Fiend'],
      stats: [{ name: 'HP', text: '18' }],
    },
    {
      name: 'Dagon',
      type: 'Cleric 2',
      traits: ['Medium'],
      stats: [
        { name: 'Perception', text: '+8' },
        { name: 'HP', newline: true, text: '28' },
      ],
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
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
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

  test('a card link floats the card', async () => {
    const { state, view } = await openDoc()
    const link = view.getByText('priest')
    expect(link.closest('[data-scheme-link]').dataset.schemeLink).toBe(
      'card:Dagon',
    )
    fireEvent.click(link)
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain('card:Dagon'),
    )
    const block = await waitFor(() => {
      const el = document.querySelector(
        '[data-card-view="Dagon"] [data-stat-block]',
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

  test('Open in a column docks a floating card', async () => {
    const { state, view } = await openDoc()
    fireEvent.click(view.getByText('priest'))
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain('card:Dagon'),
    )
    fireEvent.contextMenu(view.getByText('priest'))
    contextMenu.value.items.find((i) => i.id === 'open-column').run()
    expect(state.floating.value.map((p) => p.id)).not.toContain('card:Dagon')
    expect(state.columns.value.map((c) => c.id)).toContain('card:Dagon')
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
  test('the Cards menu entry floats the panel, which lists and filters', async () => {
    const { state } = open()
    state.menuEntries.value.find((entry) => entry.id === 'cards').onClick()
    expect(state.floating.value.map((p) => p.id)).toContain('cards:cards')
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-cards-panel]')
      expect(el.querySelectorAll('[data-card]')).toHaveLength(2)
      return el
    })
    expect(within(panel).getByText('Creature 1 · Fiend')).toBeTruthy()
    fireEvent.input(panel.querySelector('#cards-panel-filter'), {
      target: { value: 'cleric' },
    })
    await waitFor(() =>
      expect(panel.querySelectorAll('[data-card]')).toHaveLength(1),
    )
    fireEvent.click(panel.querySelector('[data-card="Dagon"]'))
    expect(state.floating.value.map((p) => p.id)).toContain('card:Dagon')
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

  test('loads the card and updates the preview as lines change', async () => {
    const { editor } = await editDagon()
    expect(editor.querySelector('#card-editor-traits').value).toBe('Medium')
    expect(editor.querySelectorAll('[data-stat-line]')).toHaveLength(2)
    fireEvent.input(editor.querySelector('#card-line-1-text'), {
      target: { value: '35' },
    })
    await waitFor(() =>
      expect(
        editor.querySelector('[data-stat-block] [data-stat="HP"]').textContent,
      ).toContain('35'),
    )
  })

  test('adds, moves and removes lines', async () => {
    const { editor } = await editDagon()
    fireEvent.click(within(editor).getByText('Add line'))
    await waitFor(() =>
      expect(editor.querySelectorAll('[data-stat-line]')).toHaveLength(3),
    )
    fireEvent.input(editor.querySelector('#card-line-2-name'), {
      target: { value: 'Speed' },
    })
    const moveUp = editor
      .querySelector('[data-stat-line="2"]')
      .querySelector('[aria-label="Move up"]')
    fireEvent.click(moveUp)
    await waitFor(() =>
      expect(editor.querySelector('#card-line-1-name').value).toBe('Speed'),
    )
    fireEvent.click(
      editor
        .querySelector('[data-stat-line="0"]')
        .querySelector('[aria-label="Remove line"]'),
    )
    await waitFor(() =>
      expect(editor.querySelector('#card-line-0-name').value).toBe('Speed'),
    )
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
    expect(body.traitText).toBeUndefined()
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

  test('a draft drops empty lines and fields when saved', () => {
    const draft = draftFromCard({
      name: ' X ',
      traits: ['A'],
      stats: [
        { name: '', text: '' },
        { name: 'HP', text: '5', newline: false },
      ],
      description: ' ',
    })
    draft.traitText = 'A, , B'
    expect(cardFromDraft(draft)).toEqual({
      name: 'X',
      type: '',
      traits: ['A', 'B'],
      stats: [{ name: 'HP', text: '5' }],
    })
  })
})
