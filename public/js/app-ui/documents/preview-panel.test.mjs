import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import { previewOf } from './preview-panel.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

const IGA = [
  '---',
  'type: character',
  'role: Priest of Torag',
  'ancestry: Dwarf',
  'faction: [Keepers, Ferrymen]',
  'secret: hidden',
  '---',
  '# Iga',
  '',
  '![Iga at the gate](portrait-iga.jpg)',
  '',
  'A dwarf priest who keeps the **ferry**.',
  '',
  'Lives in Uruzad.',
  '',
].join('\n')

let files

beforeEach(() => {
  files = {
    'npcs/iga.md': IGA,
    'notes.md': '# Notes\n\nLoose ends.\n',
    'keep.md': '---\ntype: location\nregion: Ash Hills\n---\n# Keep\n',
  }
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      if (u.pathname === '/api/campaign/documents/content' && path in files) {
        return new Response(files[path], { status: 200 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('previewOf', () => {
  test('a character shows its key fields, first image and first paragraph', () => {
    expect(previewOf(IGA)).toEqual({
      type: 'character',
      fields: [
        ['Role', 'Priest of Torag'],
        ['Ancestry', 'Dwarf'],
        ['Faction', 'Keepers, Ferrymen'],
      ],
      image: {
        src: '/campaign-media/portrait-iga.jpg',
        alt: 'Iga at the gate',
      },
      paragraph: 'A dwarf priest who keeps the **ferry**.',
    })
  })

  test('each type has its own fields', () => {
    expect(previewOf(files['keep.md']).fields).toEqual([
      ['Region', 'Ash Hills'],
    ])
    expect(
      previewOf('---\ntype: session\ndate: 4712-03-01\nleader: x\n---\n')
        .fields,
    ).toEqual([['Date', '4712-03-01']])
    expect(
      previewOf('---\ntype: item\nowner: Iga\nlevel: 3\n---\n').fields,
    ).toEqual([
      ['Owner', 'Iga'],
      ['Level', '3'],
    ])
  })

  test('an untyped document shows the first paragraph only', () => {
    expect(previewOf('---\nrole: x\n---\n# Notes\n\nLoose ends.\n')).toEqual({
      type: null,
      fields: [],
      image: null,
      paragraph: 'Loose ends.',
    })
  })

  test('external images are skipped', () => {
    expect(
      previewOf('![x](https://example.com/a.png)\n\n![y](keep.png)\n').image,
    ).toEqual({ src: '/campaign-media/keep.png', alt: 'y' })
  })
})

async function preview(path, label) {
  const app = createWorkspace({ extensions: [documentsFor] })
  app.state.documents.value = [{ path, label, type: null, aliases: [] }]
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  const action = app.links
    .getLinkActions({ kind: 'document', path })
    .find((a) => a.id === 'preview')
  action.run()
  return app
}

describe('Preview panel', () => {
  test('the Preview link action shows the card in a floating panel', async () => {
    await preview('npcs/iga.md', 'Iga')
    await screen.findByText('Priest of Torag')
    screen.getByText('Character')
    screen.getByText('Ancestry')
    expect(screen.queryByText('hidden')).toBeNull()
    expect(screen.getByAltText('Iga at the gate').getAttribute('src')).toBe(
      '/campaign-media/portrait-iga.jpg',
    )
    screen.getByText('ferry')
    expect(screen.queryByText('Lives in Uruzad.')).toBeNull()
  })

  test('Open beside opens the document and closes the preview', async () => {
    const { state, registry } = await preview('notes.md', 'Notes')
    await screen.findByText('Loose ends.')
    fireEvent.click(screen.getByText('Open beside').closest('button'))
    expect(state.columns.value[0]).toMatchObject({
      target: { kind: 'document', path: 'notes.md' },
      role: 'resource',
      title: 'Notes',
    })
    await waitFor(() =>
      expect(registry.open.value.some((p) => p.id === 'preview')).toBe(false),
    )
  })
})
