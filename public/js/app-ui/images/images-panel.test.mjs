import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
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
import {
  announceLibraryChange,
  filterLibrary,
  parseTags,
} from './image-library.mjs'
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
      if (u.pathname === '/api/campaign/session/favorites')
        return Response.json(JSON.parse(init.body))
      if (u.pathname === '/api/campaign/images' && init.method === 'DELETE') {
        // The server moves the file away, so the image leaves the list.
        const path = u.searchParams.get('path')
        images = images.filter((i) => i.path !== path)
        return Response.json({ path, movedTo: `deleted/images/${path}` })
      }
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
  contextMenu.value = null
  vi.unstubAllGlobals()
})

function shown(view) {
  return [...view.container.querySelectorAll('.grid .pick')].map((b) =>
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

  test('a word naming a category keeps that category; the rest search', () => {
    const labels = (text) =>
      filterLibrary(library(), { text }).map((i) => i.label)
    expect(labels('portrait')).toEqual(['Zekie'])
    expect(labels('Location otari')).toEqual(['Old Mill'])
    expect(labels('map otari')).toEqual([])
  })

  test('favorites come first, each half in library order', () => {
    expect(
      filterLibrary(library(), { favorites: ['images/maps/keep.png'] }).map(
        (i) => i.label,
      ),
    ).toEqual(['Keep', 'Old Mill', 'Zekie'])
  })
})

describe('Images panel', () => {
  test('the list keeps a 4px gap before the scroll bar', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    const list = getComputedStyle(
      document.querySelector('[data-results-scroll]'),
    )
    expect(list.paddingRight).toBe('4px')
    expect(list.paddingLeft).toBe('0px')
  })

  test('one Filter line takes words and category words', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    expect(shown(view)).toEqual(['Old Mill', 'Zekie', 'Keep'])

    const filter = view.getByLabelText('Filter')
    fireEvent.input(filter, { target: { value: 'otari' } })
    expect(shown(view)).toEqual(['Old Mill', 'Zekie'])

    fireEvent.input(filter, { target: { value: 'portrait otari' } })
    expect(shown(view)).toEqual(['Zekie'])
    // No category dropdown beside it.
    expect(view.queryByLabelText('Subtype')).toBe(null)
  })

  test('the menu holds Upload and Generate', async () => {
    const generate = vi.fn()
    const view = render(html`<${ImagesPanel} onGenerate=${generate} />`)
    await view.findByText('Zekie')
    fireEvent.click(view.getByRole('button', { name: 'image library actions' }))
    expect(contextMenu.value.items.map((item) => item.label)).toEqual([
      'Upload',
      'Generate',
    ])
    contextMenu.value.items[1].run()
    expect(generate).toHaveBeenCalled()
  })

  test('the heart makes an image a favorite, and favorites sort first', async () => {
    const state = createWorkspaceState()
    const view = render(html`<${ImagesPanel} state=${state} />`)
    await view.findByText('Zekie')
    const heart = view.getByRole('button', { name: 'Favorite Keep' })
    expect(heart.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(heart)
    expect(state.favorites.value).toEqual(['images/maps/keep.png'])
    await waitFor(() =>
      expect(shown(view)).toEqual(['Keep', 'Old Mill', 'Zekie']),
    )
    expect(
      view
        .getByRole('button', { name: 'Favorite Keep' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    // The heart does not open the image's properties.
    expect(document.querySelector('[data-image-details]')).toBe(null)
  })

  test('each thumbnail shows its name above the picture', async () => {
    const view = render(html`<${ImagesPanel} />`, { wrapper: TooltipProvider })
    await view.findByText('Zekie')
    const pick = view.getByText('Zekie').closest('button')
    const [first, second] = pick.children
    expect(first.textContent).toBe('Zekie')
    await expectTooltip(first, 'Zekie')
    expect(getComputedStyle(first).textAlign).toBe('left')
    expect(second.tagName).toBe('IMG')
  })

  test('with onPick, clicking an image picks it instead of opening it', async () => {
    const picked = vi.fn()
    const view = render(html`<${ImagesPanel} onPick=${picked} />`)
    await view.findByText('Zekie')
    fireEvent.click(view.getByText('Zekie').closest('button'))
    expect(picked).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'portrait-zekie.png' }),
    )
    expect(document.querySelector('[data-image-details]')).toBe(null)
  })

  test('Delete asks first, then takes the image out of the grid for good', async () => {
    const view = render(html`<${ImagesPanel} path="portrait-zekie.png" />`)
    await waitFor(() =>
      expect(document.querySelector('[data-image-details]')).toBeTruthy(),
    )
    expect(shown(view)).toContain('Zekie')
    const details = document
      .querySelector('[data-image-details]')
      .closest('[role="dialog"]')
    fireEvent.click(within(details).getByRole('button', { name: /Delete$/ }))
    // The confirmation says where the file goes, and has its own Delete.
    await waitFor(() =>
      expect(document.body.textContent).toMatch(/deleted\/images folder/),
    )
    const deletes = within(document.body).getAllByRole('button', {
      name: /Delete$/,
    })
    expect(deletes).toHaveLength(2)
    fireEvent.click(deletes[1])
    await waitFor(() =>
      expect(document.querySelector('[data-image-details]')).toBe(null),
    )
    const removed = requests.find((r) => r.method === 'DELETE')
    expect(removed.url.pathname).toBe('/api/campaign/images')
    expect(removed.url.searchParams.get('path')).toBe('portrait-zekie.png')
    // Gone from the grid at once, and a new filter does not bring it back.
    await waitFor(() => expect(shown(view)).not.toContain('Zekie'))
    fireEvent.input(view.getByLabelText('Filter'), { target: { value: 'z' } })
    fireEvent.input(view.getByLabelText('Filter'), { target: { value: '' } })
    await waitFor(() => expect(shown(view).length).toBeGreaterThan(0))
    expect(shown(view)).not.toContain('Zekie')
  })

  test('loads the library again when an image arrives from elsewhere', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    fireEvent.input(view.getByLabelText('Filter'), {
      target: { value: 'otari' },
    })
    images = [
      ...images,
      {
        path: 'tower.png',
        name: 'tower',
        label: 'Misty Tower',
        subtype: '',
        tags: [],
      },
      {
        path: 'otari-gate.png',
        name: 'otari-gate',
        label: 'Otari Gate',
        subtype: 'location',
        tags: [],
      },
    ]
    act(() => announceLibraryChange())
    // The filter still applies: the gate shows, the tower does not.
    await waitFor(() => expect(shown(view)).toContain('Otari Gate'))
    expect(shown(view)).not.toContain('Misty Tower')
  })

  test('the details fields share one width and the picture is cropped', async () => {
    render(html`<${ImagesPanel} path="portrait-zekie.png" />`)
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el).toBeTruthy()
      return el
    })
    expect(getComputedStyle(form.querySelector('img')).objectFit).toBe('cover')
    // No pills in the editor: the tags are only in their field.
    expect(form.querySelectorAll('[class*="pill"]')).toHaveLength(0)
  })

  test('opens the given image in a modal that saves each change as it is made', async () => {
    const chosen = []
    const view = render(
      html`<${ImagesPanel}
        path="portrait-zekie.png"
        onSelect=${(p) => chosen.push(p)}
      />`,
    )
    const form = await waitFor(() => {
      const el = document.querySelector('[role="dialog"] [data-image-details]')
      expect(el.dataset.imageDetails).toBe('portrait-zekie.png')
      return el
    })
    expect(view.queryByText('Save')).toBe(null)
    expect(form.textContent).not.toContain('portrait-zekie.png')
    const label = form.querySelector('#images-edit-label')
    const tags = form.querySelector('#images-edit-tags')
    expect(label.value).toBe('Zekie')
    expect(tags.value).toBe('ally, otari')
    const puts = () =>
      requests
        .filter((r) => r.method === 'PUT')
        .map((r) => JSON.parse(r.init.body))

    // Typing alone saves nothing; leaving the field does.
    fireEvent.input(label, { target: { value: 'Zekie the Ally' } })
    expect(puts()).toEqual([])
    fireEvent.focusOut(label)
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0]).toEqual({
      label: 'Zekie the Ally',
      subtype: 'portrait',
      tags: ['ally', 'otari'],
    })
    await within(form).findByText('Saved.')
    expect(shown(view)).toContain('Zekie the Ally')

    // A subtype saves when picked.
    fireEvent.click(form.querySelector('#images-edit-subtype'))
    fireEvent.click(
      within(document.querySelector('[data-select-popover]')).getByRole(
        'option',
        { name: 'Item' },
      ),
    )
    await waitFor(() => expect(puts()).toHaveLength(2))
    expect(puts()[1].subtype).toBe('item')

    // Leaving a field without a change saves nothing.
    fireEvent.focusOut(label)
    fireEvent.input(tags, { target: { value: 'Ally, friend' } })
    fireEvent.focusOut(tags)
    await waitFor(() => expect(puts()).toHaveLength(3))
    expect(puts()[2]).toEqual({
      label: 'Zekie the Ally',
      subtype: 'item',
      tags: ['ally', 'friend'],
    })

    // Escape closes the modal.
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(document.querySelector('[data-image-details]')).toBe(null),
    )
    expect(chosen).toEqual([null])
  })

  test('closing the modal saves a change still being typed', async () => {
    render(html`<${ImagesPanel} path="maps/keep.png" />`)
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el).not.toBe(null)
      return el
    })
    fireEvent.input(form.querySelector('#images-edit-label'), {
      target: { value: 'Old Keep' },
    })
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(1),
    )
  })

  test('shows the error when saving fails', async () => {
    render(html`<${ImagesPanel} path="maps/keep.png" />`)
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el).not.toBe(null)
      return el
    })
    const label = form.querySelector('#images-edit-label')
    fireEvent.input(label, { target: { value: 'bad' } })
    fireEvent.focusOut(label)
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'That label is bad.',
    )
  })

  test('clicking the picture in the modal views it full size', async () => {
    const links = createLinkActions()
    const viewed = []
    links.registerLinkAction('image', {
      id: 'view',
      label: 'View Full Size',
      icon: 'image',
      run: (target) => viewed.push(target.path),
    })
    render(html`<${ImagesPanel} links=${links} path="portrait-zekie.png" />`)
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el).not.toBe(null)
      return el
    })
    const picture = form.querySelector('img')
    expect(picture.classList.contains('viewable')).toBe(true)
    fireEvent.click(picture)
    expect(viewed).toEqual(['portrait-zekie.png'])
  })

  test('without a View Full Size action the picture does nothing on click', async () => {
    const links = createLinkActions()
    render(html`<${ImagesPanel} links=${links} path="portrait-zekie.png" />`)
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el).not.toBe(null)
      return el
    })
    const picture = form.querySelector('img')
    expect(picture.classList.contains('viewable')).toBe(false)
    fireEvent.click(picture)
    expect(document.querySelector('[data-image-details]')).not.toBe(null)
  })

  test('a right-click lists the image actions, on a thumbnail and in the modal', async () => {
    const links = createLinkActions()
    const shownTo = []
    links.registerLinkAction('image', {
      id: 'edit-details',
      label: 'Edit Details',
      icon: 'edit',
      run: () => {},
    })
    links.registerLinkAction('image', {
      id: 'show-left',
      label: 'Show on the Left',
      icon: 'user',
      run: (target) => shownTo.push(target.path),
    })
    const view = render(
      html`<${ImagesPanel} links=${links} path="portrait-zekie.png" />`,
    )
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el).not.toBe(null)
      return el
    })
    // The modal has no action buttons, only the menu on its image.
    expect(within(form).queryByText('Show on the Left')).toBe(null)
    fireEvent.contextMenu(form.querySelector('img'), {
      clientX: 10,
      clientY: 20,
    })
    expect(contextMenu.value).toMatchObject({ x: 10, y: 20 })
    expect(contextMenu.value.items.map((i) => i.label)).toEqual([
      'Show on the Left',
    ])
    contextMenu.value.items[0].run()
    expect(shownTo).toEqual(['portrait-zekie.png'])

    fireEvent.contextMenu(view.getByText('Keep').closest('button'))
    // A list item's menu ends with Delete, under a divider.
    expect(contextMenu.value.items.map((i) => i.label)).toEqual([
      'Edit Details',
      'Show on the Left',
      'Delete',
    ])
    expect(contextMenu.value.items[2].dividerBefore).toBe(true)
    contextMenu.value.items[1].run()
    expect(shownTo).toEqual(['portrait-zekie.png', 'maps/keep.png'])
  })

  test("a list item's right-click Delete asks first; Cancel keeps it, Delete deletes it", async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    const del = () => {
      fireEvent.contextMenu(view.getByText('Zekie').closest('button'))
      contextMenu.value.items.find((i) => i.id === 'delete').run()
    }
    del()
    fireEvent.click(await view.findByRole('button', { name: /Cancel$/ }))
    await waitFor(() =>
      expect(document.body.textContent).not.toMatch(/deleted\/images folder/),
    )
    expect(requests.some((r) => r.method === 'DELETE')).toBe(false)
    del()
    const confirm = await waitFor(() => {
      const found = within(document.body)
        .getAllByRole('button', { name: /Delete$/ })
        .at(-1)
      expect(document.body.textContent).toMatch(/deleted\/images folder/)
      return found
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(shown(view)).not.toContain('Zekie'))
    const removed = requests.find((r) => r.method === 'DELETE')
    expect(removed.url.searchParams.get('path')).toBe('portrait-zekie.png')
  })

  test('a pick list has no Delete', async () => {
    const view = render(html`<${ImagesPanel} onPick=${() => {}} />`)
    await view.findByText('Zekie')
    fireEvent.contextMenu(view.getByText('Zekie').closest('button'))
    expect(
      (contextMenu.value?.items ?? []).some((i) => i.id === 'delete'),
    ).toBe(false)
  })

  test('Upload opens the file browser, uploads the file at once and opens its details', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    const input = view.container.querySelector('[data-upload-file]')
    expect(input.hidden).toBe(true)
    const opened = vi.fn()
    input.click = opened
    fireEvent.click(view.getByRole('button', { name: 'image library actions' }))
    contextMenu.value.items.find((item) => item.label === 'Upload').run()
    expect(opened).toHaveBeenCalled()
    // No upload form.
    expect(view.container.querySelector('#images-upload-label')).toBe(null)

    const file = new File(['png'], 'npc-borel.png', { type: 'image/png' })
    Object.defineProperty(input, 'files', { value: [file] })
    fireEvent.change(input)

    await waitFor(() =>
      expect(
        document.querySelector('[data-image-details]')?.dataset.imageDetails,
      ).toBe('npc-borel.png'),
    )
    const post = requests.find((r) => r.method === 'POST')
    expect(post.url.searchParams.get('name')).toBe('npc-borel.png')
    expect(post.url.searchParams.get('label')).toBe('Npc Borel')
    expect(post.url.searchParams.get('subtype')).toBe('portrait')
    expect(post.init.headers['Content-Type']).toBe('image/png')
    expect(document.querySelector('#images-edit-label').value).toBe('Npc Borel')
    expect(shown(view)).toContain('Npc Borel')
  })

  test('a thumbnail can be dragged into a document', async () => {
    const view = render(html`<${ImagesPanel} />`)
    const zekie = (await view.findByText('Zekie')).closest('button')
    expect(zekie.getAttribute('draggable')).toBe('true')
    const data = new Map()
    const dataTransfer = { setData: (type, value) => data.set(type, value) }
    fireEvent.dragStart(zekie, { dataTransfer })
    expect(JSON.parse(data.get('application/x-gmtools-image'))).toMatchObject({
      path: 'portrait-zekie.png',
      label: 'Zekie',
    })
    // As text it is the image's markdown, for a drop into the editor.
    expect(data.get('text/plain')).toBe('![Zekie](portrait-zekie.png)')
  })
})

describe('the results scroll, the filter stays', () => {
  test('only the grid scrolls; the filter is outside it', async () => {
    const view = render(html`<${ImagesPanel} />`)
    await view.findByText('Zekie')
    const scroll = document.querySelectorAll('[data-results-scroll]')
    expect(scroll).toHaveLength(1)
    expect(scroll[0].getAttribute('aria-label')).toBe('Images')
    expect(
      scroll[0].contains(document.querySelector('#images-panel-filter')),
    ).toBe(false)
    expect(document.querySelector('#images-panel-filter')).toBeTruthy()
  })
})
