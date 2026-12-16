import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import {
  campaignImagePath,
  imageLinkPath,
} from '../documents/document-renderers.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { imageSelection } from './index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

const LIBRARY = [
  {
    path: 'portrait-zekie.png',
    name: 'portrait-zekie',
    label: 'Zekie',
    subtype: 'portrait',
    tags: ['portrait', 'ally'],
  },
]

const DOC = [
  '# Zekie',
  '',
  'See [her portrait](portrait-zekie.png) or [the other notes](notes.md).',
  '',
  '![Zekie](../images/portrait-zekie.png)',
  '',
  '[A far picture](https://example.com/far.png)',
  '',
].join('\n')

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/content')
        return new Response(DOC, { status: 200 })
      if (u.pathname === '/api/campaign/images') return Response.json(LIBRARY)
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

describe('image paths', () => {
  test('relative references name a path under images/, decoded', () => {
    expect(campaignImagePath('portrait-zekie.png')).toBe('portrait-zekie.png')
    expect(campaignImagePath('../images/maps/my%20map.png')).toBe(
      'maps/my map.png',
    )
    expect(campaignImagePath('/campaign-media/a.png?v=2')).toBe('a.png')
    expect(campaignImagePath('https://example.com/a.png')).toBe(null)
    expect(campaignImagePath('  ')).toBe(null)
  })

  test('only links to image files are image links', () => {
    expect(imageLinkPath('portrait-zekie.PNG')).toBe('portrait-zekie.PNG')
    expect(imageLinkPath('notes.md')).toBe(null)
    expect(imageLinkPath('https://example.com/a.png')).toBe(null)
  })
})

describe('image links in documents', () => {
  async function open() {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'zekie.md' },
      { title: 'Zekie' },
    )
    await view.findByText('her portrait')
    return { ...app, view }
  }

  test('a link to an image opens the image preview modal', async () => {
    const { registry, view } = await open()
    const link = view.getByText('her portrait')
    expect(link.closest('[data-target]').dataset.target).toBe(
      'image:portrait-zekie.png',
    )
    fireEvent.click(link)
    await waitFor(() =>
      expect(
        registry.open.value.find((p) => p.id === 'image-preview')?.props.path,
      ).toBe('portrait-zekie.png'),
    )
    // Titled with the image's label; only the picture and its tags inside.
    const dialog = await view.findByRole('dialog')
    await waitFor(() =>
      expect(dialog.querySelector('h2').textContent).toBe('Zekie'),
    )
    const preview = dialog.querySelector('[data-image-preview]')
    expect(preview.textContent).toContain('ally')
    expect(preview.textContent).not.toContain('Portrait')
    expect(preview.textContent).not.toContain('portrait-zekie.png')
    expect(preview.querySelectorAll('button')).toHaveLength(0)
    expect(preview.querySelector('img').getAttribute('src')).toBe(
      '/campaign-media/portrait-zekie.png',
    )
  })

  test('right-clicking an image link or an inline image lists its actions', async () => {
    const { view } = await open()
    fireEvent.contextMenu(view.getByText('her portrait'))
    expect(contextMenu.value.items.map((item) => item.label)).toContain(
      'View full size',
    )
    contextMenu.value = null
    fireEvent.contextMenu(view.getByAltText('Zekie'))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(
      expect.arrayContaining(['View full size', 'Edit details']),
    )
  })

  test('Edit details opens the floating Images panel on that image', async () => {
    const { state, view } = await open()
    fireEvent.contextMenu(view.getByText('her portrait'))
    contextMenu.value.items.find((item) => item.label === 'Edit details').run()
    await waitFor(() => {
      const panel = state.floating.value.find((c) => c.target.kind === 'images')
      expect(panel.title).toBe('Images')
    })
    expect(imageSelection.value).toBe('portrait-zekie.png')
    const form = await waitFor(() => {
      const el = document.querySelector('[data-image-details]')
      expect(el.dataset.imageDetails).toBe('portrait-zekie.png')
      return el
    })
    expect(form.querySelector('#images-edit-label').value).toBe('Zekie')
  })

  test('an inline image opens the same preview', async () => {
    const { registry, view } = await open()
    fireEvent.click(view.getByAltText('Zekie'))
    await waitFor(() =>
      expect(
        registry.open.value.find((p) => p.id === 'image-preview')?.props,
      ).toEqual({
        path: 'portrait-zekie.png',
        title: 'Zekie',
      }),
    )
  })

  test('links to other hosts stay plain links', async () => {
    const { view } = await open()
    const far = view.getByText('A far picture')
    expect(far.tagName).toBe('A')
    expect(far.closest('[data-target]')).toBe(null)
  })
})
