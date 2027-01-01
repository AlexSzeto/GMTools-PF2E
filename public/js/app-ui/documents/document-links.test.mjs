import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { TooltipProvider } from '../../custom-ui/overlays/tooltip.mjs'
import { expectTooltip } from '../../app-ui/expect-tooltip.test-helper.mjs'
import { documentsFor } from './index.mjs'
import { MATCH_MARK_MS } from './heading-links.mjs'
import { relativeDocumentLink, resolveDocumentLink } from './document-links.mjs'
import { documentExcerpt } from './document-preview.mjs'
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
  test('a document link opens the document in the same panel, with a trail back', async () => {
    const { state, view } = await open()
    fireEvent.click(view.getByText('the Keep'))
    await view.findByText('A ruin.')
    expect(state.columns.value).toHaveLength(1)
    expect(state.columns.value[0]).toMatchObject({
      target: { kind: 'document', path: 'places/keep.md' },
      title: 'Keep',
    })
    const trail = () => document.querySelector('[data-document-trail]')
    expect(trail().textContent.replace(/\s+/g, '')).toBe('Iga›Keep')
    // The crumb reopens Iga here; a trail of one shows nothing.
    fireEvent.click(trail().querySelector('[data-crumb="npcs/iga.md"]'))
    await view.findByText('the Keep')
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:npcs/iga.md',
    ])
    expect(trail()).toBeNull()
  })

  test('Open in New Panel opens it right after its document, full height, skipping empty rows', async () => {
    const { state, view } = await open()
    // Another panel at the end, with an empty bottom row waiting.
    state.openColumn(
      { kind: 'images', path: 'images' },
      { placement: 'beside', focus: false },
    )
    state.splitColumn('images:images')
    fireEvent.contextMenu(view.getByText('the Keep'), {
      clientX: 10,
      clientY: 10,
    })
    fireEvent.click(await view.findByText('Open in New Panel'))
    await waitFor(() => expect(state.columns.value).toHaveLength(3))
    expect(state.columns.value.map((c) => [c.id, c.row ?? 'full'])).toEqual([
      ['document:npcs/iga.md', 'full'],
      ['document:places/keep.md', 'full'],
      ['images:images', 'full'],
    ])
    expect(state.columns.value[2].split).toBe(true)
  })

  test('a link to a document open in another panel focuses it there', async () => {
    const { state, view } = await open()
    state.openColumn(
      { kind: 'document', path: 'npcs/brisa.md' },
      { placement: 'beside', focus: false, title: 'Brisa' },
    )
    const link = () =>
      view.container.querySelector(
        '[data-snippet] [data-target="document:npcs/brisa.md"]',
      )
    await waitFor(() => expect(link()).toBeTruthy())
    fireEvent.click(link())
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:npcs/iga.md',
      'document:npcs/brisa.md',
    ])
    expect(state.focusRequest.value).toMatchObject({
      id: 'document:npcs/brisa.md',
    })
  })

  test('a crumb to a document open in another panel focuses it there', async () => {
    const { state, view } = await open()
    fireEvent.click(view.getByText('the Keep'))
    await view.findByText('A ruin.')
    state.openColumn(
      { kind: 'document', path: 'npcs/iga.md' },
      { placement: 'beside', focus: false, title: 'Iga' },
    )
    fireEvent.click(
      document.querySelector(
        '[data-document-trail] [data-crumb="npcs/iga.md"]',
      ),
    )
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:places/keep.md',
      'document:npcs/iga.md',
    ])
    expect(state.focusRequest.value).toMatchObject({
      id: 'document:npcs/iga.md',
    })
  })

  test('hovering a document link previews the document: title, type and text', async () => {
    const { view } = await open()
    fireEvent.mouseEnter(view.getByText('the Keep'), {
      clientX: 40,
      clientY: 40,
    })
    const card = await waitFor(() => {
      const el = document.querySelector(
        '#custom-ui-tooltip-box [data-link-preview="document:places/keep.md"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(card.querySelector('.name').textContent).toBe('Keep')
    expect(card.querySelector('.type').textContent).toBe('location')
    // The heading is left out; the text follows.
    expect(card.querySelector('[data-condensed-excerpt]').textContent).toBe(
      'A ruin.',
    )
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

describe('links to headings', () => {
  /** Records which headings were scrolled into view, by their slug. */
  let scrolled
  let scrolledTo
  beforeEach(() => {
    scrolled = []
    scrolledTo = []
    // Columns scroll into view too: only headings are recorded.
    Element.prototype.scrollIntoView = function () {
      const slug = this.getAttribute('data-heading-slug')
      if (!slug) return
      scrolled.push(slug)
      scrolledTo.push(this)
    }
    files = {
      'guide.md': [
        '# Guide',
        '',
        'Jump back to [Setup & Installation](#setup--installation).',
        '',
        'Read [the second Notes](#notes-1) or [nothing](#no-such-heading).',
        '',
        'Check out the [Installation Guide](./docs/setup.md#setup--installation),',
        '[its notes](setup.md#notes) and [a lost part](setup.md#nowhere).',
        '',
        '## Setup & Installation',
        '',
        'Install it.',
        '',
        '## Notes',
        '',
        'First notes.',
        '',
        '#### Notes',
        '',
        'Deeper notes.',
        '',
      ].join('\n'),
      'setup.md':
        '# Setup\n\n## Setup & Installation\n\nSteps.\n\n## Notes\n\nMore.\n',
    }
  })
  afterEach(() => {
    delete Element.prototype.scrollIntoView
  })

  async function openGuide() {
    const app = createWorkspace({ extensions: [documentsFor] })
    app.state.documents.value = [
      { path: 'guide.md', label: 'Guide', type: '', aliases: [] },
      { path: 'setup.md', label: 'Setup', type: '', aliases: [] },
    ]
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`, {
      wrapper: TooltipProvider,
    })
    app.state.openColumn(
      { kind: 'document', path: 'guide.md' },
      { title: 'Guide', placement: 'document' },
    )
    await view.findByText('Install it.')
    return { ...app, view }
  }

  test('a heading link in the same document scrolls to that heading', async () => {
    const { state, view } = await openGuide()
    const link = view.getByText('Setup & Installation', { selector: 'a' })
    expect(link.getAttribute('href')).toBe('#setup--installation')
    fireEvent.click(link)
    await waitFor(() => expect(scrolled).toEqual(['setup--installation']))
    expect(state.columns.value).toHaveLength(1)
  })

  test("following a heading link marks the heading's paragraph for a moment", async () => {
    const { view } = await openGuide()
    fireEvent.click(view.getByText('Setup & Installation', { selector: 'a' }))
    await waitFor(() => expect(scrolledTo).toHaveLength(1))
    const paragraph = scrolledTo[0].closest('[data-snippet]')
    expect(paragraph.textContent).toBe('Setup & Installation')
    expect(paragraph.hasAttribute('data-scroll-mark')).toBe(true)
    // Only that paragraph is marked, and only for MATCH_MARK_MS.
    expect(document.querySelectorAll('[data-scroll-mark]')).toHaveLength(1)
    await waitFor(
      () => expect(paragraph.hasAttribute('data-scroll-mark')).toBe(false),
      { timeout: MATCH_MARK_MS + 500 },
    )
  })

  test('a repeated heading is found by its number, a deeper one too', async () => {
    const { view } = await openGuide()
    fireEvent.click(view.getByText('the second Notes'))
    await waitFor(() => expect(scrolledTo).toHaveLength(1))
    // `#notes-1` is the second "Notes": the level-4 one, not the first.
    expect(scrolledTo[0].querySelector('h4')?.textContent).toBe('Notes')
  })

  test('a missing heading says so and scrolls nowhere', async () => {
    const { state, view } = await openGuide()
    fireEvent.click(view.getByText('nothing'))
    await waitFor(() =>
      expect(state.notifications.value.at(-1)).toMatchObject({
        message: 'No heading #no-such-heading in Guide.',
        level: 'warning',
      }),
    )
    expect(scrolled).toEqual([])
  })

  test('a link to another document’s heading, open in another panel, scrolls it there', async () => {
    const { state, view } = await openGuide()
    // Setup is open in a panel of its own, so the links focus it there.
    state.openColumn(
      { kind: 'document', path: 'setup.md' },
      { placement: 'beside', focus: false, title: 'Setup' },
    )
    await view.findByText('Steps.')
    // `./docs/setup.md` is read from the campaign docs folder.
    fireEvent.click(view.getByText('Installation Guide'))
    expect(state.columns.value).toHaveLength(2)
    expect(state.columns.value[1].target).toEqual({
      kind: 'document',
      path: 'setup.md',
    })
    await waitFor(() => expect(scrolled).toEqual(['setup--installation']))
    // Open already: the next link scrolls it again.
    fireEvent.click(view.getByText('its notes'))
    await waitFor(() =>
      expect(scrolled).toEqual(['setup--installation', 'notes']),
    )
    fireEvent.click(view.getByText('a lost part'))
    await waitFor(() =>
      expect(state.notifications.value.at(-1)?.message).toBe(
        'No heading #nowhere in Setup.',
      ),
    )
  })
})

describe('documentExcerpt', () => {
  test('leaves out front matter, headings, images and comments, and keeps link text', () => {
    const text = [
      '---',
      'type: location',
      '---',
      '# Keep',
      '',
      '![the gate](images/gate.jpg)',
      '',
      'A **ruin** on [the hill](hill.md),',
      'held by _bandits_. <!-- secret -->',
      '',
      '## Rooms',
      '',
      '- The `hall`',
      '- [x] The cellar',
      '',
    ].join('\n')
    expect(documentExcerpt(text)).toEqual([
      'A ruin on the hill, held by bandits.',
      'The hall',
      'The cellar',
    ])
  })
})
