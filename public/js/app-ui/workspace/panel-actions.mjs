// The row of action buttons at the top right of a column's view, shared by
// documents, Images and the player display.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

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
