import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { TooltipProvider } from '../../custom-ui/overlays/tooltip.mjs'
import { expectTooltip } from '../../app-ui/expect-tooltip.test-helper.mjs'
import { documentsFor } from './index.mjs'
import { relativeDocumentLink, resolveDocumentLink } from './document-links.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

let files

beforeEach(() => {
  files = {
    'npcs/iga.md':
      '# Iga\n\nServes at [the Keep](../places/keep.md#gate) with [Brisa](brisa.md).\n\nSee [the gods](/lore/missing.md) and [the wiki](https://example.com/iga).\n',
    'npcs/brisa.md': '# Brisa\n\nA scout.\n',
    'places/keep.md': '# Keep\n\nA ruin.\n',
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

describe('resolveDocumentLink', () => {
  test.each([
    ['brisa.md', 'npcs/iga.md', 'npcs/brisa.md'],
    ['./brisa.md', 'npcs/iga.md', 'npcs/brisa.md'],
    ['../places/keep.md#gate', 'npcs/iga.md', 'places/keep.md'],
    ['/lore/gods.md', 'npcs/iga.md', 'lore/gods.md'],
    ['Old%20Town.md?x=1', 'overview.md', 'Old Town.md'],
    ['npcs/Iga.MD', '', 'npcs/Iga.MD'],
  ])('%s from %s is %s', (href, from, expected) => {
    expect(resolveDocumentLink(href, from)).toBe(expected)
  })

  test.each([
    'https://example.com/iga.md',
    '//example.com/iga.md',
    'mailto:gm@example.com',
    '#heading',
    'portrait.png',
    '../../outside.md',
    '',
  ])('%s is not a document link', (href) => {
    expect(resolveDocumentLink(href, 'npcs/iga.md')).toBeNull()
  })
})

describe('relativeDocumentLink', () => {
  test.each([
    ['npcs/iga.md', 'npcs/brisa.md', 'brisa.md'],
    ['npcs/iga.md', 'places/keep.md', '../places/keep.md'],
    ['overview.md', 'npcs/iga.md', 'npcs/iga.md'],
    ['a/b/c.md', 'a/d.md', '../d.md'],
    ['overview.md', 'Old Town.md', 'Old%20Town.md'],
  ])('from %s to %s is %s', (from, to, expected) => {
    expect(relativeDocumentLink(from, to)).toBe(expected)
    expect(resolveDocumentLink(expected, from)).toBe(to)
  })
})

async function open() {
  const app = createWorkspace({ extensions: [documentsFor] })
  app.state.documents.value = [
    { path: 'npcs/iga.md', label: 'Iga', type: 'character', aliases: [] },
    { path: 'npcs/brisa.md', label: 'Brisa', type: 'character', aliases: [] },
    { path: 'places/keep.md', label: 'Keep', type: 'location', aliases: [] },
  ]
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`, {
    wrapper: TooltipProvider,
  })
  app.state.openColumn(
    { kind: 'document', path: 'npcs/iga.md' },
    { title: 'Iga', placement: 'document' },
  )
  await view.findByText('the Keep')
  return { ...app, view }
}

describe('document links in the formatted view', () => {
  test('a document link opens the document beside', async () => {
    const { state, view } = await open()
    fireEvent.click(view.getByText('the Keep'))
    await waitFor(() => expect(state.columns.value).toHaveLength(2))
    expect(state.columns.value[1]).toMatchObject({
      target: { kind: 'document', path: 'places/keep.md' },
      role: 'resource',
      title: 'Keep',
    })
    await view.findByText('A ruin.')
  })

  test('a document link opens right after its document, full height, skipping empty rows', async () => {
    const { state, view } = await open()
    // Another panel at the end, with an empty bottom row waiting.
    state.openColumn(
      { kind: 'images', path: 'images' },
      { placement: 'beside', focus: false },
    )
    state.splitColumn('images:images')
    fireEvent.click(view.getByText('the Keep'))
    await waitFor(() => expect(state.columns.value).toHaveLength(3))
    expect(state.columns.value.map((c) => [c.id, c.row ?? 'full'])).toEqual([
      ['document:npcs/iga.md', 'full'],
      ['document:places/keep.md', 'full'],
      ['images:images', 'full'],
    ])
    expect(state.columns.value[2].split).toBe(true)
  })

  test('clicking the same link again focuses the open column', async () => {
    const { state, view } = await open()
    const link = () =>
      view.container.querySelector(
        '[data-snippet] [data-target="document:npcs/brisa.md"]',
      )
    fireEvent.click(link())
    await waitFor(() => expect(state.columns.value).toHaveLength(2))
    fireEvent.click(link())
    expect(state.columns.value).toHaveLength(2)
    expect(state.focusRequest.value).toMatchObject({
      id: 'document:npcs/brisa.md',
    })
  })

  test('a link to a missing document is struck through and opens nothing', async () => {
    const { state, view } = await open()
    const missing = view.getByText('the gods')
    await expectTooltip(missing, 'No document at lore/missing.md')
    expect(missing.tagName).toBe('SPAN')
    fireEvent.click(missing)
    expect(state.columns.value).toHaveLength(1)
  })

  test('other links open in a new browser tab', async () => {
    const { view } = await open()
    const wiki = view.getByText('the wiki').closest('a')
    expect(wiki.getAttribute('href')).toBe('https://example.com/iga')
    expect(wiki.getAttribute('target')).toBe('_blank')
  })
})
