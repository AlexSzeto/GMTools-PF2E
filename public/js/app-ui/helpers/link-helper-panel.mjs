// The Link to document helper: search the campaign's documents and put a
// relative link to the chosen one at the editor's cursor.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { relativeDocumentLink } from '../documents/document-links.mjs'
import { typeInfo } from '../workspace/document-types.mjs'
import {
  editorPath,
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'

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

function resultsClass(theme) {
  return css`
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 50vh;
    overflow-y: auto;
    & button {
      display: block;
      width: 100%;
      text-align: left;
      padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
      border: 1px solid transparent;
      border-radius: ${theme.border.radius.small};
      background: transparent;
      cursor: pointer;
      font-family: inherit;
      color: ${theme.colors.text.primary};
    }
    & button:hover,
    & button:focus {
      border-color: ${theme.colors.border.focus};
      background: ${theme.colors.background.hover};
      outline: none;
    }
    & small {
      display: block;
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
  `
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: min(440px, 80vw);
  `
}

/**
 * Panel content.
 *
 * @param {{ target: string, close: () => void, delay?: number }} props -
 *   `target` is the editor id the helper was started from
 */
export function LinkHelperPanel({ target, close, delay = SEARCH_DELAY_MS }) {
  const [query, setQuery] = useState('')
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
      <${Input}
        label="Find a document"
        id="link-helper-search"
        widthScale="full"
        size="small"
        prefix="search"
        placeholder="Name, alias or words in it"
        value=${query}
        autoFocus
        onInput=${(e) => setQuery(e.target.value)}
      />
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${
        results?.length === 0 &&
        html`<${Caption}>No document matches "${query.trim()}".<//>`
      }
      ${
        results?.length > 0 &&
        html`<ul class=${resultsClass(theme)} aria-label="Documents found">
          ${results.map(
            (doc) =>
              html`<li key=${doc.path}>
                <button
                  type="button"
                  title=${doc.path}
                  onClick=${() => choose(doc)}
                >
                  ${doc.label}
                  ${doc.type && html` · ${typeInfo(doc.type).label}`}
                  ${doc.excerpt && html`<small>${doc.excerpt}</small>`}
                </button>
              </li>`,
          )}
        </ul>`
      }
    </div>
  `
}
