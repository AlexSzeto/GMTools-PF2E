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
  documentDrop,
  groupDocuments,
  knownTypes,
  movePath,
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
let orderPuts
let contentPuts
let listed

beforeEach(() => {
  puts = []
  failPut = false
  orderPuts = []
  contentPuts = []
  listed = DOCS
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
      if (
        u.pathname === '/api/campaign/documents/order' &&
        init.method === 'PUT'
      ) {
        const { paths } = JSON.parse(init.body)
        orderPuts.push(paths)
        return Response.json(paths.map((p) => DOCS.find((d) => d.path === p)))
      }
      if (u.pathname === '/api/campaign/documents/content') {
        const path = u.searchParams.get('path')
        if (init.method === 'PUT') {
          contentPuts.push({ path, text: init.body })
          return Response.json({
            path,
            label: 'Notes',
            type: 'location',
            version: 'v2',
          })
        }
        return new Response('# Notes\n', { headers: { ETag: '"v1"' } })
      }
      if (u.pathname === '/api/campaign/documents') return Response.json(listed)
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

  test("a type's group keeps the document list's order, favorites or not", () => {
    const groups = groupDocuments(DOCS, ['npcs/iga.md'])
    expect(labels(groups)[1]).toEqual(['Characters', ['Brisa', 'Iga']])
  })

  test('Favorites are in the order of the favorites list', () => {
    const groups = groupDocuments(DOCS, ['keep.md', 'brisa.md', 'gone.md'])
    expect(labels(groups)[0]).toEqual(['Favorites', ['Keep', 'Brisa']])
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
    // Lore is the catch-all, shown with the globe.
    expect(typeInfo('lore')).toMatchObject({
      label: 'Lore',
      plural: 'Lore',
      icon: 'globe',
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
      'lore',
    ])
    expect(typeOptions('religion').at(-1)).toEqual({
      label: 'Religion',
      value: 'religion',
    })
    expect(typeOptions('character')).toHaveLength(8)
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

describe('rearranging documents', () => {
  const groups = groupDocuments(DOCS, ['keep.md'])
  const group = (label) => groups.find((g) => g.label === label)
  const drop = (dragged, label, before, favorites = ['keep.md']) =>
    documentDrop({
      documents: DOCS,
      favorites,
      dragged: DOCS.find((d) => d.path === dragged),
      group: group(label),
      before,
    })

  test('movePath puts a path before another, or last', () => {
    expect(movePath(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
    expect(movePath(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a'])
    expect(movePath(['a', 'b'], 'x', 'b')).toEqual(['a', 'x', 'b'])
  })

  test('inside its own type, a document moves before the row it is dropped on', () => {
    expect(drop('npcs/iga.md', 'Characters', 'brisa.md')).toEqual({
      order: [
        'npcs/iga.md',
        'brisa.md',
        'deities.md',
        'keep.md',
        'notes.md',
        'beasts.md',
      ],
    })
  })

  test("on its own type's header, it goes last; already last changes nothing", () => {
    expect(drop('brisa.md', 'Characters', null).order.at(-1)).toBe('brisa.md')
    expect(drop('beasts.md', 'Bestiary', null)).toBeNull()
    expect(drop('brisa.md', 'Characters', 'brisa.md')).toBeNull()
  })

  test('onto another type, it takes that type; Uncategorized is no type', () => {
    expect(drop('notes.md', 'Locations', 'keep.md')).toEqual({
      type: 'location',
    })
    expect(drop('keep.md', 'Uncategorized', null)).toEqual({ type: '' })
  })

  test('into Favorites, it becomes a favorite there, or moves among them', () => {
    expect(drop('brisa.md', 'Favorites', 'keep.md')).toEqual({
      favorites: ['brisa.md', 'keep.md'],
    })
    expect(drop('brisa.md', 'Favorites', null)).toEqual({
      favorites: ['keep.md', 'brisa.md'],
    })
    expect(
      drop('brisa.md', 'Favorites', 'keep.md', ['keep.md', 'brisa.md']),
    ).toEqual({ favorites: ['brisa.md', 'keep.md'] })
  })
})

describe('dragging in the documents list', () => {
  const row = (view, list, name) =>
    within(view.getByRole('list', { name: list })).getByRole('button', {
      name,
    })

  test('a row under the drag is outlined, then the drop saves the order', async () => {
    const { state, view } = browse()
    const iga = row(view, 'Characters', 'Iga')
    const brisa = row(view, 'Characters', 'Brisa')
    fireEvent.dragStart(iga)
    fireEvent.dragOver(brisa)
    await waitFor(() => expect(brisa.hasAttribute('data-drop-over')).toBe(true))
    expect(iga.hasAttribute('data-drop-over')).toBe(false)
    fireEvent.drop(brisa)
    await waitFor(() => expect(orderPuts).toHaveLength(1))
    expect(orderPuts[0].slice(0, 2)).toEqual(['npcs/iga.md', 'brisa.md'])
    await waitFor(() =>
      expect(
        within(view.getByRole('list', { name: 'Characters' }))
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Iga', 'Brisa']),
    )
    expect(state.documents.value[0].path).toBe('npcs/iga.md')
    expect(brisa.hasAttribute('data-drop-over')).toBe(false)
  })

  test("a drop on another type changes the document's type", async () => {
    listed = DOCS.map((d) =>
      d.path === 'notes.md' ? { ...d, type: 'location' } : d,
    )
    const { view } = browse()
    fireEvent.dragStart(row(view, 'Uncategorized', 'Notes'))
    const header = view.getByRole('button', { name: /Locations/ })
    fireEvent.dragOver(header)
    fireEvent.drop(header)
    await waitFor(() => expect(contentPuts).toHaveLength(1))
    expect(contentPuts[0]).toEqual({
      path: 'notes.md',
      text: '---\ntype: location\n---\n# Notes\n',
    })
    await waitFor(() =>
      within(view.getByRole('list', { name: 'Locations' })).getByText('Notes'),
    )
  })

  test('a drop into Favorites adds the favorite there', async () => {
    const { view } = browse(['keep.md'])
    fireEvent.dragStart(row(view, 'Characters', 'Brisa'))
    const keep = row(view, 'Favorites', 'Keep')
    fireEvent.dragOver(keep)
    fireEvent.drop(keep)
    await waitFor(() => expect(puts).toEqual([['brisa.md', 'keep.md']]))
  })

  test('other drags are not taken', () => {
    const { view } = browse()
    const brisa = row(view, 'Characters', 'Brisa')
    fireEvent.dragOver(brisa)
    expect(brisa.hasAttribute('data-drop-over')).toBe(false)
    fireEvent.drop(brisa)
    expect(orderPuts).toEqual([])
  })
})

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
    // The list scrolls inside its own area, which comes straight after.
    const area = box.nextElementSibling
    expect(area.hasAttribute('data-documents-scroll')).toBe(true)
    expect(area.firstElementChild).toBe(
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
    expect(action.label).toBe('Add to Favorites')
    await action.run()
    expect(puts).toEqual([['npcs/iga.md']])
    await waitFor(() =>
      within(view.getByRole('list', { name: 'Favorites' })).getByText('Iga'),
    )
    expect(
      links.getLinkActions(target).find((a) => a.id === 'favorite').label,
    ).toBe('Remove from Favorites')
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
      'lore',
      'ancestry',
      'deity',
    ])
  })
})
