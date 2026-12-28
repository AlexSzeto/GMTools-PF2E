// The standard behaviour of an image shown in the UI: a click views it full
// size, a right-click lists the image actions (View full size, Edit details,
// Show as background / on the left / on the right, and any others registered
// for `image` targets), and dragging it carries it to the player display or
// into a document. A new place that shows a library image uses these, so it
// behaves like every other image.
import { html } from 'htm/preact'
import { TooltipTarget } from '../tooltip-target.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { endImageDrag, startImageDrag } from './image-drag.mjs'

/**
 * Props that give an element the standard image behaviour, for the library
 * image at `path` (relative to the campaign's `images/` folder). With no
 * path, there is nothing to act on and it returns no props.
 *
 * @param {string} path
 * @param {{ label?: string, links?: object, onView?: () => void,
 *   extraMenuItems?: object[] }} [options] - `label` names the image (the
 *   preview's title and the dragged image's label); `onView` replaces what a
 *   click does; `extraMenuItems` come after the image actions in the menu
 * @returns {object}
 */
export function imageActionProps(
  path,
  { label = '', links = linkActions, onView, extraMenuItems = [] } = {},
) {
  // Not a library image (a web address, card art): nothing to act on.
  if (!path) return {}
  const target = { kind: 'image', path }
  return {
    'data-target': `image:${path}`,
    draggable: 'true',
    ondragstart: (event) => startImageDrag(event, { path, label }),
    ondragend: endImageDrag,
    onClick: () => {
      if (onView) onView()
      else links.viewTarget(target, { title: label || undefined })
    },
    onContextMenu: (event) => {
      event.preventDefault()
      showContextMenu({
        x: event.clientX,
        y: event.clientY,
        items: [...links.getLinkActions(target), ...extraMenuItems],
      })
    },
  }
}

/**
 * An `<img>` of a library image with the standard image behaviour and its
 * label as hover text.
 *
 * @param {{ path: string, src: string, label?: string, tooltip?: string,
 *   links?: object, onView?: () => void, extraMenuItems?: object[] }} props -
 *   Every other prop (class, alt…) goes to the `<img>`
 */
export function ImageActionsImg({
  path,
  src,
  label = '',
  tooltip,
  links,
  onView,
  extraMenuItems,
  alt = label,
  ...rest
}) {
  return html`<${TooltipTarget}
    as="img"
    src=${src}
    alt=${alt}
    tooltip=${tooltip ?? label}
    ...${imageActionProps(path, { label, links, onView, extraMenuItems })}
    ...${rest}
  />`
}
