import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { openDocumentSearch, searchSummary } from './document-search.mjs'

const FERRY = '# The Ferry\n\nNo boats today.\n\nOld Iga runs the ferry.\n'
const FOUND = {
  phrase: 'ferry',
  totalMatches: 3,
  totalDocuments: 2,
  documents: [
    {
      path: 'ferry.md',
      label: 'The Ferry',
      type: 'location',
      total: 2,
      lines: 2,
      matches: [
        { line: 1, offset: 6, preview: '# The Ferry', ranges: [[6, 11]] },
        {
          line: 5,
          offset: FERRY.indexOf('ferry.'),
          preview: 'Old Iga runs the ferry.',
          ranges: [[17, 22]],
        },
      ],
    },
    {
      path: 'npcs/iga.md',
      label: 'Iga',
      type: 'character',
      total: 1,
      lines: 7,
      matches: [
        {
          line: 3,
          offset: 9,
          preview: 'Runs the ferry.',
          ranges: [[9, 14]],
        },
      ],
    },
  ],
}

let queries
let scrolled

beforeEach(() => {
  queries = []
  scrolled = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  Element.prototype.scrollIntoView = function () {
    if (this.hasAttribute('data-snippet')) scrolled.push(this)
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/text-search') {
        const q = u.searchParams.get('q')
        queries.push(q)
        return Response.json(
          q === 'ferry'
            ? FOUND
            : { phrase: q, totalMatches: 0, totalDocuments: 0, documents: [] },
        )
      }
      if (u.pathname === '/api/campaign/documents/content') {
        return new Response(FERRY, { status: 200 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  delete Element.prototype.scrollIntoView
  vi.unstubAllGlobals()
})

async function openSearch() {
  const app = createWorkspace({ extensions: [documentsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  openDocumentSearch(app.state)
  const field = await view.findByLabelText('Find in documents')
  return { app, view, field }
}

describe('searchSummary', () => {
  test('counts matches and documents, and says when not all are listed', () => {
    expect(searchSummary(FOUND)).toBe('3 matches in 2 documents')
    expect(
      searchSummary({ ...FOUND, totalMatches: 1, totalDocuments: 1 }),
    ).toBe('1 match in 1 document')
    expect(searchSummary({ ...FOUND, totalDocuments: 60 })).toBe(
      '3 matches in 60 documents, the first 2 documents listed',
    )
  })
})

describe('Search Documents', () => {
  test('lists each document and its lines, with the phrase marked', async () => {
    const { view, field } = await openSearch()
    fireEvent.input(field, { target: { value: 'ferry ' } })
    await view.findByText('3 matches in 2 documents')
    expect(queries).toEqual(['ferry'])
    const rows = [
      ...view.getByRole('list', { name: 'Documents and lines found' }).children,
    ].map((li) => li.textContent.replace(/\s+/g, ' ').trim())
    expect(rows).toEqual([
      'The Ferry Location · 2 matches',
      '# The Ferry',
      'Old Iga runs the ferry.',
      '',
      'Iga Character · 1 match · 6 more lines not listed',
      'Runs the ferry.',
    ])
    // One rule between the two documents, none before the first.
    expect(document.querySelectorAll('[data-document-search] hr')).toHaveLength(
      1,
    )
    const marks = [...document.querySelectorAll('mark')].map(
      (m) => m.textContent,
    )
    expect(marks).toEqual(['Ferry', 'ferry', 'ferry'])
  })

  test('says so when nothing matches', async () => {
    const { view, field } = await openSearch()
    fireEvent.input(field, { target: { value: 'dragons' } })
    await view.findByText('No document contains "dragons".')
  })

  test('a line opens its document scrolled to that paragraph, marked for a moment', async () => {
    const { app, view, field } = await openSearch()
    fireEvent.input(field, { target: { value: 'ferry' } })
    const line = await view.findByText(
      (_, el) => el?.getAttribute?.('data-search-line') === '5',
    )
    fireEvent.click(line)
    await waitFor(() =>
      expect(app.state.columns.value.map((c) => c.id)).toContain(
        'document:ferry.md',
      ),
    )
    await waitFor(() => expect(scrolled).toHaveLength(1))
    expect(scrolled[0].textContent).toBe('Old Iga runs the ferry.')
    expect(scrolled[0].hasAttribute('data-scroll-mark')).toBe(true)
  })

  test('a document row opens the document', async () => {
    const { app, view, field } = await openSearch()
    fireEvent.input(field, { target: { value: 'ferry' } })
    await view.findByText('3 matches in 2 documents')
    fireEvent.click(document.querySelector('[data-search-document="ferry.md"]'))
    await waitFor(() =>
      expect(app.state.columns.value.map((c) => c.id)).toContain(
        'document:ferry.md',
      ),
    )
    expect(scrolled).toHaveLength(0)
  })
})
