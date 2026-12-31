import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { cardsFor } from '../cards/index.mjs'
import { documentRenderers } from '../documents/document-renderers.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { rulesFor } from './index.mjs'
import { clearItemLinks } from './item-links.mjs'
import { clearSummaries, rulesTarget } from './rules-api.mjs'
import { nextTrail, rulebookTrail } from './rulebook.mjs'

const FLANKING = {
  id: 'rule/flanking',
  kind: 'rule',
  name: 'Flanking',
  body: 'A flanked creature is [off-guard](rules:rule/off-guard). See also [Fireball](rules:spell/fireball).',
}
const OFF_GUARD = {
  id: 'rule/off-guard',
  kind: 'rule',
  name: 'Off-Guard',
  body: 'You take a –2 circumstance penalty to AC. Back to [Flanking](rules:rule/flanking).',
}
const FIREBALL = {
  id: 'spell/fireball',
  kind: 'spell',
  name: 'Fireball',
  rank: 3,
  body: 'A roaring blast of fire.',
}
const ENTRIES = {
  [FLANKING.id]: FLANKING,
  [OFF_GUARD.id]: OFF_GUARD,
  [FIREBALL.id]: FIREBALL,
}
const summary = ({ id, kind, name, rank }) => ({ id, kind, name, rank })

let favoritePuts

beforeEach(() => {
  favoritePuts = []
  rulebookTrail.value = []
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
      if (path === '/api/rules/summaries') {
        const summaries = {}
        for (const id of u.searchParams.get('ids').split(','))
          summaries[id] = ENTRIES[id]
            ? { ...summary(ENTRIES[id]), backlinks: 0 }
            : null
        return Response.json({ summaries })
      }
      if (path === '/api/rules/search') {
        const words = (u.searchParams.get('q') ?? '').toLowerCase()
        const results = Object.values(ENTRIES)
          .filter((entry) => entry.name.toLowerCase().includes(words))
          .map(summary)
        return Response.json({ total: results.length, results })
      }
      if (path === '/api/rules/keyword-links') return Response.json({})
      if (path === '/api/rules/item-links') return Response.json({ links: {} })
      if (path === '/api/campaign/session/favorites' && init.method === 'PUT') {
        const body = JSON.parse(init.body)
        favoritePuts.push(body)
        return Response.json(body)
      }
      if (path === '/api/campaign/cards') return Response.json([])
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
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return app
}

/** A document with links, outside the Rulebook. */
function renderDocument(links, content) {
  return render(
    html`<${Markdown}
      content=${content}
      renderers=${documentRenderers({ links })}
    />`,
  )
}

const found = (selector, root = document) =>
  waitFor(() => {
    const el = root.querySelector(selector)
    expect(el).toBeTruthy()
    return el
  })

const book = () => document.querySelector('[data-rulebook]')

describe('the breadcrumb trail', () => {
  test('an outside open starts a trail; an inside one adds or cuts back', () => {
    expect(nextTrail(['rule/a', 'rule/b'], 'rule/c', false)).toEqual(['rule/c'])
    expect(nextTrail(['rule/a'], 'rule/b', true)).toEqual(['rule/a', 'rule/b'])
    expect(nextTrail(['rule/a', 'rule/b', 'rule/c'], 'rule/a', true)).toEqual([
      'rule/a',
    ])
  })
})

describe('the Rulebook', () => {
  test('a rule link in a document opens the Rulebook; inside links add crumbs', async () => {
    const { state, links } = renderApp()
    const doc = renderDocument(
      links,
      'Read [Flanking](rules:rule/flanking) and [Off-Guard](rules:rule/off-guard).',
    )
    fireEvent.click(
      await found('[data-rules-link="rule/flanking"]', doc.container),
    )
    await found('[data-rulebook="rule/flanking"] [data-stat-block]')
    expect(state.floating.value.map((p) => p.target.kind)).toContain('rulebook')
    expect(state.gridCards.value).toEqual([])
    // One entry: no trail yet.
    expect(book().querySelector('[data-rulebook-trail]')).toBeNull()

    // A rule link inside replaces the entry and adds a crumb.
    fireEvent.click(
      await found('[data-rulebook] [data-rules-link="rule/off-guard"]'),
    )
    await found('[data-rulebook="rule/off-guard"] [data-stat-block]')
    const crumbs = await found('[data-rulebook-trail]')
    await waitFor(() =>
      expect(crumbs.textContent.replace(/\s+/g, '')).toBe('Flanking›Off-Guard'),
    )
    expect(
      state.floating.value.filter((p) => p.target.kind === 'rulebook'),
    ).toHaveLength(1)

    // A crumb goes back and cuts the trail there.
    fireEvent.click(crumbs.querySelector('button[data-crumb="rule/flanking"]'))
    await found('[data-rulebook="rule/flanking"] [data-stat-block]')
    expect(rulebookTrail.value).toEqual(['rule/flanking'])
    expect(book().querySelector('[data-rulebook-trail]')).toBeNull()

    // A link from outside starts a new trail.
    fireEvent.click(
      await found('[data-rulebook] [data-rules-link="rule/off-guard"]'),
    )
    await found('[data-rulebook="rule/off-guard"] [data-stat-block]')
    expect(rulebookTrail.value).toEqual(['rule/flanking', 'rule/off-guard'])
    fireEvent.click(
      doc.container.querySelector('[data-rules-link="rule/flanking"]'),
    )
    await found('[data-rulebook="rule/flanking"] [data-stat-block]')
    expect(rulebookTrail.value).toEqual(['rule/flanking'])
  })

  test('a spell link inside the Rulebook floats the spell', async () => {
    const { state, links } = renderApp()
    const doc = renderDocument(links, '[Flanking](rules:rule/flanking)')
    fireEvent.click(
      await found('[data-rules-link="rule/flanking"]', doc.container),
    )
    fireEvent.click(
      await found('[data-rulebook] [data-rules-link="spell/fireball"]'),
    )
    await waitFor(() =>
      expect(
        state.floating.value
          .filter((p) => p.target.kind === 'rules')
          .map((p) => p.target.path),
      ).toEqual(['spell/fireball']),
    )
    expect(book().dataset.rulebook).toBe('rule/flanking')
    expect(rulebookTrail.value).toEqual(['rule/flanking'])
  })

  test('the top menu opens an empty Rulebook', async () => {
    const { state } = renderApp()
    state.menuEntries.value.find((e) => e.id === 'rulebook').onClick()
    const el = await found('[data-rulebook=""]')
    expect(el.textContent).toContain('drag a rule')
    expect(el.querySelector('[data-rulebook-favorite]')).toBeNull()
  })

  test('a rule result drags into the Rulebook, not the Card Grid', async () => {
    const { state } = renderApp()
    state.openInGrid(rulesTarget('spell/fireball'))
    state.menuEntries.value.find((e) => e.id === 'rulebook').onClick()
    const target = await found('[data-rulebook=""]')
    const end = await found('[data-card-grid] [data-grid-end]')
    state.menuEntries.value.find((e) => e.id === 'rules').onClick()
    const panel = await found('[data-rules-search]')
    fireEvent.input(panel.querySelector('#rules-search-query'), {
      target: { value: 'off' },
    })
    const result = await found('[data-rules-result="rule/off-guard"]', panel)

    const fire = (el, type, dataTransfer) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      el.dispatchEvent(event)
      return event
    }
    const data = new Map()
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      setData: (type, value) => data.set(type, value),
      getData: (type) => data.get(type) ?? '',
    }
    fire(result, 'dragstart', dataTransfer)
    expect(data.get('application/x-gmtools-rulebook')).toBe('1')
    // The grid's end slot does not take it.
    expect(fire(end, 'dragover', dataTransfer).defaultPrevented).toBe(false)
    expect(fire(target, 'dragover', dataTransfer).defaultPrevented).toBe(true)
    await waitFor(() =>
      expect(target.hasAttribute('data-drop-over')).toBe(true),
    )
    fire(target, 'drop', dataTransfer)
    fire(result, 'dragend', dataTransfer)
    await found('[data-rulebook="rule/off-guard"] [data-stat-block]')
    expect(rulebookTrail.value).toEqual(['rule/off-guard'])
    expect(state.gridCards.value.map((c) => c.target.path)).toEqual([
      'spell/fireball',
    ])
  })
})

describe('Rulebook favorites', () => {
  test('the heart saves the rule to the session; the Favorites modal opens and removes it', async () => {
    const { state, links } = renderApp()
    const doc = renderDocument(links, '[Flanking](rules:rule/flanking)')
    fireEvent.click(
      await found('[data-rules-link="rule/flanking"]', doc.container),
    )
    const heart = await found('[data-rulebook-favorite]')
    expect(heart.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(heart)
    await waitFor(() => expect(favoritePuts).toEqual([['rules:rule/flanking']]))
    expect(state.favorites.value).toEqual(['rules:rule/flanking'])
    await waitFor(() => expect(heart.getAttribute('aria-pressed')).toBe('true'))

    // Favorites, from the Rulebook's menu.
    fireEvent.click(
      book().closest('section').querySelector('[data-actions-menu]'),
    )
    const item = contextMenu.value.items.find(
      (i) => i.id === 'rulebook-favorites',
    )
    expect(item.label).toBe('Favorites')
    item.run()
    const modal = await found('[data-rulebook-favorites]')
    const row = await found(
      '[data-rulebook-favorite-row="rule/flanking"]',
      modal,
    )
    await waitFor(() => expect(row.textContent).toContain('Flanking'))

    // A click opens it (here, from another entry).
    state.replaceFloating(
      state.floating.value.find((p) => p.target.kind === 'rulebook').id,
      { kind: 'rulebook', path: 'rule/off-guard' },
      { title: 'Rulebook' },
    )
    await found('[data-rulebook="rule/off-guard"]')
    fireEvent.click(row.querySelector('button:not([data-unfavorite])'))
    await found('[data-rulebook="rule/flanking"] [data-stat-block]')
    expect(document.querySelector('[data-rulebook-favorites]')).toBeNull()

    // Its heart in the modal removes it.
    item.run()
    const again = await found('[data-unfavorite="rule/flanking"]')
    // The modal subscribes to the favorites after its first paint.
    await new Promise((resolve) => setTimeout(resolve, 20))
    fireEvent.click(again)
    await waitFor(() => expect(favoritePuts.at(-1)).toEqual([]))
    await waitFor(() =>
      expect(
        document.querySelector('[data-rulebook-favorites]').textContent,
      ).toContain('No favorite rules yet'),
    )
  })
})
