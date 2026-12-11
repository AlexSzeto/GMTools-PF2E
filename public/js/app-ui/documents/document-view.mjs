// The formatted document view: each snippet rendered as markdown.
import { html } from 'htm/preact'
import { useMemo } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { useDocumentText } from '../workspace/column-views.mjs'
import { documentRenderers } from './document-renderers.mjs'
import { openImage } from './image-panel.mjs'
import { splitSnippets } from './snippets.mjs'

function snippetClass(theme) {
  return css`
    padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
    margin: 0 -${theme.spacing.medium.padding};
    border-radius: ${theme.border.radius.small};
    & + & {
      margin-top: ${theme.spacing.small.gap};
    }
  `
}

/**
 * One snippet, formatted.
 *
 * @param {{ snippet: { text: string }, index: number, renderers: object, children?: any }} props
 */
export function Snippet({ snippet, index, renderers, ...rest }) {
  return html`
    <div
      class=${snippetClass(currentTheme.value)}
      data-snippet=${index}
      ...${rest}
    >
      <${Markdown} content=${snippet.text} renderers=${renderers} />
    </div>
  `
}

/**
 * Formatted snippets of a document's text.
 *
 * @param {{ text: string, registry?: object }} props
 */
export function FormattedDocument({ text, registry }) {
  const snippets = useMemo(() => splitSnippets(text), [text])
  const renderers = useMemo(
    () =>
      documentRenderers({
        onImage: (src, alt) => registry && openImage(registry, src, alt),
      }),
    [registry],
  )
  if (snippets.length === 0)
    return html`<${Caption}>This document is empty.<//>`
  return html`${snippets.map(
    (snippet, index) =>
      html`<${Snippet}
        key=${`${index}:${snippet.start}`}
        snippet=${snippet}
        index=${index}
        renderers=${renderers}
      />`,
  )}`
}

/** Column view for `document` targets. */
export function DocumentView({ column, state, registry }) {
  const { text, error } = useDocumentText(column, state)
  if (error) return html`<${Caption}>${error.message}<//>`
  if (text === null) return html`<${Caption}>Loading…<//>`
  return html`<${FormattedDocument} text=${text} registry=${registry} />`
}
