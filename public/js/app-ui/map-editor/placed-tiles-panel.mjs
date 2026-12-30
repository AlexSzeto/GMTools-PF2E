/**
 * The Placed Tiles panel of the map editor: the tiles the open map uses
 * against how many the GM owns, in a floating panel opened from the top
 * menu. The page has no panel registry, so it floats and is never docked.
 * It opens at the right, below the top bar, so it never covers the menu
 * entry that closes it.
 */
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { FloatingPanel } from '../../custom-ui/overlays/floating-panel.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, VerticalLayout } from '../../custom-ui/themed-base.mjs'

function usageClass(theme) {
  return css`
    width: 100%;
    border-collapse: collapse;
    font-size: ${theme.typography.fontSize.small};
    & td {
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.small.padding};
      vertical-align: top;
    }
    & td.count {
      white-space: nowrap;
      text-align: right;
      color: ${theme.colors.text.secondary};
    }
    & td.short {
      color: ${theme.colors.danger.background};
    }
  `
}

function bodyClass() {
  return css`
    max-height: 60vh;
    overflow-y: auto;
  `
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
  return html`<${FloatingPanel}
    isOpen=${isOpen}
    onClose=${onClose}
    initialPosition="right"
    width="320px"
    data-placed-tiles
  >
    <${VerticalLayout} gap="small">
      <${H3} style=${{ margin: 0 }}>Placed Tiles<//>
      <div class=${bodyClass()}>${body}</div>
    <//>
  <//>`
}
