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
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { openPlayerDisplayColumn, playerDisplayFor } from './index.mjs'

const DOC =
  '# Iga\n\n![Iga](portrait-iga.jpg)\n\nSee [the old mill](location-old-mill.jpg).\n'
let puts
let refuse

beforeEach(() => {
  puts = []
  refuse = false
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/content')
        return new Response(DOC, { status: 200 })
      if (u.pathname === '/api/campaign/images')
        return Response.json([
          { path: 'maps/keep.png', name: 'keep', label: 'Keep Map', tags: [] },
        ])
      if (u.pathname === '/api/player-display' && init.method === 'PUT') {
        if (refuse) return Response.json({ error: 'Nope.' }, { status: 400 })
        puts.push(JSON.parse(init.body))
        return Response.json({})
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

async function open() {
  const app = createWorkspace({ extensions: [documentsFor, playerDisplayFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
  await view.findByAltText('Iga')
  return { ...app, view }
}

function menuItem(label) {
  return contextMenu.value.items.find((item) => item.label === label)
}

describe('send to the player display', () => {
  test('an image link sends its image to each slot', async () => {
    const { state, view } = await open()
    fireEvent.contextMenu(view.getByText('the old mill'))
    expect(contextMenu.value.items.map((i) => i.label)).toEqual(
      expect.arrayContaining([
        'Show as background',
        'Show on the left',
        'Show on the right',
      ]),
    )
    await menuItem('Show as background').run()
    fireEvent.contextMenu(view.getByAltText('Iga'))
    await menuItem('Show on the left').run()
    await menuItem('Show on the right').run()
    expect(puts).toEqual([
      { background: 'location-old-mill.jpg' },
      { left: 'portrait-iga.jpg' },
      { right: 'portrait-iga.jpg' },
    ])
    expect(state.notifications.value.map((n) => n.message)).toEqual([
      'The players see location-old-mill.jpg as the background.',
      'The players see portrait-iga.jpg on the left.',
      'The players see portrait-iga.jpg on the right.',
    ])
  })

  test('a refused update is an error notification', async () => {
    refuse = true
    const { state, view } = await open()
    fireEvent.contextMenu(view.getByAltText('Iga'))
    await menuItem('Show on the left').run()
    const [note] = state.notifications.value
    expect(note.level).toBe('error')
    expect(note.message).toBe('Could not show the image on the left: Nope.')
  })

  test('the image preview has no send buttons; sending is a right-click', async () => {
    const { view } = await open()
    fireEvent.click(view.getByAltText('Iga'))
    const preview = await waitFor(() => {
      const el = document.querySelector('[data-image-preview]')
      expect(el).not.toBe(null)
      return el
    })
    expect(preview.querySelectorAll('button')).toHaveLength(0)
  })
})

describe('Player display column', () => {
  test('the top menu opens it as a floating panel', async () => {
    const { state, view } = await open()
    // Visuals, in the top menu's Table group.
    fireEvent.click(view.getByRole('button', { name: /Table$/ }))
    fireEvent.click(
      await within(document.body).findByRole('menuitem', { name: /Visuals$/ }),
    )
    await waitFor(() => {
      const panel = state.floating.value.find(
        (c) => c.target.kind === 'player-display',
      )
      expect(panel.title).toBe('Visuals')
    })
    expect(document.querySelector('[data-floating-column]')).not.toBe(null)
    await view.findByRole('button', { name: /Open$/ })
  })
})

describe('dragging and selecting images for the display', () => {
  test('an image in a document drags like a library thumbnail', async () => {
    const { view } = await open()
    const img = view.getByAltText('Iga')
    expect(img.getAttribute('draggable')).toBe('true')
    const data = new Map()
    const event = new Event('dragstart', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', {
      value: { setData: (type, value) => data.set(type, value) },
    })
    img.dispatchEvent(event)
    expect(JSON.parse(data.get('application/x-gmtools-image'))).toMatchObject({
      path: 'portrait-iga.jpg',
      label: 'Iga',
    })
    expect(data.get('text/plain')).toBe('![Iga](portrait-iga.jpg)')
  })

  test('Select image on a region opens the picker, and a pick shows it there', async () => {
    const { state, registry, view } = await open()
    openPlayerDisplayColumn(state)
    const left = await waitFor(() => {
      const el = document.querySelector('[data-display-slot="left"]')
      expect(el).not.toBe(null)
      return el
    })
    fireEvent.contextMenu(left)
    contextMenu.value.items.find((item) => item.label === 'Select image').run()
    await waitFor(() =>
      expect(registry.open.value.map((p) => p.id)).toContain('image-picker'),
    )
    fireEvent.click((await view.findByText('Keep Map')).closest('button'))
    await waitFor(() => expect(puts).toEqual([{ left: 'maps/keep.png' }]))
    await waitFor(() => expect(registry.open.value).toHaveLength(0))
  })
})
