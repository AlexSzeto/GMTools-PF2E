import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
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

/** The paths in the music list, not the brews. */
function rows(view) {
  return [
    ...view.container.querySelectorAll('ul[aria-label="Music"] [data-track]'),
  ].map((row) => row.dataset.track)
}

async function open(links = createLinkActions()) {
  const view = render(html`<${SoundPanel} links=${links} player=${player} />`)
  await view.findByText('Market Day')
  return view
}

describe('sound library helpers', () => {
  test('the filter matches every word and the type', () => {
    expect(filterTracks(library(), { text: 'otari market' })).toHaveLength(1)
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
    expect(entry.label).toBe('Sound')
    entry.onClick()
    entry.onClick()
    const floating = state.floating.value.filter(
      (p) => p.target.kind === 'sound',
    )
    expect(floating).toHaveLength(1)
    expect(floating[0].title).toBe('Sound')
    expect(state.columns.value.some((c) => c.target.kind === 'sound')).toBe(
      false,
    )

    player.play({ path: 'market-day.mp3', label: 'Market Day' })
    state.dockFloating(floating[0].id)
    expect(state.floating.value).toHaveLength(0)
    const docked = state.columns.value.filter((c) => c.target.kind === 'sound')
    expect(docked).toHaveLength(1)
    expect(docked[0].title).toBe('Sound')
    expect(player.state.value.music.label).toBe('Market Day')

    // Opening it again focuses the docked panel instead of floating a second.
    entry.onClick()
    expect(state.floating.value).toHaveLength(0)
  })

  test('lists the music, not the ambiences, and filters by text and type', async () => {
    const view = await open()
    expect(rows(view)).toEqual(['bgm-engarde-or-die.mp3', 'market-day.mp3'])
    expect(view.getByText('Combat · duel')).toBeTruthy()
    fireEvent.input(view.getByLabelText('Filter music'), {
      target: { value: 'otari' },
    })
    expect(rows(view)).toEqual(['market-day.mp3'])
    fireEvent.input(view.getByLabelText('Filter music'), {
      target: { value: '' },
    })
    pick(view, 'Type', 'Combat')
    expect(rows(view)).toEqual(['bgm-engarde-or-die.mp3'])
    fireEvent.input(view.getByLabelText('Filter music'), {
      target: { value: 'otari' },
    })
    expect(view.getByText('No track matches.')).toBeTruthy()
  })

  test('choosing a track plays it, Now playing shows it, and Stop stops', async () => {
    const view = await open()
    const label = () =>
      view.container.querySelector('[data-now-playing-label="music"]')
        .textContent
    expect(label()).toBe('Nothing playing')
    fireEvent.click(view.getByText('Market Day'))
    await waitFor(() => expect(label()).toBe('Market Day'))
    const row = view.container.querySelector('[data-track="market-day.mp3"]')
    expect(row.getAttribute('aria-current')).toBe('true')
    expect(row.textContent).toContain('playing · Town · otari')
    fireEvent.click(
      within(
        view.container.querySelector('[data-now-playing="music"]'),
      ).getByText('Stop'),
    )
    await waitFor(() => expect(label()).toBe('Nothing playing'))
    expect(player.state.value.music).toBe(null)
  })

  test('the Brews section lists brews, filters by text, and plays on the brew channel', async () => {
    const view = await open()
    const brews = view.container.querySelector('[data-brews]')
    expect(
      [...brews.querySelectorAll('[data-track]')].map((r) => r.dataset.track),
    ).toEqual(['rain.ogg'])
    // Brews are not in the music list.
    expect(rows(view)).not.toContain('rain.ogg')
    const brewLabel = () =>
      view.container.querySelector('[data-now-playing-label="brew"]')
        .textContent
    expect(brewLabel()).toBe('No brew')
    fireEvent.click(view.getByText('Market Day'))
    fireEvent.click(within(brews).getByText('Rain'))
    await waitFor(() => expect(brewLabel()).toBe('Rain'))
    expect(player.state.value.music.label).toBe('Market Day')
    expect(
      brews.querySelector('[data-track="rain.ogg"]').textContent,
    ).toContain('playing')

    // Stop beside the brew stops only the brew.
    const brewLine = view.container.querySelector('[data-now-playing="brew"]')
    fireEvent.click(within(brewLine).getByText('Stop'))
    await waitFor(() => expect(brewLabel()).toBe('No brew'))
    expect(player.state.value.music.label).toBe('Market Day')

    fireEvent.input(view.getByLabelText('Filter music'), {
      target: { value: 'market' },
    })
    expect(within(brews).getByText('No brew matches.')).toBeTruthy()
  })

  test('making a music track a brew in its details moves it to Brews', async () => {
    const view = await open()
    view.rerender(
      html`<${SoundPanel}
        links=${createLinkActions()}
        player=${player}
        path="market-day.mp3"
      />`,
    )
    await waitFor(() =>
      expect(document.getElementById('sound-edit-type')).toBeTruthy(),
    )
    pick(view, 'Kind', 'Brew')
    await waitFor(() => {
      const brews = view.container.querySelector('[data-brews]')
      expect(
        [...brews.querySelectorAll('[data-track]')].map((r) => r.dataset.track),
      ).toEqual(['market-day.mp3', 'rain.ogg'])
    })
    const put = requests.find((r) => r.method === 'PUT')
    expect(JSON.parse(put.init.body)).toMatchObject({
      kind: 'ambience',
      type: '',
    })
    expect(rows(view)).not.toContain('market-day.mp3')
    // A brew has no music type.
    expect(document.getElementById('sound-edit-type')).toBe(null)
  })

  test('the duck switch and the volume slider reach the player', async () => {
    const view = await open()
    fireEvent.click(document.getElementById('sound-duck'))
    expect(player.state.value.ducked).toBe(true)
    const [music, brew] = view.container.querySelectorAll('input[type="range"]')
    fireEvent.input(music, { target: { value: '40' } })
    expect(player.state.value.volume.music).toBeCloseTo(0.4)
    fireEvent.input(brew, { target: { value: '25' } })
    expect(player.state.value.volume.brew).toBeCloseTo(0.25)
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
      'Play',
      'Stop music',
      'Edit details',
    ])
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
        player=${player}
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

  test('the details modal plays its track', async () => {
    const view = await open()
    view.rerender(
      html`<${SoundPanel}
        links=${createLinkActions()}
        player=${player}
        path="bgm-engarde-or-die.mp3"
      />`,
    )
    const dialog = await view.findByRole('dialog')
    fireEvent.click(within(dialog).getByText('Play'))
    expect(player.state.value.music).toEqual({
      path: 'bgm-engarde-or-die.mp3',
      label: 'En Garde or Die',
    })
  })
})
