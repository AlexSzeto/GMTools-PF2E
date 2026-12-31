// The Link to document helper: search the campaign's documents and put a
// relative link to the chosen one at the editor's cursor.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { relativeDocumentLink } from '../documents/document-links.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { typeInfo } from '../workspace/document-types.mjs'
import {
  editorPath,
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { SearchInput } from '../search-input.mjs'

export const SEARCH_DELAY_MS = 200

/**
 * Searches the campaign's documents.
 *
 * @param {string} query
 * @returns {Promise<{ path: string, label: string, type: string|null, excerpt: string }[]>}
 */
export async function searchDocuments(query) {
  const res = await fetch(
    `/api/campaign/documents/search?q=${encodeURIComponent(query)}`,
  )
  if (!res.ok) throw new Error(`Could not search documents (${res.status})`)
  return res.json()
}

/**
 * The markdown link from one document to another. Square brackets in the
 * label are escaped.
 *
 * @param {string} fromPath
 * @param {{ path: string, label: string }} doc
 */
export function documentLinkMarkdown(fromPath, doc) {
  const label = doc.label.replace(/[[\]]/g, '\\$&')
  return `[${label}](${relativeDocumentLink(fromPath, doc.path)})`
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
  `
}

/**
 * Panel content.
 *
 * @param {{ target: string, close: () => void, delay?: number,
 *   query?: string }} props - `target` is the editor id the helper was
 *   started from; `query` starts the search (the text selected there)
 */
export function LinkHelperPanel({
  target,
  close,
  delay = SEARCH_DELAY_MS,
  query: initialQuery = '',
}) {
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState(null)
  const [error, setError] = useState(null)
  const theme = currentTheme.value
  const fromPath = editorPath(target)

  useEffect(() => {
    if (!target) return
    holdEditor(target, 'link-helper')
    return () => {
      releaseEditor(target, 'link-helper')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  useEffect(() => {
    const words = query.trim()
    if (!words) {
      setResults(null)
      return
    }
    let live = true
    const timer = setTimeout(() => {
      searchDocuments(words)
        .then((found) => {
          if (!live) return
          setError(null)
          setResults(found.filter((doc) => doc.path !== fromPath))
        })
        .catch((err) => live && setError(err.message))
    }, delay)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [query])

  const choose = (doc) => {
    releaseEditor(target, 'link-helper')
    if (!insertIntoEditor(target, documentLinkMarkdown(fromPath, doc))) {
      setError('The editor this helper came from is closed.')
      return
    }
    close()
  }

  return html`
    <div class=${panelClass(theme)}>
      <${SearchInput}
        label="Find a document"
        id="link-helper-search"
        widthScale="full"
        size="small"
        prefix="search"
        placeholder="name, alias or words in it"
        value=${query}
        autoFocus
        onInput=${(e) => setQuery(e.target.value)}
        onClear=${() => setQuery('')}
      />
      <${ErrorPanel} error=${error} />
      ${
        results?.length === 0 &&
        html`<${Caption}>No document matches "${query.trim()}".<//>`
      }
      ${
        results?.length > 0 &&
        html`<${ResultList} label="Documents found">
          ${results.map(
            (doc) =>
              html`<${ResultItem}
                key=${doc.path}
                tooltip=${doc.path}
                detail=${doc.excerpt}
                onClick=${() => choose(doc)}
              >
                ${doc.label} ${doc.type && html` · ${typeInfo(doc.type).label}`}
              <//>`,
          )}
        <//>`
      }
    </div>
  `
}
