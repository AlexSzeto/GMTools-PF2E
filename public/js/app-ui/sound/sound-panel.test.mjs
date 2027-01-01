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
import { expectTooltip } from '../../app-ui/expect-tooltip.test-helper.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { createLinkActions } from '../workspace/link-actions.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'
import { soundFor } from './index.mjs'
import { filterTracks } from './sound-library.mjs'
import { SoundPanel } from './sound-panel.mjs'
import { createSoundPlayer } from './sound-player.mjs'

function library() {
  return [
    {
      path: 'bgm-engarde-or-die.mp3',
      name: 'bgm-engarde-or-die',
      label: 'En Garde or Die',
      kind: 'music',
      type: 'combat',
      tags: ['duel'],
    },
    {
      path: 'market-day.mp3',
      name: 'market-day',
      label: 'Market Day',
      kind: 'music',
      type: 'town',
      tags: ['otari'],
    },
    {
      path: 'rain.ogg',
      name: 'rain',
      label: 'Rain',
      kind: 'ambience',
      type: '',
      tags: [],
    },
  ]
}

function fakeAudio() {
  return {
    volume: 1,
    loop: false,
    src: '',
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
  }
}

let player
let tracks
let requests

beforeEach(() => {
  player = createSoundPlayer({
    createAudio: fakeAudio,
    fadeMs: 0,
    storage: null,
  })
  tracks = library()
  requests = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      requests.push({ method: init.method ?? 'GET', url: u, init })
      if (u.pathname === '/api/campaign/audio' && !init.method)
        return Response.json(tracks)
      if (u.pathname === '/api/campaign/session/favorites')
        return Response.json(JSON.parse(init.body))
      if (u.pathname === '/api/campaign/audio' && init.method === 'DELETE') {
        const path = u.searchParams.get('path')
        tracks = tracks.filter((t) => t.path !== path)
        return Response.json({ path, movedTo: `deleted/audio/${path}` })
      }
      if (u.pathname === '/api/campaign/audio/details') {
        const path = u.searchParams.get('path')
        const entry = {
          ...tracks.find((t) => t.path === path),
          ...JSON.parse(init.body),
        }
        if (entry.kind === 'ambience') entry.type = ''
        tracks = tracks.map((t) => (t.path === path ? entry : t))
        return Response.json(entry)
      }
      if (u.pathname === '/api/campaign/audio' && init.method === 'POST') {
        const entry = {
          path: 'night-watch.mp3',
          name: 'night-watch',
          label: u.searchParams.get('label') ?? '',
          kind: 'music',
          type: u.searchParams.get('type') ?? '',
          tags: [],
        }
        tracks = [...tracks, entry]
        return Response.json(entry, { status: 201 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

/** Opens the dropdown labelled `label` and picks `option`. */
function pick(view, label, option) {
  fireEvent.click(view.getByLabelText(label))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

/** The paths in the grid, in order. */
function rows(view) {
  return [
    ...view.container.querySelectorAll('ul[aria-label="Audio"] [data-track]'),
  ].map((row) => row.dataset.track)
}

async function open(links = createLinkActions(), props = {}) {
  const view = render(html`<${SoundPanel} links=${links} ...${props} />`, {
    wrapper: TooltipProvider,
  })
  await view.findByText('Market Day')
  return view
}

describe('sound library helpers', () => {
  test('tracks sort by favorite, then type, then category, then name', () => {
    const tracks = [
      { path: 'rain.ogg', label: 'Rain', kind: 'ambience', type: '' },
      { path: 'b.mp3', label: 'Bridge', kind: 'music', type: 'combat' },
      { path: 'a.mp3', label: 'Ambush', kind: 'music', type: 'combat' },
      { path: 'w.mp3', label: 'Wander', kind: 'music', type: 'exploration' },
      { path: 'n.mp3', label: 'Nameless', kind: 'music', type: '' },
      { path: 'f.ogg', label: 'Fire', kind: 'ambience', type: '' },
    ]
    expect(filterTracks(tracks).map((t) => t.label)).toEqual([
      'Wander',
      'Ambush',
      'Bridge',
      'Nameless',
      'Fire',
      'Rain',
    ])
    expect(
      filterTracks(tracks, { favorites: ['audio/rain.ogg'] }).map(
        (t) => t.label,
      )[0],
    ).toBe('Rain')
  })

  test('the filter matches every word and the type', () => {
    expect(filterTracks(library(), { text: 'otari market' })).toHaveLength(1)
    // Type and category words: music, ambience, combat.
    const labels = (text) =>
      filterTracks(library(), { text }).map((t) => t.label)
    expect(labels('ambience')).toEqual(['Rain'])
    expect(labels('music combat')).toEqual(['En Garde or Die'])
    expect(
      filterTracks(library(), { favorites: ['audio/rain.ogg'] }).map(
        (t) => t.label,
      ),
    ).toEqual(['Rain', 'En Garde or Die', 'Market Day'])
    expect(
      filterTracks(library(), { type: 'combat' }).map((t) => t.label),
    ).toEqual(['En Garde or Die'])
    expect(filterTracks(library(), { text: 'nothing' })).toEqual([])
  })
})

describe('Sound column', () => {
  test('the menu entry opens one floating Sound panel, which docks and keeps playing', () => {
    const state = createWorkspaceState()
    soundFor({ state, links: createLinkActions(), player })
    const entry = state.menuEntries.value.find((e) => e.id === 'sound')
    expect(entry.label).toBe('Audio')
    entry.onClick()
    entry.onClick()
    const floating = state.floating.value.filter(
      (p) => p.target.kind === 'sound',
    )
    expect(floating).toHaveLength(1)
    expect(floating[0].title).toBe('Audio')
    expect(state.columns.value.some((c) => c.target.kind === 'sound')).toBe(
      false,
    )

    player.play({ path: 'market-day.mp3', label: 'Market Day' })
    state.dockFloating(floating[0].id)
    expect(state.floating.value).toHaveLength(0)
    const docked = state.columns.value.filter((c) => c.target.kind === 'sound')
    expect(docked).toHaveLength(1)
    expect(docked[0].title).toBe('Audio')
    expect(player.state.value.channels['1'].label).toBe('Market Day')

    // Opening it again focuses the docked panel instead of floating a second.
    entry.onClick()
    expect(state.floating.value).toHaveLength(0)
  })

  test('one grid of every track, filtered by one Filter line', async () => {
    const view = await open()
    expect(rows(view)).toEqual([
      'bgm-engarde-or-die.mp3',
      'market-day.mp3',
      'rain.ogg',
    ])
    // Each track's preview shows its type and category.
    const duel = view.container.querySelector(
      '[data-track="bgm-engarde-or-die.mp3"]',
    )
    expect(duel.textContent).toContain('Music')
    expect(duel.textContent).toContain('Combat')
    fireEvent.input(view.getByLabelText('Filter'), {
      target: { value: 'ambience' },
    })
    expect(rows(view)).toEqual(['rain.ogg'])
    fireEvent.input(view.getByLabelText('Filter'), {
      target: { value: 'town otari' },
    })
    expect(rows(view)).toEqual(['market-day.mp3'])
    // The name sits above the preview.
    expect(duel.firstElementChild.classList.contains('pick')).toBe(true)
    // The name is left-aligned (read from goober's sheet: happy-dom does not
    // compute this panel's grid rules).
    // Every goober style element: a rule made when a module loads can sit in
    // one of its own.
    const sheet = [...document.querySelectorAll('style#_goober')]
      .map((el) => el.textContent)
      .join('')
    const panel = view.container.querySelector('[data-sound-panel]')
    const scope = [...panel.classList].find((c) =>
      sheet.includes(`.${c} .grid .pick{`),
    )
    const rule = sheet.split(`.${scope} .grid .pick{`)[1].split('}')[0]
    expect(rule).toContain('text-align:left')
    // One line, ending in an ellipsis, with the full name as its tooltip.
    expect(rule).toContain('white-space:nowrap')
    expect(rule).toContain('text-overflow:ellipsis')
    await expectTooltip(
      duel.firstElementChild,
      duel.firstElementChild.textContent.trim(),
    )
    expect(duel.firstElementChild.nextElementSibling.textContent).toContain(
      'Music',
    )
    // No live controls here: they are in the Mixer.
    expect(document.getElementById('sound-duck')).toBe(null)
  })

  test('a track drags as an audio link, but not from its controls', async () => {
    const view = await open()
    const tile = view.container.querySelector('[data-track="rain.ogg"]')
    expect(tile.getAttribute('draggable')).toBe('true')
    const data = new Map()
    const dragStart = (from) => {
      const event = new Event('dragstart', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', {
        value: {
          setData: (type, value) => data.set(type, value),
          effectAllowed: 'none',
        },
      })
      from.dispatchEvent(event)
      return event
    }
    dragStart(tile.querySelector('.pick'))
    expect(JSON.parse(data.get('application/x-gmtools-audio')).path).toBe(
      'rain.ogg',
    )
    expect(data.get('text/plain')).toMatch(/^\[.+\]\(audio:rain\.ogg\)$/)
    data.clear()
    expect(
      dragStart(tile.querySelector('[data-preview-play]')).defaultPrevented,
    ).toBe(true)
    expect(data.size).toBe(0)
  })

  test('clicking a track opens its properties, not playback', async () => {
    const view = await open(createLinkActions(), { player })
    fireEvent.click(view.getByText('Market Day'))
    await waitFor(() =>
      expect(
        document.querySelector('[data-track-details]')?.dataset.trackDetails,
      ).toBe('market-day.mp3'),
    )
    expect(player.state.value.channels['1']).toBe(null)
  })

  test('with onPick, clicking a track picks it', async () => {
    const picked = vi.fn()
    const view = await open(createLinkActions(), { onPick: picked })
    fireEvent.click(view.getByText('Rain'))
    expect(picked).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'rain.ogg' }),
    )
    expect(document.querySelector('[data-track-details]')).toBe(null)
    expect(view.queryByRole('button', { name: 'audio library actions' })).toBe(
      null,
    )
  })

  test('the menu holds Upload and Generate', async () => {
    const generate = vi.fn()
    const view = await open(createLinkActions(), { onGenerate: generate })
    fireEvent.click(view.getByRole('button', { name: 'audio library actions' }))
    expect(contextMenu.value.items.map((item) => item.label)).toEqual([
      'Upload',
      'Generate',
    ])
    contextMenu.value.items[1].run()
    expect(generate).toHaveBeenCalled()
  })

  test('the heart makes a track a favorite, and favorites sort first', async () => {
    const state = createWorkspaceState()
    const view = await open(createLinkActions(), { state })
    fireEvent.click(view.getByRole('button', { name: 'Favorite Rain' }))
    expect(state.favorites.value).toEqual(['audio/rain.ogg'])
    await waitFor(() => expect(rows(view)[0]).toBe('rain.ogg'))
    expect(document.querySelector('[data-track-details]')).toBe(null)
  })

  test('Type and Category: making a music track ambience drops its category', async () => {
    const view = await open()
    view.rerender(
      html`<${SoundPanel}
        links=${createLinkActions()}
        path="market-day.mp3"
      />`,
    )
    await waitFor(() =>
      expect(document.getElementById('sound-edit-type')).toBeTruthy(),
    )
    expect(view.getByLabelText('Name').value).toBe('Market Day')
    expect(view.getByLabelText('Category')).toBeTruthy()
    pick(view, 'Type', 'Ambience')
    await waitFor(() => {
      const put = requests.find((r) => r.method === 'PUT')
      expect(JSON.parse(put.init.body)).toMatchObject({
        kind: 'ambience',
        type: '',
      })
    })
    // Ambience has no category.
    expect(document.getElementById('sound-edit-type')).toBe(null)
  })

  test('Delete asks first, then takes the track out of the list for good', async () => {
    const view = await open()
    view.rerender(
      html`<${SoundPanel} links=${createLinkActions()} path="rain.ogg" />`,
    )
    const dialog = await view.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /Delete$/ }))
    await waitFor(() =>
      expect(document.body.textContent).toMatch(/deleted\/audio folder/),
    )
    const deletes = within(document.body).getAllByRole('button', {
      name: /Delete$/,
    })
    fireEvent.click(deletes[deletes.length - 1])
    await waitFor(() =>
      expect(document.querySelector('[data-track-details]')).toBe(null),
    )
    const del = requests.find((r) => r.method === 'DELETE')
    expect(del.url.pathname).toBe('/api/campaign/audio')
    expect(del.url.searchParams.get('path')).toBe('rain.ogg')
    await waitFor(() =>
      expect(rows(view)).toEqual(['bgm-engarde-or-die.mp3', 'market-day.mp3']),
    )
    // A new filter does not bring it back.
    fireEvent.input(view.getByLabelText('Filter'), {
      target: { value: 'rain' },
    })
    expect(rows(view)).toEqual([])
    fireEvent.input(view.getByLabelText('Filter'), { target: { value: '' } })
    expect(rows(view)).toEqual(['bgm-engarde-or-die.mp3', 'market-day.mp3'])
  })

  test('right-clicking a track lists its link actions', async () => {
    const links = createLinkActions()
    soundFor({
      state: createWorkspaceState(),
      links,
      player,
    })
    const view = await open(links)
    fireEvent.contextMenu(view.getByText('En Garde or Die'))
    expect(contextMenu.value.items.map((i) => i.label)).toEqual([
      'Play in Channel 1',
      'Play in Channel 2',
      'Play in Channel 3',
      'Edit Details',
      'Delete',
    ])
    expect(contextMenu.value.items.at(-1).dividerBefore).toBe(true)
  })

  test("a track's right-click Delete asks first, then takes it out of the list", async () => {
    const view = await open()
    fireEvent.contextMenu(view.getByText('En Garde or Die'))
    contextMenu.value.items.find((i) => i.id === 'delete').run()
    const confirm = await waitFor(() => {
      expect(document.body.textContent).toMatch(/deleted\/audio folder/)
      return within(document.body)
        .getAllByRole('button', { name: /Delete$/ })
        .at(-1)
    })
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(rows(view)).toEqual(['market-day.mp3', 'rain.ogg']),
    )
    const del = requests.find((r) => r.method === 'DELETE')
    expect(del.url.searchParams.get('path')).toBe('bgm-engarde-or-die.mp3')
  })

  test('upload sends the file and opens the new track’s details', async () => {
    const view = await open()
    const file = new File(['mp3'], 'Night Watch.mp3', { type: 'audio/mpeg' })
    const input = view.container.querySelector('[data-upload-file]')
    Object.defineProperty(input, 'files', { value: [file] })
    fireEvent.change(input)
    const form = await waitFor(() => {
      const el = document.querySelector('[data-track-details]')
      expect(el.dataset.trackDetails).toBe('night-watch.mp3')
      return el
    })
    const post = requests.find((r) => r.method === 'POST')
    expect(post.url.pathname).toBe('/api/campaign/audio')
    expect(post.url.searchParams.get('name')).toBe('Night Watch.mp3')
    expect(post.url.searchParams.get('label')).toBe('Night Watch')
    expect(post.init.headers['Content-Type']).toBe('audio/mpeg')
    expect(post.init.body).toBe(file)
    expect(form.querySelector('#sound-edit-label').value).toBe('Night Watch')
    expect(rows(view)).toContain('night-watch.mp3')
  })

  test('editing the label saves it and the row updates', async () => {
    const view = await open()
    const selected = []
    view.rerender(
      html`<${SoundPanel}
        links=${createLinkActions()}
        path="market-day.mp3"
        onSelect=${(p) => selected.push(p)}
      />`,
    )
    const label = await waitFor(() => {
      const el = document.getElementById('sound-edit-label')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(label, { target: { value: 'Market Morning' } })
    fireEvent.focusOut(label)
    await waitFor(() =>
      expect(
        view.container.querySelector('[data-track="market-day.mp3"]')
          .textContent,
      ).toContain('Market Morning'),
    )
    const put = requests.find((r) => r.method === 'PUT')
    expect(put.url.searchParams.get('path')).toBe('market-day.mp3')
    expect(JSON.parse(put.init.body)).toEqual({
      label: 'Market Morning',
      kind: 'music',
      type: 'town',
      tags: ['otari'],
    })
    expect(document.querySelector('[role="status"]').textContent).toBe('Saved.')
  })
})

describe('the results scroll, the filter stays', () => {
  test('only the grid scrolls; the filter is outside it', async () => {
    await open()
    const scroll = document.querySelectorAll('[data-results-scroll]')
    expect(scroll).toHaveLength(1)
    expect(scroll[0].getAttribute('aria-label')).toBe('Audio')
    expect(
      scroll[0].contains(document.querySelector('#sound-panel-filter')),
    ).toBe(false)
    expect(document.querySelector('#sound-panel-filter')).toBeTruthy()
  })

  test('the list keeps a 4px gap before the scroll bar', async () => {
    await open()
    const list = getComputedStyle(
      document.querySelector('[data-results-scroll]'),
    )
    expect(list.paddingRight).toBe('4px')
    expect(list.paddingLeft).toBe('0px')
  })
})
