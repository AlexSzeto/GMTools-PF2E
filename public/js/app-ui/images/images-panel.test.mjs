import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { createLinkActions } from '../workspace/link-actions.mjs'
import { filterLibrary, parseTags } from './image-library.mjs'
import { ImagesPanel } from './images-panel.mjs'

function library() {
  return [
    {
      path: 'location-old-mill.jpg',
      name: 'location-old-mill',
      label: 'Old Mill',
      subtype: 'location',
      tags: ['otari'],
    },
    {
      path: 'portrait-zekie.png',
      name: 'portrait-zekie',
      label: 'Zekie',
      subtype: 'portrait',
      tags: ['ally', 'otari'],
    },
    {
      path: 'maps/keep.png',
      name: 'keep',
      label: 'Keep',
      subtype: 'map',
      tags: [],
    },
  ]
}

let images
let requests

beforeEach(() => {
  images = library()
  requests = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      requests.push({ method: init.method ?? 'GET', url: u, init })
      if (u.pathname === '/api/campaign/images' && !init.method)
        return Response.json(images)
      if (u.pathname === '/api/campaign/images/details') {
        const path = u.searchParams.get('path')
        const body = JSON.parse(init.body)
        if (body.label === 'bad')
          return Response.json({ error: 'That label is bad.' }, { status: 400 })
        const entry = { ...images.find((i) => i.path === path), ...body }
        images = images.map((i) => (i.path === path ? entry : i))
        return Response.json(entry)
      }
      if (u.pathname === '/api/campaign/images' && init.method === 'POST') {
        const entry = {
          path: 'npc-borel.png',
          name: 'npc-borel',
          label: u.searchParams.get('label') ?? '',
          subtype: u.searchParams.get('subtype') ?? '',
          tags: (u.searchParams.get('tags') ?? '').split(',').filter(Boolean),
        }
        images = [...images, entry]
        return Response.json(entry, { status: 201 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Opens the dropdown labelled `label` and picks `option`. */
function pick(view, label, option) {
  fireEvent.click(view.getByLabelText(label))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

function shown(view) {
  return [...view.container.querySelectorAll('.grid button')].map((b) =>
    b.textContent.trim(),
  )
}

describe('library helpers', () => {
  test('tags are split on commas, trimmed, lower-cased and kept once', () => {
    expect(parseTags(' Ally, otari,,ALLY ')).toEqual(['ally', 'otari'])
  })

  test('the filter matches every word in labels, paths and tags', () => {
    expect(
      filterLibrary(library(), { text: 'otari ally' }).map((i) => i.label),
    ).toEqual(['Zekie'])
    expect(
      filterLibrary(library(), { text: 'maps' }).map((i) => i.label),
    ).toEqual(['Keep'])
    expect(
      filterLibrary(library(), { subtype: 'location' }).map((i) => i.label),
    ).toEqual(['Old Mill'])
  })
})

describe('Images panel', () => {
  test('filters by text and by subtype', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    expect(shown(view)).toEqual(['Old Mill', 'Zekie', 'Keep'])

    fireEvent.input(view.getByLabelText('Filter images'), {
      target: { value: 'otari' },
    })
    expect(shown(view)).toEqual(['Old Mill', 'Zekie'])

    pick(view, 'Subtype', 'Portrait')
    expect(shown(view)).toEqual(['Zekie'])
  })

  test('opens on the given image and saves its details', async () => {
    const chosen = []
    const view = render(
      html`<${ImagesPanel}
        path="portrait-zekie.png"
        onSelect=${(p) => chosen.push(p)}
      />`,
    )
    const form = await waitFor(() => {
      const el = view.container.querySelector('[data-image-details]')
      expect(el.dataset.imageDetails).toBe('portrait-zekie.png')
      return el
    })
    const label = form.querySelector('#images-edit-label')
    const tags = form.querySelector('#images-edit-tags')
    expect(label.value).toBe('Zekie')
    expect(tags.value).toBe('ally, otari')

    fireEvent.input(label, { target: { value: 'Zekie the Ally' } })
    fireEvent.input(tags, { target: { value: 'Ally, friend' } })
    fireEvent.click(view.container.querySelector('#images-edit-subtype'))
    fireEvent.click(
      within(document.querySelector('[data-select-popover]')).getByRole(
        'option',
        { name: 'Item' },
      ),
    )
    fireEvent.click(view.getByText('Save'))
    await view.findByText('Saved.')

    const put = requests.find((r) => r.method === 'PUT')
    expect(put.url.searchParams.get('path')).toBe('portrait-zekie.png')
    expect(JSON.parse(put.init.body)).toEqual({
      label: 'Zekie the Ally',
      subtype: 'item',
      tags: ['ally', 'friend'],
    })
    expect(shown(view)).toContain('Zekie the Ally')
    fireEvent.click(view.getByText('Keep').closest('button'))
    expect(chosen).toEqual(['maps/keep.png'])
  })

  test('shows the error when saving fails', async () => {
    const view = render(html`<${ImagesPanel} path="maps/keep.png" />`)
    const form = await waitFor(() => {
      const el = view.container.querySelector('[data-image-details]')
      expect(el).not.toBe(null)
      return el
    })
    fireEvent.input(form.querySelector('#images-edit-label'), {
      target: { value: 'bad' },
    })
    fireEvent.click(view.getByText('Save'))
    expect((await view.findByRole('alert')).textContent).toBe(
      'That label is bad.',
    )
  })

  test('lists the image actions except editing', async () => {
    const links = createLinkActions()
    const shownTo = []
    links.registerLinkAction('image', {
      id: 'edit-details',
      label: 'Edit details',
      icon: 'edit',
      run: () => {},
    })
    links.registerLinkAction('image', {
      id: 'show-left',
      label: 'Show on the left',
      icon: 'user',
      run: (target) => shownTo.push(target.path),
    })
    const view = render(
      html`<${ImagesPanel} links=${links} path="portrait-zekie.png" />`,
    )
    fireEvent.click(await view.findByText('Show on the left'))
    expect(shownTo).toEqual(['portrait-zekie.png'])
    expect(view.queryByText('Edit details')).toBe(null)
  })

  test('uploads a file with details guessed from its name', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    fireEvent.click(view.getByText('Upload'))
    const file = new File(['png'], 'npc-borel.png', { type: 'image/png' })
    const input = view.container.querySelector('[data-upload-file]')
    Object.defineProperty(input, 'files', { value: [file] })
    fireEvent.change(input)

    const label = await waitFor(() =>
      view.container.querySelector('#images-upload-label'),
    )
    expect(label.value).toBe('Npc Borel')
    expect(
      view.container.querySelector('#images-upload-subtype').textContent,
    ).toContain('Portrait')

    fireEvent.input(label, { target: { value: 'Borel' } })
    fireEvent.input(view.container.querySelector('#images-upload-tags'), {
      target: { value: 'otari' },
    })
    fireEvent.click(view.getByText('Upload npc-borel.png'))

    await waitFor(() =>
      expect(
        view.container.querySelector('[data-image-details]')?.dataset
          .imageDetails,
      ).toBe('npc-borel.png'),
    )
    const post = requests.find((r) => r.method === 'POST')
    expect(post.url.searchParams.get('name')).toBe('npc-borel.png')
    expect(post.url.searchParams.get('label')).toBe('Borel')
    expect(post.url.searchParams.get('subtype')).toBe('portrait')
    expect(post.url.searchParams.get('tags')).toBe('otari')
    expect(post.init.headers['Content-Type']).toBe('image/png')
    expect(shown(view)).toContain('Borel')
  })
})
