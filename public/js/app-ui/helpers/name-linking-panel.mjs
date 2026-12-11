// The Link known names helper: lists names of typed documents found unlinked
// in the editor's text; the GM links or skips each one.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import {
  applyLinkSuggestion,
  findLinkSuggestions,
} from '../documents/link-suggestions.mjs'
import { typeInfo } from '../workspace/document-types.mjs'
import { useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  editorPath,
  editorText,
  holdEditor,
  releaseEditor,
  replaceEditorText,
  settleEditor,
} from './editor-targets.mjs'

const LINE_LENGTH = 90

function shorten(line) {
  return line.length > LINE_LENGTH ? `${line.slice(0, LINE_LENGTH - 1)}…` : line
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: min(480px, 85vw);
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      max-height: 55vh;
      overflow-y: auto;
    }
    li {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
      padding: ${theme.spacing.small.padding};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
    li > div {
      display: flex;
      gap: ${theme.spacing.small.gap};
      align-items: center;
      flex-wrap: wrap;
    }
    q {
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
  `
}

/**
 * Panel content.
 *
 * @param {{ target: string, state?: object }} props -
 *   `target` is the editor id the helper was started from
 */
export function NameLinkingPanel({ target, state = workspace }) {
  const documents = useStore(state.documents)
  const [text, setText] = useState(() => editorText(target))
  const [skipped, setSkipped] = useState(() => new Set())
  const [error, setError] = useState(null)
  const theme = currentTheme.value
  const fromPath = editorPath(target)

  useEffect(() => {
    if (!target) return
    holdEditor(target, 'name-linking')
    return () => {
      releaseEditor(target, 'name-linking')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const suggestions = useMemo(
    () =>
      text === null
        ? []
        : findLinkSuggestions(text, documents, fromPath).filter(
            (s) => !skipped.has(s.name),
          ),
    [text, documents, fromPath, skipped],
  )

  const apply = (suggestion, which) => {
    const current = editorText(target)
    if (current === null) {
      setError('The editor this helper came from is closed.')
      return
    }
    // Find the suggestion again in the editor's latest text, in case it
    // changed since the list was made.
    const fresh = findLinkSuggestions(current, documents, fromPath).find(
      (s) => s.name === suggestion.name,
    )
    if (!fresh) {
      setText(current)
      return
    }
    const next = applyLinkSuggestion(current, fresh, fromPath, which)
    replaceEditorText(target, next)
    setText(next)
  }
  const skip = (suggestion) =>
    setSkipped((before) => new Set([...before, suggestion.name]))

  if (text === null) {
    return html`<${Caption} role="alert"
      >Open a document for editing, then ask for link suggestions.<//
    >`
  }
  return html`
    <div class=${panelClass(theme)}>
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${
        suggestions.length === 0
          ? html`<${Caption}
              >No unlinked names of characters, places or other typed
              documents.<//
            >`
          : html`<ul aria-label="Link suggestions">
              ${suggestions.map((s) => {
                const count = s.occurrences.length
                const kind = s.type ? typeInfo(s.type).label : ''
                return html`<li key=${s.name}>
                  <strong>
                    ${s.name}${s.name !== s.label ? ` → ${s.label}` : ''}
                    ${kind && html` · ${kind}`}
                    ${count > 1 && html` · ${count} places`}
                  </strong>
                  <q>${shorten(s.occurrences[0].line)}</q>
                  <div>
                    <${Button}
                      size="small"
                      icon="link"
                      aria-label=${`Link ${s.name}`}
                      onClick=${() => apply(s, 0)}
                      >Link<//
                    >
                    ${
                      count > 1 &&
                      html`<${Button}
                        size="small"
                        color="secondary"
                        aria-label=${`Link all ${s.name}`}
                        onClick=${() => apply(s, 'all')}
                        >Link all<//
                      >`
                    }
                    <${Button}
                      size="small"
                      color="secondary"
                      aria-label=${`Skip ${s.name}`}
                      onClick=${() => skip(s)}
                      >Skip<//
                    >
                  </div>
                </li>`
              })}
            </ul>`
      }
    </div>
  `
}
