// A list of results the GM clicks to choose one, drawn like a document's
// paragraphs: plain text that takes the hover background, with no border.
// Used for search results; the list scrolls inside a height of a few rows.
import { html } from 'htm/preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css } from '../custom-ui/goober-setup.mjs'
import { currentTheme } from '../custom-ui/theme.mjs'
import { scrollingList } from './scroll-list.mjs'
import { useTooltipHandlers } from '../custom-ui/overlays/tooltip.mjs'

/** How many rows show before the list scrolls. */
export const RESULT_ROWS = 5

function listClass(theme) {
  return css`
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.tiny.gap};
    ${scrollingList(theme)}
  `
}

function itemClass(theme) {
  return css`
    display: block;
    width: 100%;
    text-align: left;
    padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
    border: none;
    border-radius: ${theme.border.radius.small};
    background: transparent;
    cursor: pointer;
    font-family: inherit;
    font-size: ${theme.typography.fontSize.medium};
    color: ${theme.colors.text.primary};
    &:hover,
    &:focus-visible {
      background: ${theme.colors.background.hover};
      outline: none;
    }
    & small {
      display: block;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
  `
}

/**
 * The list. Its height stops at `rows` results, measured from the first
 * one, and the rest scroll inside it. With `fill`, it instead takes all the
 * height its flex column parent has left, and scrolls inside that.
 *
 * @param {{ label: string, rows?: number, fill?: boolean, children: any }}
 *   props - `label` names the list for screen readers; the children are
 *   `ResultItem`s
 */
export function ResultList({
  label,
  rows = RESULT_ROWS,
  fill = false,
  children,
}) {
  const ref = useRef(null)
  const [maxHeight, setMaxHeight] = useState(null)
  const theme = currentTheme.value

  useLayoutEffect(() => {
    if (fill) return
    const first = ref.current?.firstElementChild
    const height = first?.getBoundingClientRect().height ?? 0
    if (!height) return
    const gap = Number.parseFloat(getComputedStyle(ref.current).rowGap) || 0
    setMaxHeight(rows * height + (rows - 1) * gap)
  })

  return html`<ul
    ref=${ref}
    class=${listClass(theme)}
    aria-label=${label}
    data-result-list
    data-fill=${fill ? '' : undefined}
    style=${
      fill
        ? { flex: '1 1 0', minHeight: '0' }
        : {
            // Until a row is measured: about two lines of text per row.
            maxHeight: maxHeight ? `${maxHeight}px` : `${rows * 3.4}em`,
          }
    }
  >
    ${children}
  </ul>`
}

/**
 * One result: a button with its main text and, optionally, a second line.
 *
 * @param {{ onClick: () => void, detail?: string, tooltip?: string,
 *   children: any }} props - `detail` is the smaller second line, cut to
 *   one line; `tooltip` is hover text, shown as a custom-ui hover tooltip
 */
export function ResultItem({ onClick, detail, tooltip, children, ...rest }) {
  const hover = useTooltipHandlers(tooltip)
  return html`<li>
    <button
      type="button"
      class=${itemClass(currentTheme.value)}
      onClick=${onClick}
      ...${hover}
      ...${rest}
    >
      ${children} ${detail && html`<small>${detail}</small>`}
    </button>
  </li>`
}
