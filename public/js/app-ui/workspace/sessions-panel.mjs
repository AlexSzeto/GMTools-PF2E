// The Sessions modal: the current campaign's sessions in play order, each
// a Name form (Save, Revert, Delete), dragged to reorder, a new one added
// with Add session, and a switch to any other, which loads the page again
// on it. Opened by the session's name in the footer.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { DynamicList } from '../../custom-ui/layout/dynamic-list.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { formButtonStates, useFormRecord } from '../forms.mjs'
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

const savedIds = (items) => items.filter((s) => s.id).map((s) => s.id)

/**
 * The saved sessions' ids in the order of `items` when a drag moved them:
 * the same sessions as `stored`, in a different order. Null otherwise (an
 * add, a delete, or no change).
 *
 * @param {string[]} stored - The order last stored
 * @param {{ id?: string }[]} items - The rows, unsaved ones included
 * @returns {string[]|null}
 */
export function reorderedIds(stored, items) {
  const ids = savedIds(items)
  const sameSessions =
    ids.length === stored.length && ids.every((id) => stored.includes(id))
  const sameOrder = ids.every((id, i) => id === stored[i])
  return sameSessions && !sameOrder ? ids : null
}

/** One session's form (pattern B: Save, Revert, Delete). */
function SessionForm({ item, onSaved, onDelete }) {
  const form = useFormRecord({ name: item.name ?? '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const recorded = Boolean(item.id)
  const { saveEnabled, revertEnabled, deleteEnabled } = formButtonStates(
    recorded,
    form.dirty,
  )
  const key = item.id ?? item._localId

  const save = async () => {
    setBusy(true)
    try {
      const saved = await saveSession(item, form.data.name)
      form.markSaved({ name: saved.name })
      setError(null)
      await onSaved(item, saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const revert = async () => {
    const choice = await showDialog(
      'Revert this session to its saved name?',
      'Revert',
      ['Revert', 'Cancel'],
    )
    if (choice === 'Revert') form.revert()
  }

  const remove = async () => {
    setBusy(true)
    try {
      await onDelete(item)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return html`<${VerticalLayout} gap="small" data-session-form=${key}>
    <${Input}
      id=${`session-name-${key}`}
      label="Name"
      size="small"
      widthScale="full"
      value=${form.data.name}
      onInput=${(e) => form.set({ name: e.target.value })}
    />
    <${ErrorPanel} error=${error} />
    <${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button}
        size="small"
        color="primary"
        icon="save"
        disabled=${!saveEnabled || busy}
        onClick=${save}
        >${recorded ? 'Save' : 'Create'}<//
      >
      <${Button}
        size="small"
        icon="undo"
        disabled=${!revertEnabled || busy}
        onClick=${revert}
        >Revert<//
      >
      <${Button}
        size="small"
        color="danger"
        icon="trash"
        disabled=${!deleteEnabled || busy}
        onClick=${remove}
        >Delete<//
      >
    <//>
  <//>`
}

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
  const [items, setItems] = useState(null)
  const [current, setCurrent] = useState(null)
  const [error, setError] = useState(null)
  // The order last stored, to tell a reorder from other list changes.
  const stored = useRef([])

  const take = ({ sessions, current }) => {
    stored.current = sessions.map((s) => s.id)
    setCurrent(current)
    return sessions
  }

  useEffect(() => {
    fetchSessions()
      .then((list) => setItems(take(list)))
      .catch((err) => setError(err.message))
  }, [])

  /** Stores the order of the saved rows when a drag changed it. */
  const keepOrder = async (list) => {
    const ids = reorderedIds(stored.current, list)
    if (!ids) return
    try {
      take(await orderSessions(ids))
      setError(null)
    } catch (err) {
      setError(`Could not reorder the sessions: ${err.message}`)
    }
  }

  const onChange = (next) => {
    setItems(next)
    keepOrder(next)
  }

  const onSaved = async (item, saved) => {
    const next = items.map((s) => (s === item ? saved : s))
    setItems(next)
    if (!item.id) {
      // A new session goes last on the server; keep it where its row is.
      stored.current = [...stored.current, saved.id]
      await keepOrder(next)
    }
    if (saved.id === current) {
      state.campaignSession.value = { id: saved.id, name: saved.name }
    }
  }

  const remove = async (item) => {
    if (!item.id) {
      setItems((list) => list.filter((s) => s !== item))
      return
    }
    const choice = await showDialog(
      `Delete ${item.name}? Its favorites and the layouts kept for it go with it.${
        item.id === current
          ? ' It is the current session, so the page loads again on the next one.'
          : ''
      }`,
      'Delete session',
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    if (item.id === current) {
      await leaveWith(() => deleteSession(item.id))
      return
    }
    const list = take(await deleteSession(item.id))
    setItems((rows) => [...list, ...rows.filter((s) => !s.id)])
  }

  const switchSession = async (item) => {
    if (!item.id || item.id === current) return
    setError(null)
    try {
      await switchTo(item.id)
    } catch (err) {
      setError(`Could not switch to ${item.name}: ${err.message}`)
    }
  }

  if (items === null) {
    return html`<${VerticalLayout} gap="small">
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading the sessions…<//>`}
    <//>`
  }
  return html`<${VerticalLayout} gap="medium" data-sessions-panel>
    <${Caption}
      >Sessions are in play order: drag one to move it. Each session keeps its
      own favorites. Switching loads the page again on the chosen session.<//
    >
    <${ErrorPanel} error=${error} />
    <${DynamicList}
      items=${items}
      getTitle=${(item) =>
        `${item.name || 'New session'}${item.id && item.id === current ? ' (current)' : ''}`}
      renderItem=${(item) =>
        html`<${SessionForm}
          item=${item}
          onSaved=${onSaved}
          onDelete=${remove}
        />`}
      createItem=${() => ({ _localId: String(Date.now()), name: '' })}
      onChange=${onChange}
      addLabel="Add session"
      onDelete=${remove}
      headerActions=${[
        {
          icon: 'arrow-right',
          title: 'Switch to this session',
          onClick: (item) => switchSession(item),
        },
      ]}
    />
  <//>`
}
