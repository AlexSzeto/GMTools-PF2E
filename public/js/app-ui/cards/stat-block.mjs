// A reference card drawn as a stat block: the shared rules entry block for
// creatures, with the card's illustration and full-frame picture from the
// campaign. See docs/cards.md.
import { html } from 'htm/preact'
import { CreatureBlock } from '../rules/entry-block.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { cardImageSrc } from './card-api.mjs'

/**
 * @param {{ card: object, links?: object }} props
 */
export function StatBlock({ card, links = linkActions }) {
  return html`<${CreatureBlock}
    entry=${card}
    links=${links}
    imageSrc=${cardImageSrc}
  />`
}
