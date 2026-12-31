// Top menu: campaign name (opening the Campaigns modal) and description,
// then the registered menu entries
// as `TOP_MENU` arranges them: buttons, and groups that open a menu.
import { html } from 'htm/preact'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from './context-menu.mjs'
import { TOP_MENU, arrangeMenu } from './menu-layout.mjs'
import { useStore } from './store.mjs'
import { panels } from './panel-registry.mjs'
import { menuShortcuts } from './shortcuts.mjs'
import { workspace } from './workspace-state.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'

const Bar = styled('header')`
  grid-area: menu;
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.large.gap};
  padding: ${() => currentTheme.value.spacing.medium.padding}
    ${() => currentTheme.value.spacing.large.padding};
  background: ${() => currentTheme.value.colors.background.secondary};
  border-bottom: 1px solid ${() => currentTheme.value.colors.border.secondary};
  min-width: 0;
`

const CampaignName = styled('button')`
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  font-family: inherit;
  font-size: ${() => currentTheme.value.typography.fontSize.large};
  font-weight: ${() => currentTheme.value.typography.fontWeight.bold};
  color: ${() => currentTheme.value.colors.text.primary};
  white-space: nowrap;
  &:hover {
    color: ${() => currentTheme.value.colors.primary.hover};
  }
`

const Description = styled('span')`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: ${() => currentTheme.value.typography.fontSize.small};
  color: ${() => currentTheme.value.colors.text.secondary};
`

const Entries = styled('nav')`
  display: flex;
  gap: ${() => currentTheme.value.spacing.small.gap};
`

/** Opens a group's entries in the context menu, under its button, each with
 * the key combination that opens it. */
function openGroup(event, items, keys = menuShortcuts.value) {
  const rect = event.currentTarget.getBoundingClientRect()
  showContextMenu({
    x: rect.left,
    y: rect.bottom + parseFloat(currentTheme.value.spacing.small.gap),
    items: items.map((entry) => ({
      id: entry.id,
      label: entry.label,
      icon: entry.icon,
      run: entry.onClick,
      shortcut: keys[entry.id],
    })),
  })
}

/**
 * @param {{
 *   state?: object,
 *   registry?: object,
 *   onNameClick?: () => void,
 *   nameTooltip?: string,
 *   layout?: readonly object[],
 * }} props - Workspace state and panel registry (default to the app's).
 *   `layout` arranges the entries into buttons and groups (`TOP_MENU`).
 *   Another page (the map editor) passes its own `state` with `campaign` and
 *   `menuEntries` stores, and what a click on the campaign name does there.
 */
export function TopMenu({
  state = workspace,
  registry = panels,
  onNameClick = () => registry.openPanel('campaigns'),
  nameTooltip = 'campaigns',
  layout = TOP_MENU,
}) {
  const campaign = useStore(state.campaign)
  const entries = useStore(state.menuEntries)
  const keys = useStore(menuShortcuts)
  const hover = useTooltipHandlers(nameTooltip)
  return html`
    <${Bar}>
      <${CampaignName}
        ...${hover}
        data-campaign-name
        aria-haspopup=${nameTooltip === 'campaigns' ? 'dialog' : undefined}
        onClick=${onNameClick}
        >${campaign?.name ?? 'GMTools'}<//
      >
      <${Description}>${campaign?.description ?? ''}<//>
      <${Entries}>
        ${arrangeMenu(entries, layout).map(({ entry, group, items }) =>
          entry
            ? html`<${Button}
                key=${entry.id}
                size="small"
                icon=${entry.icon}
                color="transparent"
                tooltip=${keys[entry.id]}
                onClick=${entry.onClick}
                >${entry.label}<//
              >`
            : html`<${Button}
                key=${group.id}
                size="small"
                icon=${group.icon}
                color="transparent"
                aria-haspopup="menu"
                data-menu-group=${group.id}
                onClick=${(event) => openGroup(event, items, keys)}
                >${group.label}<//
              >`,
        )}
      <//>
    <//>
  `
}
