// A card or rules entry shown in full inside a document, written as an
// inline image (`![Dagon](card:Dagon)`). Several in one paragraph sit side
// by side. Each drags like a card in the Cards panel, and a right-click lists
// its actions.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  ReferenceBlock,
  referenceTarget,
  referenceTitle,
} from './reference-block.mjs'
import { endReferenceDrag, startReferenceDrag } from './reference-drag.mjs'
import { withCardMenu } from './editable-card.mjs'

/** How wide a card in a document is. */
export const EMBED_WIDTH = '340px'

function embedClass(theme) {
  return css`
    display: inline-block;
    vertical-align: top;
    box-sizing: border-box;
    width: min(${EMBED_WIDTH}, 100%);
    margin: 0 ${theme.spacing.medium.gap} ${theme.spacing.medium.gap} 0;
    padding: ${theme.spacing.medium.padding};
    border: ${theme.border.width} ${theme.border.style}
      ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    background: ${theme.colors.background.secondary};
    text-align: left;
    white-space: normal;
    cursor: grab;
    /* A card dropped on this one goes to its right. */
    outline: ${dropAreaBorder(theme, false)};
    outline-offset: 2px;
    &[data-drop-after] {
      outline: ${dropAreaBorder(theme, true)};
    }
  `
}

/**
 * @param {{ item: { kind: 'card'|'rules', path: string }, links?: object,
 *   renderCard?: (card: object) => any, dropAfter?: boolean }} props
 */
export function ReferenceEmbed({
  item,
  links = linkActions,
  renderCard,
  ...rest
}) {
  const title = referenceTitle(item)
  const menu = (event) => {
    if (event.defaultPrevented) return
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: withCardMenu(event, links.getLinkActions(referenceTarget(item))),
    })
  }
  return html`<div
    class=${embedClass(currentTheme.value)}
    data-reference-embed=${`${item.kind}:${item.path}`}
    draggable="true"
    title="Drag to place a copy; right-click for more"
    ondragstart=${(event) => {
      event.stopPropagation()
      startReferenceDrag(event, { ...item, name: title })
    }}
    ondragend=${endReferenceDrag}
    onContextMenu=${menu}
    ...${rest}
  >
    <${ReferenceBlock} item=${item} links=${links} renderCard=${renderCard} />
  </div>`
}

/**
 * The `embed` a link scheme registers: draws a `card:` or `rules:` link
 * written as an image as the full card.
 *
 * @param {'card'|'rules'} kind
 * @param {{ renderCard?: (card: object) => any }} [options]
 */
export function referenceEmbed(kind, { renderCard } = {}) {
  return ({ token, target, links }) =>
    html`<${ReferenceEmbed}
      key=${token.key}
      item=${{ kind, path: target.path }}
      links=${links}
      renderCard=${renderCard}
    />`
}
