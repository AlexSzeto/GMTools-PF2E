import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { cardsFor } from '../cards/index.mjs'
import { documentRenderers } from '../documents/document-renderers.mjs'
import {
  registerEditorTarget,
  newEditorId,
} from '../helpers/editor-targets.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import {
  EntryText,
  condenseTable,
  keywordHref,
  traitHref,
} from './entry-block.mjs'
import {
  RulesLinkHelperPanel,
  entryTitle,
  openRulesEntryInGrid,
  rulesFor,
} from './index.mjs'
import { clearItemLinks } from './item-links.mjs'
import { clearSummaries, rulesTarget, summaryCache } from './rules-api.mjs'
import {
  homebrewDetail,
  homebrewLinkMarkdown,
  rulesLinkMarkdown,
  resultDetail,
} from './rules-search.mjs'
import { RulesSettings, kindCounts } from './rules-settings.mjs'
import { rulesTitle } from './rules-view.mjs'

const FIREBALL = {
  id: 'spell/fireball',
  kind: 'spell',
  name: 'Fireball',
  rank: 3,
  subkind: 'spell',
  traits: ['concentrate', 'fire', 'manipulate'],
  traditions: ['arcane', 'primal'],
  actions: '2',
  stats: { range: '500 feet', area: '20-foot burst', defense: 'basic Reflex' },
  scaling: { by: 'rank', base: 3, interval: 1, add: { d0: '2d6' } },
  body: 'A roaring blast of fire deals [6d6 fire](roll:d0) damage.',
  rolls: {
    d0: { type: 'damage', parts: [{ formula: '6d6', types: ['fire'] }] },
  },
  source: { book: 'Pathfinder Player Core', foundry: { pack: 'spells-srd' } },
}

const GOBLIN = {
  id: 'creature/goblin-warrior',
  kind: 'creature',
  name: 'Goblin Warrior',
  level: -1,
  size: 'sm',
  traits: ['goblin', 'humanoid'],
  perception: 2,
  ac: 16,
  saves: { fort: 5, ref: 7, will: 3 },
  hp: 6,
  speeds: { land: 25 },
  body: 'Goblins are small and fierce. They fear [fire](rules:spell/fireball).',
  source: {
    book: 'Monster Core',
    foundry: { pack: 'pathfinder-monster-core' },
  },
}

const OGRE = {
  id: 'creature/ogre-warrior',
  kind: 'creature',
  name: 'Ogre Warrior',
  level: 3,
  hp: 50,
  items: [
    { name: 'Ogre Hook' },
    { name: 'hide armor' },
    { name: 'Sack for Holding Rocks' },
  ],
  source: { book: 'Monster Core' },
}

const HIDE_ARMOR = {
  id: 'item/hide-armor',
  kind: 'item',
  name: 'Hide Armor',
  level: 0,
  category: 'Armor',
  stats: { Price: '2 gp', Bulk: '2', 'AC Bonus': '+3' },
  body: 'A mix of furs, sturdy hide and sometimes molded boiled leather.',
}

const SIZE_AND_REACH = {
  id: 'rule/gm-screen/size-and-reach',
  kind: 'rule',
  name: 'Size and Reach',
  body: 'Space and reach by size.',
}
const KEYWORD_LINKS = {
  Small: SIZE_AND_REACH.id,
  Medium: SIZE_AND_REACH.id,
}
const ENTRIES = {
  [FIREBALL.id]: FIREBALL,
  [GOBLIN.id]: GOBLIN,
  [SIZE_AND_REACH.id]: SIZE_AND_REACH,
  [OGRE.id]: OGRE,
  [HIDE_ARMOR.id]: HIDE_ARMOR,
}

function summary(entry) {
  const out = { id: entry.id, kind: entry.kind, name: entry.name }
  if (Number.isFinite(entry.rank)) out.rank = entry.rank
  if (Number.isFinite(entry.level)) out.level = entry.level
  if (entry.traits) out.traits = entry.traits
  if (entry.actions) out.actions = entry.actions
  return out
}

let searches
let cardPuts
let homebrews
let itemLinkAsks

beforeEach(() => {
  itemLinkAsks = []
  searches = []
  cardPuts = []
  homebrews = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = decodeURIComponent(u.pathname)
      if (path.startsWith('/api/rules/entries/')) {
        const entry = ENTRIES[path.slice('/api/rules/entries/'.length)]
        return entry
          ? Response.json({ entry })
          : Response.json({ error: 'No rules entry' }, { status: 404 })
      }
      if (path === '/api/rules/item-links') {
        itemLinkAsks.push(u.searchParams.getAll('name'))
        const links = {}
        for (const name of u.searchParams.getAll('name'))
          links[name] =
            Object.values(ENTRIES).find(
              (entry) =>
                entry.kind === 'item' &&
                entry.name.toLowerCase() === name.toLowerCase(),
            )?.id ?? null
        return Response.json({ links })
      }
      if (path === '/api/rules/keyword-links') {
        return Response.json(KEYWORD_LINKS)
      }
      if (path === '/api/rules/summaries') {
        const summaries = {}
        for (const id of u.searchParams.get('ids').split(','))
          summaries[id] = ENTRIES[id]
            ? { ...summary(ENTRIES[id]), backlinks: id === FIREBALL.id ? 1 : 0 }
            : null
        return Response.json({ summaries })
      }
      if (path === '/api/rules/search') {
        const query = Object.fromEntries(u.searchParams)
        searches.push(query)
        const words = (query.q ?? '').toLowerCase()
        const results = Object.values(ENTRIES)
          .filter(
            (entry) =>
              entry.name.toLowerCase().includes(words) &&
              (!query.kind || query.kind.split(',').includes(entry.kind)),
          )
          .map(summary)
        return Response.json({ total: results.length, results })
      }
      if (path.startsWith('/api/rules/backlinks/'))
        return Response.json({
          id: path.slice('/api/rules/backlinks/'.length),
          entries: [summary(GOBLIN)],
        })
      if (path === '/api/rules/status')
        return Response.json({
          imported: true,
          loading: false,
          entries: 2,
          kinds: { spell: 1, creature: 1 },
          ref: '312d70f4b2800b9ecf99e4fafab164eb904ca72b',
          importedAt: '2026-12-16T05:00:00Z',
        })
      if (path === '/api/campaign/cards' && init.method === 'PUT') {
        const body = JSON.parse(init.body)
        cardPuts.push(body)
        return Response.json({ ...body, id: 'card/goblin-warrior' })
      }
      if (path === '/api/campaign/cards') return Response.json(homebrews)
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  clearSummaries()
  clearItemLinks()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

function renderApp() {
  const app = createWorkspace({ extensions: [cardsFor, rulesFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return { ...app, view }
}

describe('rules helpers', () => {
  test('titles, link markdown and result lines', () => {
    expect(rulesTitle('spell/fireball?rank=5')).toBe('Fireball (Rank 5)')
    expect(rulesTitle('condition/frightened?value=2')).toBe('Frightened 2')
    expect(rulesLinkMarkdown({ id: 'spell/fireball', name: 'Fireball' })).toBe(
      '[Fireball](rules:spell/fireball)',
    )
    expect(resultDetail(summary(FIREBALL))).toBe(
      'Spell 3 · concentrate, fire, manipulate',
    )
    expect(resultDetail({ kind: 'spell', rank: 0, name: 'Shield' })).toBe(
      'Spell cantrip',
    )
    // A library entry not from Foundry starts with Homebrew.
    expect(
      resultDetail({
        kind: 'spell',
        rank: 2,
        homebrew: true,
        traits: ['fire'],
      }),
    ).toBe('Homebrew · spell 2 · fire')
    expect(
      homebrewDetail({ name: 'Ghast', level: 3, traits: ['undead'] }),
    ).toBe('Homebrew · creature 3 · undead')
    expect(homebrewLinkMarkdown('Abyssal Hound')).toBe(
      '[Abyssal Hound](<card:Abyssal Hound>)',
    )
    expect(kindCounts({ creature: 1, spell: 1520 })).toBe(
      '1,520 Spell, 1 Creature',
    )
  })
})

describe('keyword links', () => {
  test('a keyword is found whatever its case, hyphens or outer space', () => {
    const table = { Medium: 'rule/gm-screen/size-and-reach' }
    for (const word of ['medium', 'Medium', ' MEDIUM ']) {
      expect(keywordHref(word, table)).toBe('rule/gm-screen/size-and-reach')
    }
    expect(keywordHref('Large', table)).toBeNull()
    expect(keywordHref('', table)).toBeNull()
    expect(keywordHref('cold-iron', { 'Cold Iron': 'rule/x' })).toBe('rule/x')
  })

  test('a trait links to its keyword entry, else to trait/<name>', () => {
    const table = { Large: 'rule/gm-screen/size-and-reach' }
    expect(traitHref('Large', table)).toBe('rule/gm-screen/size-and-reach')
    expect(traitHref('undead', table)).toBe('trait/undead')
    expect(traitHref('deadly-d10', table)).toBe('trait/deadly')
    expect(traitHref('Large')).toBe('trait/large')
  })

  test("a creature's size links to Size and Reach", async () => {
    const { state } = renderApp()
    state.openColumn(rulesTarget(GOBLIN.id), { title: GOBLIN.name })
    const link = await waitFor(() => {
      const el = document.querySelector(
        '[data-traits] [data-rules-link="rule/gm-screen/size-and-reach"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(link.textContent).toBe('Small')
    expect(
      document.querySelector(
        '[data-traits] [data-missing-rules="trait/small"]',
      ),
    ).toBeNull()
  })
})

describe('action icons', () => {
  test('rules text draws its action symbols with the action font', () => {
    const view = render(
      html`<${EntryText} text="**Trigger** ⟲ You fall. ◆◆ Stride twice." />`,
    )
    const glyphs = view.container.querySelectorAll('[data-glyph]')
    expect([...glyphs].map((g) => g.textContent)).toEqual(['r', 'd'])
    expect([...glyphs].map((g) => g.getAttribute('aria-label'))).toEqual([
      'Reaction',
      'Two actions',
    ])
    expect(view.container.textContent).toContain('Stride twice.')
    expect(view.container.textContent).not.toContain('◆')
  })
})

describe('tables in entry text', () => {
  const cell = (text) => ({ text, tokens: [] })
  const grid = (columns, rows, label = 'h') => ({
    header: Array.from({ length: columns }, (_, c) => cell(`${label}${c}`)),
    rows: Array.from({ length: rows }, (_, r) =>
      Array.from({ length: columns }, (_, c) => cell(`r${r}c${c}`)),
    ),
    align: Array.from({ length: columns }, () => null),
  })
  const texts = (row) => row.map((c) => c.text)

  test('a condensed table keeps two columns and rows, then "..."', () => {
    const cut = condenseTable(grid(5, 5))
    expect(texts(cut.header)).toEqual(['h0', 'h1', '...'])
    expect(cut.rows.map(texts)).toEqual([
      ['r0c0', 'r0c1', '...'],
      ['r1c0', 'r1c1', '...'],
      ['...', '...', '...'],
    ])
    expect(cut.align).toHaveLength(3)
    const small = condenseTable(grid(2, 2))
    expect(texts(small.header)).toEqual(['h0', 'h1'])
    expect(small.rows.map(texts)).toEqual([
      ['r0c0', 'r0c1'],
      ['r1c0', 'r1c1'],
    ])
    // Three columns: the third is "..." too, never shown in full.
    expect(texts(condenseTable(grid(3, 1)).header)).toEqual(['h0', 'h1', '...'])
  })

  test('a table with no header shows no header row', () => {
    const view = render(
      html`<${EntryText}
        text=${'| | |\n| --- | --- |\n| a | b |\n| c | d |'}
      />`,
    )
    const table = view.container.querySelector('.entry-table')
    expect(table.hasAttribute('data-headerless')).toBe(true)
    expect(getComputedStyle(table.querySelector('thead')).display).toBe('none')
    expect(table.querySelectorAll('tbody tr')).toHaveLength(2)
    const headed = render(
      html`<${EntryText} text=${'| A | B |\n| --- | --- |\n| a | b |'} />`,
    )
    const shown = headed.container.querySelector('.entry-table')
    expect(shown.hasAttribute('data-headerless')).toBe(false)
    expect(getComputedStyle(shown.querySelector('thead')).display).not.toBe(
      'none',
    )
  })

  test('a condensed table is cut, each cell clamped', () => {
    const view = render(
      html`<${EntryText}
        condensed
        text=${'| A | B | C | D |\n| --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 |\n| 5 | 6 | 7 | 8 |\n| 9 | 10 | 11 | 12 |\n| 13 | 14 | 15 | 16 |'}
      />`,
    )
    const table = view.container.querySelector('[data-condensed-table]')
    expect(
      [...table.querySelectorAll('thead th')].map((th) =>
        th.textContent.trim(),
      ),
    ).toEqual(['A', 'B', '...'])
    const rows = [...table.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((td) => td.textContent.trim()),
    )
    expect(rows).toEqual([
      ['1', '2', '...'],
      ['5', '6', '...'],
      ['...', '...', '...'],
    ])
    expect(table.querySelector('tbody td .cell').textContent).toBe('1')
  })
})

describe('rules links in documents', () => {
  test('a link to an entry opens it; a link to a missing entry is struck through', async () => {
    const { links } = renderApp()
    const doc = render(
      html`<${Markdown}
        content=${'Cast [Fireball](rules:spell/fireball?rank=5) or [Nope](rules:spell/no-such-spell).'}
        renderers=${documentRenderers({ links })}
      />`,
    )
    const link = await waitFor(() => {
      const el = doc.container.querySelector(
        '[data-rules-link="spell/fireball?rank=5"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    await waitFor(() =>
      expect(
        doc.container.querySelector(
          '[data-missing-rules="spell/no-such-spell"]',
        ),
      ).toBeTruthy(),
    )
    fireEvent.click(link)
    const block = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="spell/fireball?rank=5"] [data-stat-block]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(block.textContent).toContain('Spell 5')
    expect(block.textContent).toContain('10d6 fire')
  })
})

describe('rules column', () => {
  test("the Card Grid's empty slot opens Rules and Homebrews, or brings it into view", async () => {
    const { state } = renderApp()
    state.openColumn({ kind: 'document', path: 'a.md' })
    state.openInGrid(rulesTarget('creature/goblin-warrior'))
    const end = await waitFor(() => {
      const el = document.querySelector('[data-card-grid] [data-grid-end]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(end)
    expect(state.floating.value.map((p) => p.id)).toEqual([
      'rules-search:rules',
    ])
    state.dockFloating('rules-search:rules')
    const before = state.columns.value.map((c) => c.id)
    fireEvent.click(document.querySelector('[data-grid-end]'))
    expect(state.columns.value.map((c) => c.id)).toEqual(before)
    expect(state.floating.value).toEqual([])
    expect(state.focusRequest.value.id).toBe('rules-search:rules')
  })

  test('an entry in the Card Grid changes its rank in its slot', async () => {
    const { state } = renderApp()
    state.openInGrid({ kind: 'card', path: 'Dagon' }, { title: 'Dagon' })
    state.openInGrid(rulesTarget('spell/fireball'), { title: 'Fireball' })
    const ids = () => state.gridCards.value.map((c) => c.id)
    await waitFor(() =>
      expect(ids()).toEqual(['card:Dagon', 'rules:spell/fireball?rank=3']),
    )
    const pick = await waitFor(() => {
      const el = document.querySelector(
        '[data-card-grid] [data-rules-view="spell/fireball?rank=3"] [data-rank-pick="3"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(pick)
    const five = await waitFor(() => {
      const found = [
        ...document.querySelectorAll('[data-pill-select-option]'),
      ].find((o) => o.textContent.trim() === 'Rank 5')
      expect(found).toBeTruthy()
      return found
    })
    fireEvent.click(five)
    await waitFor(() =>
      expect(ids()).toEqual(['card:Dagon', 'rules:spell/fireball?rank=5']),
    )
    expect(state.floating.value).toEqual([])
  })

  test('a link without a rank finds the spell already open at its rank', async () => {
    const { state, links } = renderApp()
    links.viewTarget(rulesTarget('spell/fireball'))
    const ids = () =>
      [...state.floating.value, ...state.gridCards.value]
        .map((p) => p.id)
        .filter((id) => id.startsWith('rules:'))
    await waitFor(() => expect(ids()).toEqual(['rules:spell/fireball?rank=3']))
    links.viewTarget(rulesTarget('spell/fireball'))
    expect(ids()).toEqual(['rules:spell/fireball?rank=3'])
    // A link that names a rank opens that rank.
    links.viewTarget(rulesTarget('spell/fireball?rank=5'))
    expect(ids()).toEqual([
      'rules:spell/fireball?rank=3',
      'rules:spell/fireball?rank=5',
    ])
    // Open in the Card Grid moves the open one there.
    openRulesEntryInGrid(state, 'spell/fireball')
    expect(state.gridCards.value.map((c) => c.id)).toEqual([
      'rules:spell/fireball?rank=3',
    ])
    expect(state.floating.value.map((p) => p.id)).not.toContain(
      'rules:spell/fireball?rank=3',
    )
  })

  test("a spell's rank is picked in its heading, and the panel follows", async () => {
    const { state } = renderApp()
    state.openFloating(rulesTarget('spell/fireball'), { title: 'Fireball' })
    // Opened without a rank, it points itself at its own.
    const panel = () =>
      state.floating.value.find((p) => p.id.startsWith('rules:spell/fireball'))
    await waitFor(() => expect(panel().id).toBe('rules:spell/fireball?rank=3'))
    expect(panel().title).toBe('Fireball (Rank 3)')
    const pick = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="spell/fireball?rank=3"] .heading [data-rank-pick="3"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(pick.textContent).toBe('Spell 3')
    const view = pick.closest('[data-rules-view]')
    expect(view.textContent).toContain('6d6 fire')
    // The title is plain text.
    expect(document.querySelector('h2 [role="button"]')).toBeNull()
    fireEvent.click(pick)
    const options = await waitFor(() => {
      const found = [...document.querySelectorAll('[data-pill-select-option]')]
      expect(found.length).toBe(8)
      return found
    })
    expect(options.map((o) => o.textContent.trim())).toEqual([
      'Rank 3',
      'Rank 4',
      'Rank 5',
      'Rank 6',
      'Rank 7',
      'Rank 8',
      'Rank 9',
      'Rank 10',
    ])
    fireEvent.click(options[2])
    await waitFor(() => expect(panel().id).toBe('rules:spell/fireball?rank=5'))
    expect(panel().title).toBe('Fireball (Rank 5)')
    const five = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="spell/fireball?rank=5"]',
      )
      expect(el.textContent).toContain('10d6 fire')
      return el
    })
    expect(five.querySelector('[data-rank-pick]').textContent).toBe('Spell 5')
    expect(within(five).queryByText('Make a Homebrew')).toBeNull()
  })

  test('an entry with one rank or none has a plain title', async () => {
    const { state } = renderApp()
    state.openFloating(rulesTarget('creature/goblin-warrior'), {
      title: 'Goblin Warrior',
    })
    await waitFor(() =>
      expect(
        document.querySelector(
          '[data-rules-view="creature/goblin-warrior"] [data-stat-block]',
        ),
      ).toBeTruthy(),
    )
    expect(document.querySelector('[data-rank-pick]')).toBeNull()
    expect(
      state.floating.value.find((p) => p.id === 'rules:creature/goblin-warrior')
        .title,
    ).toBe('Goblin Warrior')
  })

  test('an entry is 350px wide, floating or in the Card Grid; search stays 560px', async () => {
    const { state } = renderApp()
    state.openFloating(rulesTarget('spell/fireball'), { title: 'Fireball' })
    const panel = await waitFor(() => {
      const el = document.querySelector(
        '[data-floating-column="rules:spell/fireball"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(panel.style.width).toBe('350px')
    state.closeFloating('rules:spell/fireball')
    state.openColumn({ kind: 'rules-search', path: 'rules' })
    state.openColumn(rulesTarget('spell/fireball'), { placement: 'beside' })
    expect(state.gridCards.value.map((c) => c.id)).toEqual([
      'rules:spell/fireball',
    ])
    const card = await waitFor(() => {
      // Once loaded, a spell that heightens adds its rank (?rank=3).
      const el = document.querySelector(
        '[data-grid-card^="rules:spell/fireball"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(card.style.width).toBe('350px')
    expect(card.style.height).toBe('490px')
    const widths = Object.fromEntries(
      state.columns.value.map((c) => [c.id, c.width]),
    )
    expect(widths['rules-search:rules']).toBe(560)
  })

  test("a right-click on a link in a grid card shows the link's menu, not the card's", async () => {
    const { state } = renderApp()
    state.openInGrid(rulesTarget(GOBLIN.id), { title: GOBLIN.name })
    const link = await waitFor(() => {
      const el = document.querySelector(
        '[data-grid-card] [data-rules-link="spell/fireball"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(
      document.querySelector('[data-grid-card] [data-actions-menu]'),
    ).toBeNull()
    fireEvent.contextMenu(link)
    const labels = (await within(document.body).findAllByRole('menuitem')).map(
      (item) => item.textContent.trim(),
    )
    expect(labels.some((l) => l.endsWith('Open in the Card Grid'))).toBe(true)
    expect(labels.some((l) => l.endsWith('Float'))).toBe(false)
    expect(labels.some((l) => l.endsWith('Close Panel'))).toBe(false)
  })

  test("a grid card keeps its close button in the card, not in the Card Grid's header", async () => {
    const { state } = renderApp()
    state.openInGrid(rulesTarget(GOBLIN.id), { title: GOBLIN.name })
    const close = await waitFor(() => {
      const el = document.querySelector('[data-grid-close]')
      expect(el).toBeTruthy()
      return el
    })
    expect(close.closest('[data-grid-card]')).toBeTruthy()
    expect(close.closest('header')).toBeNull()
    expect(
      document.querySelector(
        '[data-column-handle^="card-grid"] [data-grid-close]',
      ),
    ).toBeNull()
  })

  test('a rules panel has its actions menu in its header', async () => {
    const { state } = renderApp()
    state.openFloating(rulesTarget(GOBLIN.id), { title: GOBLIN.name })
    const menu = await waitFor(() => {
      const el = document.querySelector('[data-actions-menu]')
      expect(el).toBeTruthy()
      return el
    })
    expect(menu.closest('[data-floating-handle]')).toBeTruthy()
    expect(
      document.querySelector('[data-rules-view] [data-panel-actions]'),
    ).toBeNull()
  })

  test('What Links Here lists the entries that link to it', async () => {
    const { state } = renderApp()
    state.openColumn(rulesTarget('spell/fireball'), { title: 'Fireball' })
    const view = await waitFor(() => {
      const el = document.querySelector('[data-rules-view^="spell/fireball"]')
      expect(el?.querySelector('[data-stat-block]')).toBeTruthy()
      expect(summaryCache.value.get('spell/fireball')).toBeTruthy()
      return el
    })
    // In the grid its actions are in its right-click menu.
    fireEvent.contextMenu(view.querySelector('[data-stat-block]'))
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /What Links Here$/,
      }),
    )
    const list = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-backlinks="spell/fireball"]',
      )
      expect(within(el).getByText('Goblin Warrior')).toBeTruthy()
      return el
    })
    expect(list.textContent).toContain('1 entry links')
  })

  test('What Links Here is left out when nothing links to the entry', async () => {
    const { state } = renderApp()
    state.openColumn(rulesTarget('creature/goblin-warrior'), {
      title: 'Goblin Warrior',
    })
    const view = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="creature/goblin-warrior"]',
      )
      expect(el.querySelector('[data-stat-block]')).toBeTruthy()
      expect(summaryCache.value.get('creature/goblin-warrior')).toBeTruthy()
      return el
    })
    expect(within(view).queryByText('Make a Homebrew')).toBeNull()
    // In the grid its actions are in its right-click menu.
    fireEvent.contextMenu(view.querySelector('[data-stat-block]'))
    const labels = (await within(document.body).findAllByRole('menuitem')).map(
      (item) => item.textContent,
    )
    expect(labels.some((l) => l.endsWith('Make a Homebrew'))).toBe(true)
    expect(labels.some((l) => l.endsWith('What Links Here'))).toBe(false)
  })

  test('Make a Homebrew fills the new-card editor from a creature', async () => {
    const { state } = renderApp()
    state.openColumn(rulesTarget('creature/goblin-warrior'), {
      title: 'Goblin Warrior',
    })
    const view = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="creature/goblin-warrior"]',
      )
      expect(el.querySelector('[data-stat-block]')).toBeTruthy()
      return el
    })
    // In the grid its actions are in its right-click menu.
    fireEvent.contextMenu(view.querySelector('[data-stat-block]'))
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Make a Homebrew$/,
      }),
    )
    const editor = await waitFor(() => {
      const el = document.querySelector('[data-visual-card-editor=""]')
      expect(el.querySelector('.heading').textContent).toContain(
        'Goblin Warrior',
      )
      return el
    })
    expect(editor.querySelector('[data-field="hp"]').textContent).toContain('6')
    expect(editor.querySelector('[data-field="level"]').textContent).toContain(
      '-1',
    )
    fireEvent.click(within(editor).getByText('Save'))
    await waitFor(() => expect(cardPuts).toHaveLength(1))
    expect(cardPuts[0]).toMatchObject({
      name: 'Goblin Warrior',
      basedOn: 'creature/goblin-warrior',
      hp: 6,
    })
    expect(cardPuts[0].source).toBeUndefined()
    expect(cardPuts[0].kind).toBeUndefined()
  })
})

describe('library creatures, Elite and Weak', () => {
  test("a creature's name makes it Elite in place", async () => {
    const { state } = renderApp()
    state.openFloating(rulesTarget('creature/goblin-warrior'), {
      title: 'Goblin Warrior',
    })
    const view = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="creature/goblin-warrior"] [data-adjust-name]',
      )
      expect(el).toBeTruthy()
      return el.closest('[data-rules-view]')
    })
    fireEvent.click(view.querySelector('[data-adjust-name="normal"]'))
    fireEvent.click(
      await waitFor(() => {
        const el = [
          ...document.querySelectorAll('[data-pill-select-option]'),
        ].find((o) => o.textContent.trim() === 'Elite')
        expect(el).toBeTruthy()
        return el
      }),
    )
    const elite = await waitFor(() => {
      const el = document.querySelector(
        '[data-rules-view="creature/goblin-warrior?adjustment=elite"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    const panel = state.floating.value.find((p) =>
      p.id.startsWith('rules:creature/goblin-warrior'),
    )
    expect(panel.id).toBe('rules:creature/goblin-warrior?adjustment=elite')
    expect(panel.title).toBe('Elite Goblin Warrior')
    // Elite from level -1: level 1, AC 18, HP 16.
    await waitFor(() => expect(elite.textContent).toContain('Creature 1'))
    expect(elite.textContent).toContain('AC 18')
    expect(elite.textContent).toContain('HP 16')
    expect(entryTitle('creature/goblin-warrior?adjustment=weak')).toBe(
      'Weak Goblin Warrior',
    )
  })
})

describe('item names', () => {
  test("a creature's items link to the item entry of their name, in one ask", async () => {
    const { state } = renderApp()
    state.openFloating(rulesTarget(OGRE.id), { title: OGRE.name })
    const line = await waitFor(() => {
      const el = document.querySelector(
        `[data-rules-view="${OGRE.id}"] [data-stat="Items"]`,
      )
      expect(el).toBeTruthy()
      return el
    })
    const link = await waitFor(() => {
      const el = line.querySelector('[data-rules-link="item/hide-armor"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(link.textContent).toBe('hide armor')
    // Names no item entry has stay plain text, not struck through.
    expect(line.querySelectorAll('[data-rules-link]')).toHaveLength(1)
    expect(line.querySelector('[data-missing-rules]')).toBe(null)
    expect(line.textContent).toContain('Sack for Holding Rocks')
    expect(itemLinkAsks).toEqual([
      ['Ogre Hook', 'hide armor', 'Sack for Holding Rocks'],
    ])
    fireEvent.click(link)
    await waitFor(() =>
      expect(
        document.querySelector('[data-rules-view="item/hide-armor"]')
          ?.textContent,
      ).toContain('AC Bonus +3'),
    )
  })
})

/** Ticks or unticks `name` in the search's Kind multi-select. */
function toggleKind(panel, name) {
  if (!document.querySelector('[data-multiselect-popover]')) {
    fireEvent.click(
      panel.querySelector('[data-kinds] [data-multiselect-trigger]'),
    )
  }
  const popover = document.querySelector('[data-multiselect-popover]')
  fireEvent.click(
    [...popover.querySelectorAll('[role="option"]')].find(
      (option) =>
        option
          .querySelector('.multi-select-option-label')
          .textContent.trim() === name,
    ),
  )
}

describe('Search panel', () => {
  const DAGON = {
    name: 'Dagon',
    class: 'Cleric',
    level: 2,
    traits: ['dwarf'],
  }
  const BEETLE = { name: 'Fire Beetle', level: 1, traits: ['animal'] }

  async function openPanel() {
    const app = renderApp()
    const entry = app.state.menuEntries.value.find((e) => e.id === 'rules')
    expect(entry.label).toBe('Search Rules')
    entry.onClick()
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-rules-search]')
      expect(el).toBeTruthy()
      return el
    })
    return { ...app, panel }
  }

  test('with no words it lists every homebrew, in a list that fills the panel', async () => {
    homebrews = [DAGON, BEETLE]
    const { state, panel } = await openPanel()
    expect(
      state.floating.value.find((p) => p.id === 'rules-search:rules').title,
    ).toBe('Search Rules')
    await waitFor(() =>
      expect(panel.querySelectorAll('[data-homebrew-result]')).toHaveLength(2),
    )
    expect(
      panel.querySelector('[data-homebrew-result="Dagon"] small').textContent,
    ).toBe('Homebrew · cleric 2 · dwarf')
    expect(
      panel.querySelector('[data-result-list]').hasAttribute('data-fill'),
    ).toBe(true)
    expect(state.menuEntries.value.some((e) => e.id === 'cards')).toBe(false)
  })

  test('homebrews come first, then rules; Kind picks any mix of kinds', async () => {
    homebrews = [DAGON, BEETLE]
    const { panel } = await openPanel()
    fireEvent.input(panel.querySelector('#rules-search-query'), {
      target: { value: 'fire' },
    })
    await waitFor(() =>
      expect(
        panel.querySelector('[data-rules-result="spell/fireball"]'),
      ).toBeTruthy(),
    )
    const rows = [
      ...panel.querySelectorAll('[data-homebrew-result], [data-rules-result]'),
    ]
    expect(rows[0].getAttribute('data-homebrew-result')).toBe('Fire Beetle')
    expect(rows[1].getAttribute('data-rules-result')).toBe('spell/fireball')
    expect(panel.querySelector('[data-homebrew-result="Dagon"]')).toBeNull()
    // Kind is a multi-select: Homebrew alone hides the rules results.
    toggleKind(panel, 'Homebrew')
    await waitFor(() => expect(searches.at(-1).kind).toBe('homebrew'))
    await waitFor(() =>
      expect(
        panel.querySelector('[data-rules-result="spell/fireball"]'),
      ).toBeNull(),
    )
    expect(
      panel.querySelector('[data-homebrew-result="Fire Beetle"]'),
    ).toBeTruthy()
    // Spell too: both, sent together.
    toggleKind(panel, 'Spell')
    await waitFor(() => expect(searches.at(-1).kind).toBe('homebrew,spell'))
    await waitFor(() =>
      expect(
        panel.querySelector('[data-rules-result="spell/fireball"]'),
      ).toBeTruthy(),
    )
    expect(
      panel.querySelector('[data-homebrew-result="Fire Beetle"]'),
    ).toBeTruthy()
    // Spell without Homebrew hides the homebrews.
    toggleKind(panel, 'Homebrew')
    await waitFor(() => expect(searches.at(-1).kind).toBe('spell'))
    await waitFor(() =>
      expect(panel.querySelector('[data-homebrew-result]')).toBeNull(),
    )
    expect(
      panel.querySelector('[data-rules-result="spell/fireball"]'),
    ).toBeTruthy()
  })

  test('homebrew and rules results drag into the Card Grid', async () => {
    homebrews = [DAGON]
    const { state, panel } = await openPanel()
    state.openInGrid(rulesTarget('creature/goblin-warrior'))
    const end = await waitFor(() => {
      const el = document.querySelector('[data-card-grid] [data-grid-end]')
      expect(el).toBeTruthy()
      return el
    })
    // Plain events with a dataTransfer, as the browser sends them.
    const fire = (el, type, dataTransfer) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      el.dispatchEvent(event)
    }
    const dragToGrid = (result) => {
      const data = new Map()
      const dataTransfer = {
        data,
        get types() {
          return [...data.keys()]
        },
        setData: (type, value) => data.set(type, value),
        getData: (type) => data.get(type) ?? '',
      }
      expect(result.getAttribute('draggable')).toBe('true')
      fire(result, 'dragstart', dataTransfer)
      fire(end, 'dragover', dataTransfer)
      fire(end, 'drop', dataTransfer)
      fire(result, 'dragend', dataTransfer)
      return data.get('text/plain')
    }
    const dagon = await waitFor(() => {
      const el = panel.querySelector('[data-homebrew-result="Dagon"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(dragToGrid(dagon)).toBe('[Dagon](<card:Dagon>)')
    fireEvent.input(panel.querySelector('#rules-search-query'), {
      target: { value: 'fire' },
    })
    const fireball = await waitFor(() => {
      const el = panel.querySelector('[data-rules-result="spell/fireball"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(dragToGrid(fireball)).toContain('(rules:spell/fireball')
    await waitFor(() =>
      expect(state.gridCards.value.map((c) => c.id.split('?')[0])).toEqual([
        'rules:creature/goblin-warrior',
        'card:Dagon',
        'rules:spell/fireball',
      ]),
    )
  })

  test('a homebrew result floats it; New homebrew is in the menu, not the panel', async () => {
    homebrews = [DAGON]
    const { state, panel } = await openPanel()
    const dagon = await waitFor(() => {
      const el = panel.querySelector('[data-homebrew-result="Dagon"]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(dagon)
    expect(state.floating.value.map((p) => p.id)).toContain('card:Dagon')
    expect(panel.querySelector('[data-new-homebrew]')).toBeNull()
    state.menuEntries.value.find((e) => e.id === 'new-homebrew').onClick()
    expect(
      state.columns.value.find((c) => c.target.kind === 'card-visual-editor')
        .title,
    ).toBe('New Homebrew')
  })

  test('searches with filters and floats the entry chosen', async () => {
    const { state } = renderApp()
    state.menuEntries.value.find((entry) => entry.id === 'rules').onClick()
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-rules-search]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(panel.querySelector('#rules-search-query'), {
      target: { value: 'fire' },
    })
    const result = await waitFor(() => {
      const el = panel.querySelector('[data-rules-result="spell/fireball"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(searches.at(-1)).toMatchObject({ q: 'fire', remaster: 'true' })
    fireEvent.click(result)
    await waitFor(() =>
      expect(
        document.querySelector('[data-rules-view="spell/fireball"]'),
      ).toBeTruthy(),
    )
  })

  test('Remaster only is a checkbox, and unchecking it widens the search', async () => {
    const { state } = renderApp()
    state.menuEntries.value.find((entry) => entry.id === 'rules').onClick()
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-rules-search]')
      expect(el).toBeTruthy()
      return el
    })
    const remaster = panel.querySelector('#rules-search-remaster')
    expect(remaster.type).toBe('checkbox')
    expect(remaster.checked).toBe(true)
    expect(panel.querySelector('.toggle-switch-track')).toBe(null)
    expect(remaster.closest('[data-remaster]').style.marginBottom).toBe('8px')
    fireEvent.input(panel.querySelector('#rules-search-query'), {
      target: { value: 'fire' },
    })
    await waitFor(() =>
      expect(searches.at(-1)).toMatchObject({ q: 'fire', remaster: 'true' }),
    )
    fireEvent.click(remaster)
    await waitFor(() => expect(searches.at(-1).remaster).not.toBe('true'))
    expect(searches.at(-1).q).toBe('fire')
  })
})

describe('Link to rules helper', () => {
  test('puts a rules link at the editor cursor', async () => {
    const id = newEditorId()
    const textarea = document.createElement('textarea')
    textarea.value = 'Cast '
    textarea.setSelectionRange(5, 5)
    document.body.append(textarea)
    let text = textarea.value
    const remove = registerEditorTarget(id, {
      textarea: () => textarea,
      input: (value) => {
        text = value
      },
    })
    const close = vi.fn()
    const view = render(
      html`<${RulesLinkHelperPanel} target=${id} close=${close} />`,
    )
    fireEvent.input(view.container.querySelector('#rules-link-helper-query'), {
      target: { value: 'fireball' },
    })
    const result = await waitFor(() => {
      const el = view.container.querySelector(
        '[data-rules-result="spell/fireball"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(result)
    expect(text).toBe('Cast [Fireball](rules:spell/fireball)')
    expect(close).toHaveBeenCalled()
    expect(
      view.container
        .querySelector('[data-result-list]')
        .hasAttribute('data-fill'),
    ).toBe(false)
    remove()
    textarea.remove()
  })

  test('puts a homebrew link at the editor cursor', async () => {
    homebrews = [{ name: 'Abyssal Hound', level: 1 }]
    const id = newEditorId()
    const textarea = document.createElement('textarea')
    textarea.value = ''
    document.body.append(textarea)
    let text = textarea.value
    const remove = registerEditorTarget(id, {
      textarea: () => textarea,
      input: (value) => {
        text = value
      },
    })
    const view = render(
      html`<${RulesLinkHelperPanel} target=${id} close=${vi.fn()} />`,
    )
    fireEvent.input(view.container.querySelector('#rules-link-helper-query'), {
      target: { value: 'hound' },
    })
    const result = await waitFor(() => {
      const el = view.container.querySelector(
        '[data-homebrew-result="Abyssal Hound"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(result)
    expect(text).toBe('[Abyssal Hound](<card:Abyssal Hound>)')
    remove()
    textarea.remove()
  })
})

describe('Rules library settings', () => {
  test('shows the counts, the import commit and the credit', async () => {
    const view = render(html`<${RulesSettings} />`)
    await waitFor(() =>
      expect(
        view.container.querySelector('[data-rules-status]').textContent,
      ).toContain('2 entries: 1 Spell, 1 Creature.'),
    )
    expect(
      view.container.querySelector('[data-rules-import]').textContent,
    ).toContain('312d70f4b2')
    expect(
      view.container.querySelector('[data-rules-credit]').textContent,
    ).toContain('Community Use Policy')
  })

  test('says how to import when the library is missing', async () => {
    const view = render(
      html`<${RulesSettings}
        load=${async () => ({ imported: false, loading: false })}
      />`,
    )
    await waitFor(() =>
      expect(
        view.container.querySelector('[data-rules-status]').textContent,
      ).toContain('npm run rules:import'),
    )
  })
})
