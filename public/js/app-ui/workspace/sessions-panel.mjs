// The Sessions modal: the current campaign's sessions in play order, as a
// table (docs/list-conventions.md). A click on a row switches to it, which
// loads the page again; the name edits in place; rows drag to reorder; the
// last row adds one; the trash deletes any but the current one and the
// last. Opened by the session's name in the footer.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Caption, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ItemTable, moveBetween } from './item-table.mjs'
import { switchAndReload } from './leave-workspace.mjs'
import { workspace } from './workspace-state.mjs'

async function failure(res) {
  const body = await res.json().catch(() => ({}))
  return new Error(body.error ?? `${res.status} ${res.statusText}`)
}

async function call(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })
  if (!res.ok) throw await failure(res)
  return res.json()
}

const sessionUrl = (id) => `/api/campaign/sessions/${encodeURIComponent(id)}`

/** `{ sessions: [{ id, name }], current }`, in play order. */
export const fetchSessions = () => call('/api/campaign/sessions')
/** Saves a session's name, making it (at the end) when it is new. */
export const saveSession = (item, name) =>
  item.id
    ? call(sessionUrl(item.id), 'PUT', { name })
    : call('/api/campaign/sessions', 'POST', { name })
/** Puts the sessions in the order of `ids`. */
export const orderSessions = (ids) =>
  call('/api/campaign/sessions/order', 'PUT', { ids })
/** Deletes a session. */
export const deleteSession = (id) => call(sessionUrl(id), 'DELETE')
/** Makes `id` the current session. */
export const selectSession = (id) =>
  call('/api/campaign/session', 'PUT', { id })

/**
 * @param {{ state?: object, switchTo?: (id: string) => Promise<void>, leaveWith?: (change: () => Promise<unknown>) => Promise<void> }} props
 *   `leaveWith` saves the workspace, runs a change that moves the current
 *   session and reloads (default `switchAndReload`); `switchTo` switches
 *   with it
 */
export function SessionsPanel({
  state = workspace,
  leaveWith = (change) => switchAndReload(change, { state }),
  switchTo = (id) => leaveWith(() => selectSession(id)),
}) {
  const [sessions, setSessions] = useState(null)
  const [current, setCurrent] = useState(null)
  const [error, setError] = useState(null)

  const take = (list) => {
    setSessions(list.sessions)
    setCurrent(list.current)
  }

  useEffect(() => {
    fetchSessions()
      .then(take)
      .catch((err) => setError(err.message))
  }, [])

  const rename = async (item, _key, name) => {
    try {
      const saved = await saveSession(item, name)
      setSessions((list) => list.map((s) => (s.id === saved.id ? saved : s)))
      if (saved.id === current)
        state.campaignSession.value = { id: saved.id, name: saved.name }
      setError(null)
    } catch (err) {
      setError(`Could not rename ${item.name}: ${err.message}`)
    }
  }

  const add = async (name) => {
    try {
      const saved = await saveSession({}, name)
      setSessions((list) => [...list, saved])
      setError(null)
    } catch (err) {
      setError(`Could not add ${name}: ${err.message}`)
      throw err
    }
  }

  const move = async (where) => {
    const next = moveBetween({ items: sessions }, where).items
    setSessions(next)
    try {
      take(await orderSessions(next.map((s) => s.id)))
      setError(null)
    } catch (err) {
      setError(`Could not reorder the sessions: ${err.message}`)
      fetchSessions().then(take, () => {})
    }
  }

  const remove = async (item) => {
    const choice = await showDialog(
      `Delete ${item.name}? Its favorites and the layouts kept for it go with it.`,
      'Delete Session',
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    try {
      take(await deleteSession(item.id))
      setError(null)
    } catch (err) {
      setError(`Could not delete ${item.name}: ${err.message}`)
    }
  }

  const switchSession = async (item) => {
    setError(null)
    try {
      await switchTo(item.id)
    } catch (err) {
      setError(`Could not switch to ${item.name}: ${err.message}`)
    }
  }

  if (sessions === null) {
    return html`<${VerticalLayout} gap="small">
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading the sessions…<//>`}
    <//>`
  }
  return html`<${VerticalLayout} gap="small" data-sessions-panel>
    <${ErrorPanel} error=${error} />
    <${ItemTable}
      label="Sessions"
      items=${sessions}
      current=${current}
      fields=${[{ key: 'name', heading: 'Session', required: true }]}
      onActivate=${switchSession}
      activateLabel=${(item) => `Switch to ${item.name}`}
      onEdit=${rename}
      onAdd=${add}
      addHint="new session"
      canDelete=${(item) => item.id !== current && sessions.length > 1}
      onDelete=${remove}
      group="sessions"
      onMove=${move}
    />
  <//>`
}
