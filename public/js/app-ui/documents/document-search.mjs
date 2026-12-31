// Search Documents: the full text of every campaign document, like an
// editor's "Search All Files". Each document that holds the phrase is listed
// with the lines it is on, the phrase marked in each; a click opens the
// document and scrolls to the line's paragraph.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { typeInfo } from '../workspace/document-types.mjs'
import { requestMatch } from './heading-links.mjs'
import { SearchInput } from '../search-input.mjs'

/** The panel's title, in the menu and on the panel. */
export const DOCUMENT_SEARCH_TITLE = 'Search Documents'

/** The panel's target: one search panel. */
export const DOCUMENT_SEARCH_TARGET = Object.freeze({
  kind: 'document-search',
  path: 'documents',
})

export const SEARCH_DELAY_MS = 200

/**
 * Searches the full text of the campaign's documents.
 *
 * @param {string} phrase
 * @returns {Promise<{ phrase: string, totalMatches: number,
 *   totalDocuments: number, documents: { path: string, label: string,
 *   type: string|null, total: number, lines: number, matches: { line: number,
 *   offset: number, preview: string, ranges: [number, number][] }[] }[] }>}
 */
export async function searchDocumentText(phrase) {
  const res = await fetch(
    `/api/campaign/documents/text-search?q=${encodeURIComponent(phrase)}`,
  )
  if (!res.ok) throw new Error(`Could not search documents (${res.status})`)
  return res.json()
}

/** Opens the Search Documents panel floating, or focuses it. */
export function openDocumentSearch(state) {
  return state.openFloating(DOCUMENT_SEARCH_TARGET, {
    title: DOCUMENT_SEARCH_TITLE,
  })
}

/** "1 match", "3 matches". */
function count(n, one, many) {
  return `${n} ${n === 1 ? one : many}`
}

/**
 * What the search found, in words: "5 matches in 2 documents", noting when
 * only the first documents are listed.
 */
export function searchSummary(found) {
  const summary = `${count(found.totalMatches, 'match', 'matches')} in ${count(
    found.totalDocuments,
    'document',
    'documents',
  )}`
  return found.documents.length < found.totalDocuments
    ? `${summary}, the first ${found.documents.length} documents listed`
    : summary
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    height: 100%;
    min-height: 0;
    /* The field and captions keep their own height; the results take the
       rest (ResultList's fill). */
    & > *:not([data-result-list]) {
      flex: none;
    }
  `
}

function markClass(theme) {
  return css`
    background: none;
    color: ${theme.colors.primary.highlight};
    font-weight: 600;
  `
}

function ruleClass(theme) {
  return css`
    padding: ${theme.spacing.medium.padding} 0;
    & hr {
      margin: 0;
      border: none;
      border-top: ${theme.border.width} solid ${theme.colors.border.secondary};
    }
  `
}

function lineClass(theme) {
  return css`
    display: block;
    padding-left: ${theme.spacing.large.padding};
    font-size: ${theme.typography.fontSize.small};
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  `
}

/** A preview with its matches marked. */
function Marked({ preview, ranges }) {
  const theme = currentTheme.value
  const parts = []
  let at = 0
  for (const [start, end] of ranges) {
    if (start > at) parts.push(preview.slice(at, start))
    parts.push(
      html`<mark class=${markClass(theme)}>${preview.slice(start, end)}</mark>`,
    )
    at = end
  }
  if (at < preview.length) parts.push(preview.slice(at))
  return html`<span class=${lineClass(theme)}>${parts}</span>`
}

/**
 * The panel: a search field and the documents and lines it finds.
 *
 * @param {{ state: object, links?: object, search?: Function,
 *   delay?: number, initialPhrase?: string }} props
 */
export function DocumentSearchPanel({
  state,
  links = linkActions,
  search = searchDocumentText,
  delay = SEARCH_DELAY_MS,
  initialPhrase = '',
}) {
  const theme = currentTheme.value
  const [phrase, setPhrase] = useState(initialPhrase)
  const [found, setFound] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const words = phrase.trim()
    if (!words) {
      setFound(null)
      return
    }
    let live = true
    const timer = setTimeout(() => {
      search(words)
        .then((result) => {
          if (!live) return
          setError(null)
          setFound(result)
        })
        .catch((err) => live && setError(err.message))
    }, delay)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [phrase])

  const open = (doc, offset) => {
    links.viewTarget(
      { kind: 'document', path: doc.path },
      { title: state?.documentTitle?.(doc.path) ?? doc.label },
    )
    if (offset !== undefined) requestMatch(doc.path, offset)
  }

  const rows = []
  for (const doc of found?.documents ?? []) {
    // A rule divides one document's rows from the next document's.
    if (rows.length) {
      rows.push(
        html`<li
          key=${`${doc.path}:rule`}
          class=${ruleClass(theme)}
          aria-hidden="true"
        >
          <hr />
        </li>`,
      )
    }
    const type = doc.type ? typeInfo(doc.type).label : null
    const more = doc.lines - doc.matches.length
    rows.push(
      html`<${ResultItem}
        key=${doc.path}
        data-search-document=${doc.path}
        detail=${[
          type,
          count(doc.total, 'match', 'matches'),
          more > 0
            ? `${count(more, 'more line', 'more lines')} not listed`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        tooltip="open the document"
        onClick=${() => open(doc)}
        >${doc.label}<//
      >`,
    )
    for (const match of doc.matches) {
      rows.push(
        html`<${ResultItem}
          key=${`${doc.path}:${match.line}`}
          data-search-line=${match.line}
          tooltip=${`open at line ${match.line}`}
          onClick=${() => open(doc, match.offset)}
          ><${Marked} preview=${match.preview} ranges=${match.ranges}
        /><//>`,
      )
    }
  }

  return html`
    <div class=${panelClass(theme)} data-document-search>
      <${SearchInput}
        label="Find in documents"
        id="document-search-phrase"
        widthScale="full"
        size="small"
        prefix="search"
        placeholder="a word or a phrase"
        value=${phrase}
        autoFocus
        data-panel-focus
        onInput=${(e) => setPhrase(e.target.value)}
        onClear=${() => setPhrase('')}
      />
      <${ErrorPanel} error=${error} />
      ${
        found &&
        (found.totalDocuments === 0
          ? html`<${Caption}>No document contains "${found.phrase}".<//>`
          : html`<${Caption} data-search-summary>${searchSummary(found)}<//>`)
      }
      ${
        rows.length > 0 &&
        html`<${ResultList} label="Documents and lines found" fill>${rows}<//>`
      }
    </div>
  `
}
