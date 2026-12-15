// A document column's save status, in its header: Saved, Saving…, Unsaved or
// Offline, as plain text (DM Tools shows statuses without pills).
import { html } from 'htm/preact'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { useStore } from '../workspace/store.mjs'
import { documentSessionFor } from './document-session.mjs'

/** The words shown for each save status. */
export const SAVE_STATUS_TEXT = {
  saved: 'Saved',
  saving: 'Saving…',
  unsaved: 'Unsaved',
  offline: 'Offline',
}

/** What each status means, for its tooltip. */
const SAVE_STATUS_HELP = {
  saved: 'Every change is saved on the server.',
  saving: 'Saving your latest changes…',
  unsaved: 'Some changes are not saved yet.',
  offline:
    'The server cannot be reached. Your changes stay here and save when it answers again.',
}

/**
 * @param {{ column: object, state: object }} props
 */
export function SaveStatus({ column, state }) {
  const session = documentSessionFor(state)
  const { status, message } = useStore(session.statusFor(column.target.path))
  const help = message
    ? `${SAVE_STATUS_HELP[status]} (${message})`
    : SAVE_STATUS_HELP[status]
  return html`<${Caption}
    role="status"
    aria-live="polite"
    title=${help}
    data-save-status=${status}
    style=${{ margin: 0, whiteSpace: 'nowrap' }}
    >${SAVE_STATUS_TEXT[status]}<//
  >`
}
