/**
 * The Tiles Inventory panel of the map editor: the tiles the open map uses
 * against how many the GM owns, in a floating panel opened from the top
 * menu. It is drawn like the workspace's floating panels (`FloatingWindow`
 * in workspace/columns.mjs), with no Dock: the page has no columns to dock
 * it in. It opens at the right, below the top bar, so it never covers the
 * menu entry that closes it.
 */
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { FloatingWindow } from '../workspace/columns.mjs'

function usageClass(theme) {
  return css`
    width: 100%;
    border-collapse: collapse;
    font-size: ${theme.typography.fontSize.small};
    & td {
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.small.padding};
      vertical-align: top;
      text-align: left;
    }
    & td.count {
      white-space: nowrap;
      color: ${theme.colors.text.secondary};
    }
    & td.short {
      color: ${theme.colors.danger.background};
    }
  `
}

/** The panel's width, in px. */
const WIDTH = 320

/** Where it first appears: at the right, below the top bar. */
function startAt() {
  return {
    left: Math.max(0, (window.innerWidth || 0) - WIDTH - 24),
    top: 96,
  }
}

/** "used 4 of 6", and what is short or missing. */
export function usageNote(row) {
  if (row.missing) return { count: `used ${row.used}`, short: 'missing' }
  const short = row.used - row.owned
  return {
    count: `used ${row.used} of ${row.owned}`,
    short: short > 0 ? `short ${short}` : '',
  }
}

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   mapOpen?: boolean,
 *   usage?: object[],
 * }} props - `usage` is the open map's (`usage()` in map-model.mjs);
 *   `mapOpen` is false when no map is open.
 */
export function PlacedTilesPanel({
  isOpen,
  onClose,
  mapOpen = false,
  usage = [],
}) {
  if (!isOpen) return null
  const theme = currentTheme.value
  let body
  if (!mapOpen) {
    body = html`<${Caption} style=${{ margin: 0 }}>No map is open.<//>`
  } else if (usage.length === 0) {
    body = html`<${Caption} style=${{ margin: 0 }}
      >No tiles on this map yet.<//
    >`
  } else {
    body = html`<table class=${usageClass(theme)}>
      <tbody>
        ${usage.map((row) => {
          const note = usageNote(row)
          return html`<tr key=${row.tile} data-usage=${row.tile}>
            <td>${row.name}</td>
            <td class="count">${note.count}</td>
            <td class="count short">${note.short}</td>
          </tr>`
        })}
      </tbody>
    </table>`
  }
  return html`<${FloatingWindow}
    title="Tiles Inventory"
    onClose=${onClose}
    width=${WIDTH}
    start=${startAt()}
    data-placed-tiles
  >
    ${body}
  <//>`
}
