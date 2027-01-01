// The row of action buttons at the top right of a column's view, shared by
// documents, Images and the player display, and the menu button in it. A
// panel's favorite and menu go in its header bar instead (`HeaderActions`).
import { html } from 'htm/preact'
import { createContext } from 'preact'
import { createPortal } from 'preact/compat'
import { useContext } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from './context-menu.mjs'

function actionsClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: ${theme.spacing.small.gap};
  `
}

/**
 * @param {{ children: any, label?: string }} props - `label` names the row for
 *   assistive technology (default "Actions")
 */
export function PanelActions({ children, label = 'Actions', ...rest }) {
  return html`<div
    class=${actionsClass(currentTheme.value)}
    role="toolbar"
    aria-label=${label}
    data-panel-actions
    ...${rest}
  >
    ${children}
  </div>`
}

/**
 * The header bar's slot for the panel's own buttons (`columns.mjs` provides
 * it around a workspace panel's view): the element, `null` until it mounts,
 * or `undefined` where there is no header (a modal, a Card Grid card).
 */
export const HeaderActionsContext = createContext(undefined)

/** Whether a view is drawn in a workspace panel with a header bar. */
export function useInHeader() {
  return useContext(HeaderActionsContext) !== undefined
}

/**
 * A panel's favorite and menu buttons: in a workspace panel they are drawn in
 * its header bar, between the float/split (or dock) buttons and Close;
 * anywhere else, as a `PanelActions` row at the top of the view.
 *
 * @param {{ children: any, label?: string }} props
 */
export function HeaderActions({ children, label = 'Actions', ...rest }) {
  const slot = useContext(HeaderActionsContext)
  if (slot === undefined) {
    return html`<${PanelActions} label=${label} ...${rest}>${children}<//>`
  }
  if (!slot) return null
  return createPortal(children, slot)
}

/**
 * The menu button at the top right of a panel, as documents have: an icon
 * only, opening its items under it with the right edges lined up.
 *
 * @param {{ label: string, items: object[] | (() => object[]) }} props -
 *   `items` are context menu items (`{ id, label, icon, run }`)
 */
export function PanelMenuButton({ label, items, ...rest }) {
  const inHeader = useInHeader()
  const open = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    showContextMenu({
      x: rect.right,
      y: rect.bottom + parseFloat(currentTheme.value.spacing.small.gap),
      align: 'right',
      items: typeof items === 'function' ? items() : items,
    })
  }
  return html`<${Button}
    type="button"
    size="small"
    icon="menu"
    color=${inHeader ? 'transparent' : 'secondary'}
    aria-label=${label}
    aria-haspopup="menu"
    tooltip=${label}
    onClick=${open}
    ...${rest}
  />`
}

/**
 * A panel's favorite heart: `primary` while it is a favorite; otherwise
 * `transparent` in the header bar (like the header's own buttons), or
 * `secondary` elsewhere.
 *
 * @param {{ favorite: boolean, onToggle: () => void, label?: string }} props
 */
export function PanelFavoriteButton({
  favorite,
  onToggle,
  label = 'Favorite',
  ...rest
}) {
  const inHeader = useInHeader()
  return html`<${Button}
    type="button"
    size="small"
    icon="heart"
    color=${favorite ? 'primary' : inHeader ? 'transparent' : 'secondary'}
    aria-pressed=${favorite}
    aria-label=${label}
    tooltip=${favorite ? 'remove from favorites' : 'add to favorites'}
    onClick=${onToggle}
    ...${rest}
  />`
}
