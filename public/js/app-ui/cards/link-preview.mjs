// Link previews: hovering a link to a homebrew or a rules entry shows that
// entry's condensed card in the tooltip, 200px wide (the one condensed card
// format). A document link card alone in its paragraph is the card already
// and has no preview.
import { html } from 'htm/preact'
import { useContext, useRef } from 'preact/hooks'
import { TooltipContext } from '../../custom-ui/overlays/tooltip.mjs'
import { CondensedLinkCard, loadLinkShown } from '../documents/link-card.mjs'
import { CONDENSED_CARD_WIDTH } from './condensed-card.mjs'

/**
 * Hover handlers that preview a link's target. The entry is asked for when
 * the pointer enters, and the tooltip is shown once it has arrived (while the
 * pointer is still there), so the tooltip measures the finished card.
 *
 * @param {{ kind: string, path: string }|null} target - A `card` or `rules`
 *   target; null for none
 * @param {object} [links] - Link actions, for the description's own links
 * @returns {{ onMouseEnter?: Function, onMouseLeave?: Function }}
 */
export function useLinkPreview(target, links) {
  const tip = useContext(TooltipContext)
  const hovering = useRef(0)
  if (!tip || !target) return {}
  return {
    onMouseEnter: (event) => {
      const hover = ++hovering.current
      const { clientX, clientY, currentTarget } = event
      loadLinkShown(target)
        .then((shown) => {
          if (hover !== hovering.current) return
          tip.show(
            html`<${CondensedLinkCard}
              shown=${shown}
              links=${links}
              data-link-preview=${`${target.kind}:${target.path}`}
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
