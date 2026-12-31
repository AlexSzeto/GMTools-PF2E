/**
 * Which map content shows: the tiles' wall edges, the props and the labels.
 * The view (top down and at 45°) and exported pictures follow it, and
 * content that is hidden cannot be edited on the map. The choice is kept
 * between visits.
 */
import { html } from 'htm/preact'
import { Button } from '../../custom-ui/io/button.mjs'
import { AnchoredPopup } from './anchored-popup.mjs'

/** Where the visibility is kept between visits. */
export const VISIBILITY_KEY = 'gmtools.mapEditor.visibility'

/** Where the old Show Edges choice was kept; read once for the default. */
export const OLD_SHOW_EDGES_KEY = 'gmtools.mapEditor.showEdges'

/** The content types, in the panel's order. */
export const VISIBILITY_ITEMS = Object.freeze([
  { id: 'edges', label: 'Edges' },
  { id: 'props', label: 'Props' },
  { id: 'labels', label: 'Labels' },
])

/**
 * The kept visibility, `{ edges, props, labels }`: props and labels show
 * unless hidden, and edges follow the old Show Edges choice until set.
 */
export function savedVisibility(storage = globalThis.localStorage) {
  let kept = null
  let oldEdges = false
  try {
    kept = JSON.parse(storage?.getItem?.(VISIBILITY_KEY) ?? 'null')
    oldEdges = storage?.getItem?.(OLD_SHOW_EDGES_KEY) === 'true'
  } catch {
    // No storage, or a value that is not JSON: the defaults.
  }
  const flag = (key, fallback) =>
    typeof kept?.[key] === 'boolean' ? kept[key] : fallback
  return {
    edges: flag('edges', oldEdges),
    props: flag('props', true),
    labels: flag('labels', true),
  }
}

/** Keep `visibility` for the next visit. */
export function keepVisibility(visibility, storage = globalThis.localStorage) {
  try {
    storage?.setItem?.(VISIBILITY_KEY, JSON.stringify(visibility))
  } catch {
    // Private browsing can refuse storage; the choice still applies now.
  }
}

const NONE = Object.freeze([])

/** `map` as it shows: without its props or labels while they are hidden. */
export function visibleMap(map, visibility) {
  if (!map) return map
  if (visibility.props && visibility.labels) return map
  return {
    ...map,
    ...(visibility.props ? {} : { props: NONE }),
    ...(visibility.labels ? {} : { labels: NONE }),
  }
}

/** Whether the open layer's content is hidden (Props or Labels). */
export function layerHidden(layer, visibility) {
  return (
    (layer === 'props' && !visibility.props) ||
    (layer === 'labels' && !visibility.labels)
  )
}

/**
 * The Visibility pop-up: Edges, Props and Labels, each with an eye while it
 * shows and a struck-out eye while hidden; a click flips one and the panel
 * stays open.
 *
 * @param {{
 *   anchor: Element|null,
 *   visibility: { edges: boolean, props: boolean, labels: boolean },
 *   onChange: (next: object) => void,
 *   onClose: () => void,
 * }} props
 */
export function VisibilityPanel({ anchor, visibility, onChange, onClose }) {
  return html`<${AnchoredPopup}
    anchor=${anchor}
    onClose=${onClose}
    width=${160}
    height=${130}
    align="right"
    role="group"
    aria-label="visibility"
    data-visibility-panel
  >
    ${VISIBILITY_ITEMS.map(
      (item) =>
        html`<${Button}
          key=${item.id}
          size="small"
          widthScale="full"
          color="transparent"
          icon=${visibility[item.id] ? 'eye' : 'eye-slash'}
          aria-pressed=${visibility[item.id] ? 'true' : 'false'}
          data-visibility=${item.id}
          onClick=${() =>
            onChange({ ...visibility, [item.id]: !visibility[item.id] })}
          >${item.label}<//
        >`,
    )}
  <//>`
}
