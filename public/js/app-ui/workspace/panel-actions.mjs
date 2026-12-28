// The row of action buttons at the top right of a column's view, shared by
// documents, Images and the player display, and the menu button in it.
import { html } from 'htm/preact'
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
 * The menu button at the top right of a panel, as documents have: an icon
 * only, opening its items under it with the right edges lined up.
 *
 * @param {{ label: string, items: object[] | (() => object[]) }} props -
 *   `items` are context menu items (`{ id, label, icon, run }`)
 */
export function PanelMenuButton({ label, items, ...rest }) {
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
    color="secondary"
    aria-label=${label}
    aria-haspopup="menu"
    tooltip=${label}
    onClick=${open}
    ...${rest}
  />`
}
