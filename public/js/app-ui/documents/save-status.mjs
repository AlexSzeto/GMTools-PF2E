// A document column's save status, in its header (and the open battle
// map's, in the map editor's Maps header): an icon for Saved,
// Saving, Unsaved, Failed or Offline. The word is its accessible name and the
// help text its tooltip. Failed and Offline are drawn in the danger colour so
// they are noticed; the rest stay quiet in the secondary text colour.
import { html } from 'htm/preact'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { useStore } from '../workspace/store.mjs'
import { documentSessionFor } from './document-session.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'

/** The word for each save status, read out and used as the icon's label. */
export const SAVE_STATUS_TEXT = {
  saved: 'Saved',
  saving: 'Saving…',
  unsaved: 'Unsaved',
  failed: 'Save failed',
  offline: 'Offline',
}

/** The `ICON_MAP` key drawn for each save status. */
export const SAVE_STATUS_ICON = {
  saved: 'check-circle',
  saving: 'sync',
  unsaved: 'dots-circle',
  failed: 'exclamation-circle',
  offline: 'unlink',
}

/** What each status means, for its tooltip. */
const SAVE_STATUS_HELP = {
  saved: 'Every change is saved on the server.',
  saving: 'Saving your latest changes…',
  unsaved: 'Your latest changes save in a moment.',
  failed: 'Your changes could not be saved.',
  offline:
    'The server cannot be reached. Your changes stay here and save when it answers again.',
}

/** Statuses that need the GM's attention, drawn in the danger colour. */
const ALERT_STATUSES = ['failed', 'offline']

/** The icon colour for a status: danger for failed or offline, else secondary text. */
export function saveStatusColor(status, theme) {
  return ALERT_STATUSES.includes(status)
    ? theme.colors.danger.background
    : theme.colors.text.secondary
}

/**
 * The save status icon, with the status word as its accessible name and its
 * meaning (and `message`, when there is one) as its tooltip. Documents and
 * battle maps both show it.
 *
 * @param {{ status: 'saved'|'saving'|'unsaved'|'failed'|'offline', message?: string }} props
 */
export function SaveStatusIcon({ status, message = '' }) {
  const theme = useStore(currentTheme)
  const help = message
    ? `${SAVE_STATUS_HELP[status]} (${message})`
    : SAVE_STATUS_HELP[status]
  const hover = useTooltipHandlers(help)
  return html`<span
    role="status"
    aria-live="polite"
    aria-label=${SAVE_STATUS_TEXT[status]}
    ...${hover}
    data-save-status=${status}
    style=${{ display: 'inline-flex', alignItems: 'center' }}
  >
    <${Icon}
      name=${SAVE_STATUS_ICON[status]}
      size="18px"
      color=${saveStatusColor(status, theme)}
      aria-hidden="true"
    />
  </span>`
}

/**
 * @param {{ column: object, state: object }} props
 */
export function SaveStatus({ column, state }) {
  const session = documentSessionFor(state)
  const { status, message } = useStore(session.statusFor(column.target.path))
  return html`<${SaveStatusIcon} status=${status} message=${message} />`
}
