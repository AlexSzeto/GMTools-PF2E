// An element with hover text, for places that cannot call a hook: Markdown
// renderer functions and the like. Components use useTooltipHandlers or
// tooltipHandlers from custom-ui's tooltip.mjs directly. The app never uses
// native title attributes (no-title-attributes.test.mjs).
import { html } from 'htm/preact'
import { useTooltipHandlers } from '../custom-ui/overlays/tooltip.mjs'

/**
 * Renders `as` (a tag name or component) with `tooltip` as its hover text.
 *
 * @param {{ as?: any, tooltip?: string, children?: any }} props - Every other
 *   prop goes to the element
 * @example
 * html`<${TooltipTarget} as="span" tooltip=${`No document at ${path}`}>
 *   ${text}
 * <//>`
 */
export function TooltipTarget({ as = 'span', tooltip, children, ...rest }) {
  const hover = useTooltipHandlers(tooltip)
  return html`<${as} ...${hover} ...${rest}>${children}<//>`
}
