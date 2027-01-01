// Document link previews: hovering a link to a campaign document shows a
// condensed card of it in the tooltip, as homebrew and rules links show
// theirs (`cards/link-preview.mjs`): the title on one line, cut with "…",
// the document type at the right end of that row, then the first eight lines
// of its text, with headings and images left out.
import { html } from 'htm/preact'
import { useContext, useRef } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { TooltipContext } from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  CONDENSED_CARD_WIDTH,
  CondensedCard,
} from '../cards/condensed-card.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { documentSessionFor } from './document-session.mjs'

/** A line that is only a heading (`# Title`, or a `===`/`---` underline). */
const HEADING = /^\s{0,3}(#{1,6}(\s|$)|=+\s*$|-+\s*$)/

/**
 * The text a document preview shows: one line per paragraph or list item,
 * with the front matter, headings, images (inline, reference and HTML),
 * HTML comments, fences, table rules and blank lines left out, and links and
 * emphasis reduced to their text.
 *
 * @param {string} text - The document's markdown
 * @returns {string[]}
 */
export function documentExcerpt(text) {
  let body = String(text ?? '')
  // Front matter: a block between `---` lines at the very top.
  body = body.replace(/^---\r?\n[\s\S]*?\r?\n---[^\n]*(\r?\n|$)/, '')
  body = body.replace(/<!--[\s\S]*?-->/g, '')
  const lines = []
  let paragraph = []
  const flush = () => {
    if (paragraph.length) lines.push(paragraph.join(' '))
    paragraph = []
  }
  for (const raw of body.split(/\r?\n/)) {
    if (HEADING.test(raw) || /^\s*(```|~~~)/.test(raw)) {
      flush()
      continue
    }
    let line = raw
      // Images, inline and by reference, and <img> tags.
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/!\[[^\]]*\]\[[^\]]*\]/g, '')
      .replace(/<img\b[^>]*>/gi, '')
      // Links keep their text: [text](href), [text][ref], <url>.
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
      // Reference definitions say nothing.
      .replace(/^\s*\[[^\]]+\]:\s*\S.*$/, '')
      // Emphasis and code marks.
      .replace(/(\*\*|__|\*|_|`|~~)(?=\S)([^*_`~]*?\S)\1/g, '$2')
      // Quote marks, table rules and pipes.
      .replace(/^\s*>\s?/, '')
      .replace(/^\s*\|?\s*:?-{3,}.*$/, '')
      .trim()
    const item = /^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?(.*)$/.exec(line)
    if (!line) {
      flush()
    } else if (item) {
      flush()
      if (item[3].trim()) lines.push(item[3].trim())
    } else {
      line = line.replace(/^\|\s*|\s*\|$/g, '').replace(/\s*\|\s*/g, ' · ')
      if (line) paragraph.push(line)
    }
  }
  flush()
  return lines
}

function previewClass(theme) {
  return css`
    /* The title stays on one line, cut with an ellipsis; the type keeps
       its room at the right end. */
    & .heading {
      align-items: baseline;
    }
    & .heading > .name {
      display: block;
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    & .heading > .type {
      flex: none;
      font-size: ${theme.typography.fontSize.small};
      font-weight: ${theme.typography.fontWeight.normal};
      color: ${theme.colors.text.secondary};
    }
  `
}

/**
 * A document as a condensed card: its title and type, then its first eight
 * lines.
 *
 * @param {{ name: string, type?: string, lines: string[] }} props - other
 *   props go on the card
 */
export function DocumentPreviewCard({ name, type = '', lines, ...rest }) {
  const theme = currentTheme.value
  return html`<${CondensedCard}
    name=${name}
    type=${type}
    class=${previewClass(theme)}
    ...${rest}
  >
    ${
      lines.length > 0 &&
      html`<div class="excerpt" data-condensed-excerpt>
        ${lines.map((line) => html`<p>${line}</p>`)}
      </div>`
    }
  <//>`
}

/**
 * Hover handlers that preview a document: its text is loaded through the
 * document session (shared with any panel showing it) when the pointer
 * enters, and the card shows once it has arrived, while the pointer is
 * still there.
 *
 * @param {{ path: string, label: string, type?: string }|null} doc - The
 *   document, from the document list; null for none
 * @param {object} [state] - Workspace state
 * @returns {{ onMouseEnter?: Function, onMouseLeave?: Function }}
 */
export function useDocumentPreview(doc, state = workspace) {
  const tip = useContext(TooltipContext)
  const hovering = useRef(0)
  if (!tip || !doc) return {}
  return {
    onMouseEnter: (event) => {
      const hover = ++hovering.current
      const { clientX, clientY, currentTarget } = event
      documentSessionFor(state)
        .load(doc.path)
        .then((text) => {
          if (hover !== hovering.current) return
          tip.show(
            html`<${DocumentPreviewCard}
              name=${doc.label}
              type=${doc.type ?? ''}
              lines=${documentExcerpt(text)}
              data-link-preview=${`document:${doc.path}`}
            />`,
            clientX,
            clientY,
            currentTarget,
            { width: CONDENSED_CARD_WIDTH, bare: true },
          )
        })
        .catch(() => {})
    },
    onMouseLeave: () => {
      hovering.current++
      tip.hide()
    },
  }
}
