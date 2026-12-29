// Footer: the current session (opening the Sessions modal) and the open
// layout (opening the Layouts modal), word count, open column count and
// the latest notification.
import { html } from 'htm/preact'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { panels } from './panel-registry.mjs'
import { useStore } from './store.mjs'
import { columnGroups, workspace } from './workspace-state.mjs'

const Bar = styled('footer')`
  grid-area: footer;
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.large.gap};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.large.padding};
  background: ${() => currentTheme.value.colors.background.secondary};
  border-top: 1px solid ${() => currentTheme.value.colors.border.secondary};
  font-size: ${() => currentTheme.value.typography.fontSize.small};
  color: ${() => currentTheme.value.colors.text.secondary};
  min-width: 0;
`

const Notice = styled('span')`
  flex: 1;
  min-width: 0;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const LEVEL_COLOR = {
  error: () => currentTheme.value.colors.danger.background,
  warning: () => currentTheme.value.colors.warning.background,
  success: () => currentTheme.value.colors.success.background,
}

/** `1 word` / `3 words`. */
export function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** `14:05` in the viewer's locale. */
export function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/**
 * @param {{ state?: object, registry?: object, children?: any }} props -
 *   `children` render between the counts and the notification (later
 *   features add a tray there)
 */
export function Footer({ state = workspace, registry = panels, children }) {
  const words = useStore(state.wordCount)
  const columns = useStore(state.columns)
  const notifications = useStore(state.notifications)
  const session = useStore(state.campaignSession)
  const layout = useStore(state.campaignLayout)
  const latest = notifications[notifications.length - 1]
  const color = latest && LEVEL_COLOR[latest.level]?.()
  return html`
    <${Bar}>
      ${
        session &&
        html`<${Button}
          size="tiny"
          color="transparent"
          icon="calendar"
          tooltip="sessions"
          aria-haspopup="dialog"
          data-session-button
          onClick=${() => registry.openPanel('sessions')}
          >${session.name}<//
        >`
      }
      ${
        layout &&
        html`<${Button}
          size="tiny"
          color="transparent"
          icon=${layout.locked ? 'lock' : 'layers'}
          tooltip=${layout.locked ? 'layouts (this one is locked)' : 'layouts'}
          aria-haspopup="dialog"
          data-layout-button
          data-locked=${layout.locked ? '' : undefined}
          onClick=${() => registry.openPanel('layouts')}
          >${layout.name}<//
        >`
      }
      <span>${plural(words, 'word')}</span>
      <span>${plural(columnGroups(columns).length, 'column')} open</span>
      ${children}
      <${Notice} style=${color ? { color } : undefined}>
        ${latest ? `${formatTime(latest.time)}  ${latest.message}` : ''}
      <//>
    <//>
  `
}
