import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { hideContextMenu } from './context-menu.mjs'
import {
  groupDocuments,
  knownTypes,
  typeInfo,
  typeOptions,
} from './document-types.mjs'
import { toggleFavorite } from './favorites.mjs'
import { FileBrowser } from './file-browser.mjs'
import { createLinkActions } from './link-actions.mjs'
import { builtinsFor } from './builtins.mjs'
import { createPanelRegistry } from './panel-registry.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

const DOCS = [
  { path: 'brisa.md', label: 'Brisa', type: 'character', aliases: [] },
  { path: 'deities.md', label: 'Deities', type: 'religion', aliases: [] },
  {
    path: 'npcs/iga.md',
    label: 'Iga',
    type: 'character',
    aliases: ['Old Iga'],
  },
  { path: 'keep.md', label: 'Keep', type: 'location', aliases: [] },
  { path: 'notes.md', label: 'Notes', type: null, aliases: [] },
  { path: 'beasts.md', label: 'Beasts', type: 'bestiary', aliases: [] },
]

let puts
let failPut

beforeEach(() => {
  puts = []
  failPut = false
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      if (
        u.pathname === '/api/campaign/session/favorites' &&
        init.method === 'PUT'
      ) {
        if (failPut)
          return Response.json({ error: 'disk full' }, { status: 500 })
        puts.push(JSON.parse(init.body))
        return new Response(init.body, { status: 200 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  hideContextMenu()
  cleanup()
  vi.unstubAllGlobals()
})

const labels = (groups) =>
  groups.map((g) => [g.label, g.documents.map((d) => d.label)])

describe('document types', () => {
  test('groups favorites first, suggested types in order, others alphabetically, then uncategorized', () => {
    expect(labels(groupDocuments(DOCS, ['keep.md']))).toEqual([
      ['Favorites', ['Keep']],
      ['Characters', ['Brisa', 'Iga']],
      ['Locations', ['Keep']],
      ['Bestiary', ['Beasts']],
      ['Religion', ['Deities']],
      ['Uncategorized', ['Notes']],
    ])
  })

  test('within a group, favorites come before the other documents', () => {
    const groups = groupDocuments(DOCS, ['npcs/iga.md'])
    expect(labels(groups)[1]).toEqual(['Characters', ['Iga', 'Brisa']])
  })

  test('leaves out empty groups', () => {
    expect(labels(groupDocuments([DOCS[4]]))).toEqual([
      ['Uncategorized', ['Notes']],
    ])
    expect(groupDocuments([])).toEqual([])
  })

  test('a custom type is shown capitalized with a tag icon', () => {
    expect(typeInfo('religion')).toMatchObject({
      label: 'Religion',
      icon: 'tag',
    })
    expect(typeInfo('session')).toMatchObject({
      label: 'Session',
      plural: 'Sessions',
    })
  })

  test('type options list None, the suggested types and a custom current type', () => {
    expect(typeOptions(null).map((o) => o.value)).toEqual([
      '',
      'character',
      'location',
      'faction',
      'session',
      'world',
      'item',
    ])
    expect(typeOptions('religion').at(-1)).toEqual({
      label: 'Religion',
      value: 'religion',
    })
    expect(typeOptions('character')).toHaveLength(7)
  })
})

function browse(favorites = []) {
  const state = createWorkspaceState()
  state.documents.value = DOCS
  state.favorites.value = favorites
  const registry = createPanelRegistry({ state })
  const links = createLinkActions({ state, registry })
  builtinsFor({ state, registry, links })
  const view = render(html`<${FileBrowser} state=${state} links=${links} />`)
  return { state, links, view }
}

// The group headers: expandable buttons inside the Documents list (the
// collapse button above it is not one).
const groupNames = (view) => {
  const list = within(view.getByRole('list', { name: 'Documents' }))
  return list
    .queryAllByRole('button', { expanded: true })
    .concat(list.queryAllByRole('button', { expanded: false }))
    .map((b) => b.textContent)
}

describe('file browser groups', () => {
  test('lists each group with its documents', () => {
    const { view } = browse(['keep.md'])
    const characters = view.getByRole('list', { name: 'Characters' })
    expect(
      within(characters)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Brisa', 'Iga'])
    within(view.getByRole('list', { name: 'Favorites' })).getByText('Keep')
    within(view.getByRole('list', { name: 'Locations' })).getByText('Keep')
    within(view.getByRole('list', { name: 'Uncategorized' })).getByText('Notes')
    expect(view.queryByRole('list', { name: 'Factions' })).toBeNull()
  })

  test('a favorite has a heart in Favorites and in its own group, and every row lines up', () => {
    const { view } = browse(['keep.md'])
    const row = (list, name) =>
      within(view.getByRole('list', { name: list })).getByRole('button', {
        name,
      })
    for (const list of ['Favorites', 'Locations']) {
      const keep = row(list, 'Keep')
      expect(keep.hasAttribute('data-favorite')).toBe(true)
      expect(keep.querySelector('[data-heart-slot]').textContent).toMatch(
        /favorite/,
      )
    }
    const brisa = row('Characters', 'Brisa')
    expect(brisa.hasAttribute('data-favorite')).toBe(false)
    const slot = brisa.querySelector('[data-heart-slot]')
    expect(slot).not.toBeNull()
    expect(slot.textContent.trim()).toBe('')
  })

  test('the document list sits right under the filter box', () => {
    const { view } = browse()
    const filter = view.getByRole('textbox', { name: 'Filter documents' })
    const box = filter.closest('[data-filter-box]')
    expect(box).not.toBeNull()
    expect(box.nextElementSibling).toBe(
      view.getByRole('list', { name: 'Documents' }),
    )
  })

  test('a group collapses and opens again', () => {
    const { view } = browse()
    const header = view.getByRole('button', { name: /Characters/ })
    expect(header.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(header)
    expect(header.getAttribute('aria-expanded')).toBe('false')
    expect(view.queryByText('Brisa')).toBeNull()
    fireEvent.click(header)
    view.getByText('Brisa')
  })

  test('the filter applies inside groups, matches aliases and hides empty groups', () => {
    const { view } = browse()
    fireEvent.input(view.getByLabelText('Filter documents'), {
      target: { value: 'old iga' },
    })
    within(view.getByRole('list', { name: 'Characters' })).getByText('Iga')
    expect(view.queryByText('Brisa')).toBeNull()
    expect(view.queryByRole('list', { name: 'Uncategorized' })).toBeNull()
    expect(groupNames(view)).toHaveLength(1)
  })

  test('a collapsed group opens while filtering', () => {
    const { view } = browse()
    fireEvent.click(view.getByRole('button', { name: /Characters/ }))
    fireEvent.input(view.getByLabelText('Filter documents'), {
      target: { value: 'brisa' },
    })
    view.getByText('Brisa')
  })

  test('a type change regroups the document', async () => {
    const { state, view } = browse()
    state.upsertDocument({ path: 'notes.md', label: 'Notes', type: 'location' })
    await waitFor(() =>
      within(view.getByRole('list', { name: 'Locations' })).getByText('Notes'),
    )
    expect(view.queryByRole('list', { name: 'Uncategorized' })).toBeNull()
  })
})

describe('favorites', () => {
  test('the link action adds a favorite, saves it and moves the document to Favorites', async () => {
    const { links, view } = browse()
    const target = { kind: 'document', path: 'npcs/iga.md' }
    const action = links.getLinkActions(target).find((a) => a.id === 'favorite')
    expect(action.label).toBe('Add to favorites')
    await action.run()
    expect(puts).toEqual([['npcs/iga.md']])
    await waitFor(() =>
      within(view.getByRole('list', { name: 'Favorites' })).getByText('Iga'),
    )
    expect(
      links.getLinkActions(target).find((a) => a.id === 'favorite').label,
    ).toBe('Remove from favorites')
  })

  test('removing a favorite saves the shorter list', async () => {
    const { state } = browse(['keep.md', 'brisa.md'])
    expect(await toggleFavorite(state, 'keep.md')).toBe(true)
    expect(state.favorites.value).toEqual(['brisa.md'])
    expect(puts).toEqual([['brisa.md']])
  })

  test('a failed save puts the list back and says so', async () => {
    failPut = true
    const { state } = browse()
    expect(await toggleFavorite(state, 'keep.md')).toBe(false)
    expect(state.favorites.value).toEqual([])
    expect(state.latestNotification()?.message).toMatch(
      /Could not add Keep to favorites: disk full/,
    )
  })
})

describe('knownTypes', () => {
  test('the suggested types, then other types in use, each once', () => {
    expect(
      knownTypes([
        { type: 'Deity' },
        { type: 'character' },
        { type: 'deity' },
        { type: 'Ancestry' },
        { type: null },
      ]),
    ).toEqual([
      'character',
      'location',
      'faction',
      'session',
      'world',
      'item',
      'ancestry',
      'deity',
    ])
  })
})
