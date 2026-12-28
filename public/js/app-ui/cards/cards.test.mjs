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
import { schemeTarget } from '../workspace/link-schemes.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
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
    { name: 'Abyssal Hound', level: 1, traits: ['fiend'], hp: 18, ac: 16 },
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

  test('a card opens 350 × 490 floating, 350px wide in a column', async () => {
    const { state, view } = await openDoc()
    fireEvent.click(view.getByText('priest'))
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-floating-column="card:Dagon"]')
      expect(el).toBeTruthy()
      return el
    })
    // A playing card's 5:7.
    expect(panel.style.width).toBe('350px')
    expect(panel.style.height).toBe('490px')
    fireEvent.contextMenu(view.getByText('priest'))
    contextMenu.value.items.find((i) => i.id === 'open-column').run()
    const widths = Object.fromEntries(
      state.columns.value.map((c) => [c.id, c.width]),
    )
    expect(widths['card:Dagon']).toBe(350)
    expect(widths['document:ambush.md']).toBe(560)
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

describe('monster adjustments', () => {
  const pick = async (label) => {
    const option = await waitFor(() => {
      const found = [
        ...document.querySelectorAll('[data-pill-select-option]'),
      ].find((o) => o.textContent.trim() === label)
      expect(found).toBeTruthy()
      return found
    })
    fireEvent.click(option)
  }
  const block = (name) =>
    waitFor(() => {
      const el = document.querySelector(
        `[data-card-view="${name}"] [data-stat-block]`,
      )
      expect(el).toBeTruthy()
      return el
    })

  test('clicking a creature name makes it elite, in place, and back', async () => {
    const { state } = open()
    state.openFloating(
      { kind: 'card', path: 'Abyssal Hound' },
      { title: 'Abyssal Hound' },
    )
    const plain = await block('Abyssal Hound')
    fireEvent.click(plain.querySelector('[data-adjust-name]'))
    await pick('Elite')
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toEqual([
        'card:Abyssal Hound?adjustment=elite',
      ]),
    )
    const [panel] = state.floating.value
    expect(panel.title).toBe('Elite Abyssal Hound')
    // It kept its key, so it stays where it was on screen.
    expect(panel.key).toBe('card:Abyssal Hound')
    await waitFor(async () => {
      const text = (await block('Abyssal Hound')).textContent
      expect(text).toContain('Elite Abyssal Hound')
      expect(text).toContain('Creature 2')
      expect(text).toContain('AC 18')
      expect(text).toContain('HP 28')
    })
    fireEvent.click(
      (await block('Abyssal Hound')).querySelector('[data-adjust-name]'),
    )
    await pick('Normal')
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toEqual([
        'card:Abyssal Hound',
      ]),
    )
    expect(state.floating.value[0].title).toBe('Abyssal Hound')
  })

  test('a docked card is retargeted in its column', async () => {
    const { state } = open()
    state.openColumn(
      { kind: 'card', path: 'Abyssal Hound?adjustment=weak' },
      { title: 'Weak Abyssal Hound' },
    )
    const weak = await block('Abyssal Hound')
    expect(weak.textContent).toContain('Weak Abyssal Hound')
    expect(weak.textContent).toContain('HP 8')
    fireEvent.click(weak.querySelector('[data-adjust-name]'))
    await pick('Elite')
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toContain(
        'card:Abyssal Hound?adjustment=elite',
      ),
    )
    expect(state.columns.value.map((c) => c.id)).not.toContain(
      'card:Abyssal Hound?adjustment=weak',
    )
  })

  test('a document link can name the adjustment', () => {
    const { state, links } = open()
    const target = schemeTarget('card:Abyssal Hound?adjustment=elite')
    expect(target).toEqual({
      kind: 'card',
      path: 'Abyssal Hound?adjustment=elite',
    })
    links.viewTarget(target)
    expect(state.floating.value).toContainEqual(
      expect.objectContaining({ title: 'Elite Abyssal Hound' }),
    )
  })

  test('a PC or NPC card (with a class) cannot be adjusted', async () => {
    const { state } = open()
    state.openFloating(
      { kind: 'card', path: 'Dagon?adjustment=elite' },
      { title: 'Dagon' },
    )
    const dagon = await block('Dagon')
    expect(dagon.querySelector('[data-adjust-name]')).toBeNull()
    expect(dagon.textContent).toContain('HP 28')
    expect(dagon.textContent).not.toContain('Elite')
  })

  test('Edit card on an elite view edits the card itself', async () => {
    const { state } = open()
    state.openFloating(
      { kind: 'card', path: 'Abyssal Hound?adjustment=elite' },
      { title: 'Elite Abyssal Hound' },
    )
    await block('Abyssal Hound')
    const edit = [...document.querySelectorAll('[data-card-view] button')].find(
      (b) => b.textContent.trim().endsWith('Edit card'),
    )
    fireEvent.click(edit)
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toContain(
        'card-editor:Abyssal Hound',
      ),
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
    expect(within(panel).getByText('Creature 1 · fiend')).toBeTruthy()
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
    fireEvent.click(editor.querySelector('[aria-label="Pick a picture"]'))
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
