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
import { currentTheme } from '../../custom-ui/theme.mjs'
import { resetClickPoint } from '../workspace/click-point.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { schemeTarget } from '../workspace/link-schemes.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import { cardsFor } from './index.mjs'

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
          : Response.json(
              { error: `No homebrew named "${name}"` },
              { status: 404 },
            )
      }
      if (u.pathname === '/api/campaign/cards' && method === 'PUT') {
        const body = JSON.parse(init.body)
        const taken = find(body.name)
        if (taken && taken.name.toLowerCase() !== (name ?? '').toLowerCase())
          return Response.json(
            { error: `There is already a homebrew named "${taken.name}"` },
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

  test('a card opened by a pointer click appears beside the pointer', async () => {
    const { state, view } = await openDoc()
    fireEvent.click(view.getByText('priest'), {
      detail: 1,
      clientX: 300,
      clientY: 200,
    })
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain('card:Dagon'),
    )
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-floating-column="card:Dagon"]')
      expect(el).toBeTruthy()
      return el
    })
    const gap = parseFloat(currentTheme.value.spacing.small.gap)
    expect(panel.style.left).toBe(`${300 + gap}px`)
    expect(panel.style.top).toBe(`${200 + gap}px`)
    resetClickPoint()
  })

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
    expect(state.gridCards.value).toEqual([])
    expect(state.columns.value.map((c) => c.id)).not.toContain(
      'card-grid:cards',
    )
    const block = await waitFor(() => {
      const el = document.querySelector(
        '[data-floating-column="card:Dagon"] [data-card-view="Dagon"] [data-stat-block]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(block.textContent).toContain('HP 28')
  })

  test('a card is 350 × 490 in the grid and floating; its right-click menu floats it, its x closes it', async () => {
    const { state } = await openDoc()
    state.openInGrid({ kind: 'card', path: 'Dagon' }, { title: 'Dagon' })
    const inGrid = await waitFor(() => {
      const el = document.querySelector('[data-grid-card="card:Dagon"]')
      expect(el.querySelector('[data-grid-close]')).toBeTruthy()
      return el
    })
    // No menu button in the grid: its actions are in the right-click menu.
    expect(inGrid.querySelector('[data-actions-menu]')).toBeNull()
    // A playing card's 5:7, with no header.
    expect(inGrid.style.width).toBe('350px')
    expect(inGrid.style.height).toBe('490px')
    expect(inGrid.querySelector('header')).toBeNull()
    const widths = Object.fromEntries(
      state.columns.value.map((c) => [c.id, c.width]),
    )
    expect(widths['card-grid:cards']).toBe(760)
    fireEvent.contextMenu(
      await waitFor(() => {
        const block = inGrid.querySelector('[data-stat-block]')
        expect(block).toBeTruthy()
        return block
      }),
    )
    const items = within(document.body)
      .getAllByRole('menuitem')
      .map((item) => item.textContent.trim())
    expect(items.some((text) => text.endsWith('Edit homebrew'))).toBe(true)
    expect(items.some((text) => text.endsWith('Open in the Card Grid'))).toBe(
      false,
    )
    expect(items.at(-2).endsWith('Float')).toBe(true)
    expect(items.at(-1).endsWith('Close panel')).toBe(true)
    fireEvent.click(
      await within(document.body).findByRole('menuitem', { name: /Float$/ }),
    )
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-floating-column="card:Dagon"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(panel.style.width).toBe('350px')
    expect(panel.style.height).toBe('490px')
    expect(state.gridCards.value.map((c) => c.id)).toEqual([])
    // Its Dock puts it back in the grid.
    fireEvent.click(panel.querySelector('[data-dock-button]'))
    expect(state.gridCards.value.map((c) => c.id)).toEqual(['card:Dagon'])
    const again = await waitFor(() => {
      const el = document.querySelector('[data-grid-card="card:Dagon"]')
      expect(el.querySelector('[data-grid-close]')).toBeTruthy()
      return el
    })
    fireEvent.click(again.querySelector('[data-grid-close]'))
    expect(state.gridCards.value.map((c) => c.id)).toEqual([])
    expect(state.floating.value).toEqual([])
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
      expect.arrayContaining(['Open in the Card Grid', 'Edit homebrew']),
    )
    items.find((item) => item.label === 'Open in the Card Grid').run()
    expect(state.gridCards.value.map((c) => c.id)).toContain('card:Dagon')
  })

  test('Open in the Card Grid docks a floating card there', async () => {
    const { state, view } = await openDoc()
    state.openFloating({ kind: 'card', path: 'Dagon' }, { title: 'Dagon' })
    fireEvent.contextMenu(view.getByText('priest'))
    contextMenu.value.items.find((i) => i.id === 'open-column').run()
    expect(state.floating.value.map((p) => p.id)).not.toContain('card:Dagon')
    expect(state.gridCards.value.map((c) => c.id)).toEqual(['card:Dagon'])
  })

  test('a missing card shows an error', async () => {
    const { state } = open()
    state.openFloating({ kind: 'card', path: 'Nobody' }, { title: 'Nobody' })
    await waitFor(() =>
      expect(document.body.textContent).toContain('No homebrew named "Nobody"'),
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

  test('a card in the grid is retargeted in its slot', async () => {
    const { state } = open()
    state.openInGrid({ kind: 'card', path: 'Dagon' }, { title: 'Dagon' })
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
      expect(state.gridCards.value.map((c) => c.id)).toEqual([
        'card:Dagon',
        'card:Abyssal Hound?adjustment=elite',
      ]),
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

  test('Edit homebrew on an elite view edits the card itself', async () => {
    const { state } = open()
    state.openFloating(
      { kind: 'card', path: 'Abyssal Hound?adjustment=elite' },
      { title: 'Elite Abyssal Hound' },
    )
    await block('Abyssal Hound')
    fireEvent.click(
      document.querySelector('[data-card-view] [data-actions-menu]'),
    )
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Edit homebrew$/,
      }),
    )
    await waitFor(() =>
      expect(state.columns.value.map((c) => c.id)).toContain(
        'card-visual-editor:Abyssal Hound',
      ),
    )
  })
})

describe('the retired Cards panel', () => {
  test('a saved Cards panel opens Rules and Homebrews, which lists and filters', async () => {
    const { state } = open()
    expect(state.menuEntries.value.some((entry) => entry.id === 'cards')).toBe(
      false,
    )
    state.openFloating({ kind: 'cards', path: 'cards' }, { title: 'Cards' })
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-rules-search]')
      expect(el.querySelectorAll('[data-homebrew-result]')).toHaveLength(2)
      return el
    })
    expect(
      within(panel).getByText('Homebrew · creature 1 · fiend'),
    ).toBeTruthy()
    fireEvent.input(panel.querySelector('#rules-search-query'), {
      target: { value: 'cleric' },
    })
    await waitFor(() =>
      expect(panel.querySelectorAll('[data-homebrew-result]')).toHaveLength(1),
    )
    fireEvent.click(panel.querySelector('[data-homebrew-result="Dagon"]'))
    expect(state.floating.value.map((c) => c.id)).toContain('card:Dagon')
  })
})
