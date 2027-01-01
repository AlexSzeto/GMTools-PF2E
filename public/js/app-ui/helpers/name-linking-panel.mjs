// Link known names: lists names of typed documents found unlinked in a
// document's text; the GM links or skips each one. Opened from the
// document's actions, it works on the whole document.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { scrollingList } from '../scroll-list.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { documentSessionFor } from '../documents/document-session.mjs'
import {
  applyLinkSuggestion,
  findLinkSuggestions,
} from '../documents/link-suggestions.mjs'
import { typeInfo } from '../workspace/document-types.mjs'
import { useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { ErrorPanel } from '../error-panel.mjs'

const LINE_LENGTH = 90

function shorten(line) {
  return line.length > LINE_LENGTH ? `${line.slice(0, LINE_LENGTH - 1)}…` : line
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      max-height: 55vh;
      ${scrollingList(theme)}
    }
    li {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
      padding: ${theme.spacing.small.padding};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
    q {
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
  `
}

/**
 * Modal content.
 *
 * @param {{ path: string, state?: object }} props - `path` is the document
 *   whose names are linked
 */
export function NameLinkingPanel({ path, state = workspace }) {
  const session = documentSessionFor(state)
  const documents = useStore(state.documents)
  const { text, error } = useStore(session.storeFor(path))
  const [skipped, setSkipped] = useState(() => new Set())
  const theme = currentTheme.value

  useEffect(() => {
    session.load(path).catch(() => {})
  }, [path])

  const suggestions = useMemo(
    () =>
      text === null
        ? []
        : findLinkSuggestions(text, documents, path).filter(
            (s) => !skipped.has(s.name),
          ),
    [text, documents, path, skipped],
  )

  const apply = (suggestion, which) => {
    const current = session.storeFor(path).value.text
    if (current === null) return
    // Find the suggestion again in the latest text, in case it changed since
    // the list was made.
    const fresh = findLinkSuggestions(current, documents, path).find(
      (s) => s.name === suggestion.name,
    )
    if (!fresh) return
    session.update(path, applyLinkSuggestion(current, fresh, path, which))
  }
  const skip = (suggestion) =>
    setSkipped((before) => new Set([...before, suggestion.name]))

  if (error) return html`<${ErrorPanel} error=${error} />`
  if (text === null) return html`<${Caption}>Loading…<//>`
  return html`
    <div class=${panelClass(theme)}>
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
                  <${HorizontalLayout} gap="small" justifyContent="flex-end">
                    <${Button}
                      size="small"
                      icon="link"
                      aria-label=${`Link ${s.name}`}
                      onClick=${() => apply(s, 0)}
                      >Link<//
                    >
                    <${Button}
                      size="small"
                      color="secondary"
                      icon="select-all"
                      aria-label=${`Link all ${s.name}`}
                      tooltip=${count > 1 ? undefined : 'only one place to link'}
                      disabled=${count < 2}
                      onClick=${() => apply(s, 'all')}
                      >Link All<//
                    >
                    <${Button}
                      size="small"
                      color="secondary"
                      icon="skip-next"
                      aria-label=${`Skip ${s.name}`}
                      onClick=${() => skip(s)}
                      >Skip<//
                    >
                  <//>
                </li>`
              })}
            </ul>`
      }
    </div>
  `
}
