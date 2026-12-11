// Column view registry: which component renders a column of a given kind.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { fetchDocumentText } from './campaign-api.mjs'
import { countWords, workspace } from './workspace-state.mjs'

const views = new Map()

/**
 * Sets the component that renders columns of `kind`. It receives
 * `{ column, state, registry, links }`.
 */
export function registerColumnView(kind, component) {
  views.set(kind, component)
}

/** The component registered for `kind`, or a fallback that says so. */
export function getColumnView(kind) {
  return views.get(kind) ?? UnknownView
}

function UnknownView({ column }) {
  return html`<${Caption}>Nothing can show a ${column.target.kind} yet.<//>`
}

const RawText = styled('div')`
  white-space: pre-wrap;
  word-break: break-word;
  font-family: ${() => currentTheme.value.monotype.fontFamily};
  font-size: ${() => currentTheme.value.monotype.fontSize.medium};
  color: ${() => currentTheme.value.colors.text.primary};
`

/**
 * Loads a document's markdown once per path. Reports the word count when the
 * column is the document column.
 */
export function useDocumentText(column, state = workspace) {
  const [result, setResult] = useState({ text: null, error: null })
  const path = column.target.path
  useEffect(() => {
    let live = true
    setResult({ text: null, error: null })
    fetchDocumentText(path)
      .then((text) => {
        if (!live) return
        setResult({ text, error: null })
        if (column.role === 'document') state.wordCount.value = countWords(text)
      })
      .catch((error) => {
        if (!live) return
        setResult({ text: null, error })
        state.notify(`Could not open ${column.title}: ${error.message}`, {
          level: 'error',
        })
      })
    return () => {
      live = false
    }
  }, [path, column.role])
  return result
}

/** Shows a document's raw markdown. `markdown-documents` replaces it. */
function RawDocumentView({ column, state }) {
  const { text, error } = useDocumentText(column, state)
  if (error) return html`<${Caption}>${error.message}<//>`
  if (text === null) return html`<${Caption}>Loading…<//>`
  return html`<${RawText}>${text}<//>`
}

registerColumnView('document', RawDocumentView)
