/**
 * The Labels layer's list, in the map editor's right-hand column: every
 * label on the open map, its text over "(x, y) · font". A click centres the
 * map on the label; a right-click lists its actions, as on the map.
 */
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { labelMenuItems } from './map-labels.mjs'
import { labelSummary, labelsOf } from './map-model.mjs'

function panelClass() {
  return css`
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  `
}

/**
 * @param {{
 *   map: object|null,
 *   onChange: (map: object) => void,
 *   onCenter: (label: object) => void,
 * }} props - `onChange` hears a font change or a delete; `onCenter` is
 *   asked to centre the map on a label.
 */
export function LabelsPanel({ map, onChange, onCenter }) {
  if (!map) {
    return html`<${Caption}>Open a map to see its labels.<//>`
  }
  const labels = labelsOf(map)
  if (labels.length === 0) {
    return html`<${Caption} data-no-labels
      >No labels yet. Click the map to add one.<//
    >`
  }
  return html`<div class=${panelClass()} data-labels-panel>
    <${ResultList} label="Labels" fill>
      ${labels.map(
        (label, index) =>
          html`<${ResultItem}
            key=${index}
            detail=${labelSummary(label)}
            data-label-row=${index}
            onClick=${() => onCenter(label)}
            onContextMenu=${(event) => {
              event.preventDefault()
              showContextMenu({
                x: event.clientX,
                y: event.clientY,
                items: labelMenuItems(map, index, onChange),
              })
            }}
            >${label.text}<//
          >`,
      )}
    <//>
  </div>`
}
