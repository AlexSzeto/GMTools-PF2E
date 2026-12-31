// The Layouts modal: the saved layouts the current session can see, as two
// tables (docs/list-conventions.md): Global, offered in every session, and
// This session. A click on a row loads that layout in place, the open one
// has the chevron, names edit in place, a drag reorders a list or moves a
// layout to the other one (changing its scope), each list's last row saves
// what is open as a new layout there (an editable copy of a locked one), the
// lock button beside the trash locks a layout as a preview and template
// (see `isLocked` in workspace-state.mjs), and the trash deletes. Close every
// panel is in the menu button. Opened by the layout's name in the footer.
// It is a modal because it changes the layout around it.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Caption, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { fetchLayouts } from './campaign-api.mjs'
import { ItemTable, moveBetween } from './item-table.mjs'
import { HeaderActions, PanelMenuButton } from './panel-actions.mjs'
import { panels } from './panel-registry.mjs'
import { sessionStore, snapshotLayout } from './session-store.mjs'
import { useStore } from './store.mjs'
import { workspace } from './workspace-state.mjs'

async function failure(res) {
  const body = await res.json().catch(() => ({}))
  return new Error(body.error ?? `${res.status} ${res.statusText}`)
}

async function call(url, method, body) {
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

const layoutUrl = (id) => `/api/campaign/layouts/${encodeURIComponent(id)}`

/**
 * Saves a layout's name, scope and/or lock (a field left out stays); a new
 * one holds `layout` and opens.
 */
export const saveLayout = (item, { name, global, locked }, layout) =>
  item.id
    ? call(layoutUrl(item.id), 'PUT', { name, global, locked })
    : call('/api/campaign/layouts', 'POST', { name, global, layout })
/**
 * Puts the layouts in two lists, each in order: `global` ones are offered
 * in every session, `session` ones only in this one.
 */
export const arrangeLayouts = (global, session) =>
  call('/api/campaign/layouts/order', 'PUT', { global, session })
/** Deletes a layout. */
export const deleteLayout = (id) => call(layoutUrl(id), 'DELETE')

/**
 * Closes every column, floating panel and pinned panel, a locked layout's
 * too (another layout is about to load).
 */
export function closeEverything(state, registry) {
  const close = () => {
    state.clearWorkspace()
    for (const panel of registry.open.value) {
      if (panel.kind === 'floating') registry.closePanel(panel.instanceId)
    }
  }
  if (state.unlocked) state.unlocked(close)
  else close()
}

/**
 * Opens another layout in place: the open one is saved, the workspace is
 * emptied and the chosen layout restored, without saving in between.
 *
 * @param {string} id
 * @param {{ state: object, registry: object, session: object }} deps
 */
export async function loadLayout(id, { state, registry, session }) {
  await session.flush()
  session.stop()
  try {
    await call('/api/campaign/layouts/current', 'PUT', { id })
    closeEverything(state, registry)
    // Let the closed panels unmount, so the restored ones start afresh (a
    // floating panel takes its saved position when it mounts).
    await new Promise((resolve) => setTimeout(resolve, 0))
    await session.restore()
  } finally {
    session.start()
  }
}

/**
 * @param {{ state?: object, registry?: object, session?: object }} props
 *   The workspace, panel registry and session store (default to the app's)
 */
export function LayoutsPanel({
  state = workspace,
  registry = panels,
  session = sessionStore,
}) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const open = useStore(state.campaignLayout)
  const current = open?.id ?? null

  const take = ({ layouts, current }) => {
    state.campaignLayout.value = layouts.find((l) => l.id === current) ?? null
    setItems(layouts)
  }

  useEffect(() => {
    fetchLayouts()
      .then(take)
      .catch((err) => setError(err.message))
  }, [])

  const lists = items && {
    global: items.filter((l) => l.global),
    session: items.filter((l) => !l.global),
  }

  const replace = (saved) => {
    setItems((list) => list.map((l) => (l.id === saved.id ? saved : l)))
    if (saved.id === current) state.campaignLayout.value = saved
  }

  const rename = async (item, _key, name) => {
    try {
      replace(await saveLayout(item, { name }))
      setError(null)
    } catch (err) {
      setError(`Could not rename ${item.name}: ${err.message}`)
    }
  }

  /** Saves what is open as a new layout in one list; it opens. */
  const add = (global) => async (name) => {
    try {
      const saved = await saveLayout(
        {},
        { name, global },
        snapshotLayout(state, registry),
      )
      setItems((list) => [...list, saved])
      state.campaignLayout.value = saved
      setError(null)
    } catch (err) {
      setError(`Could not save ${name}: ${err.message}`)
      throw err
    }
  }

  const move = async (where) => {
    const next = moveBetween(lists, where)
    const global = next.global.map((l) => ({ ...l, global: true }))
    const own = next.session.map((l) => ({ ...l, global: false }))
    setItems([...global, ...own])
    try {
      take(
        await arrangeLayouts(
          global.map((l) => l.id),
          own.map((l) => l.id),
        ),
      )
      setError(null)
    } catch (err) {
      setError(`Could not move the layout: ${err.message}`)
      fetchLayouts().then(take, () => {})
    }
  }

  /** Locks or unlocks a layout; the open one's lock applies at once. */
  const toggleLock = async (item) => {
    try {
      replace(await saveLayout(item, { locked: !item.locked }))
      setError(null)
    } catch (err) {
      setError(
        `Could not ${item.locked ? 'unlock' : 'lock'} ${item.name}: ${err.message}`,
      )
    }
  }

  const remove = async (item) => {
    const choice = await showDialog(
      `Delete the layout ${item.name}?${
        item.id === current ? ' It is open, so the next layout loads.' : ''
      }`,
      'Delete Layout',
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    const wasOpen = item.id === current
    if (wasOpen) {
      // Nothing is saved into it while it goes.
      await session.flush()
      session.stop()
    }
    try {
      take(await deleteLayout(item.id))
      if (wasOpen) {
        closeEverything(state, registry)
        await new Promise((resolve) => setTimeout(resolve, 0))
        await session.restore()
      }
      setError(null)
    } catch (err) {
      setError(`Could not delete ${item.name}: ${err.message}`)
    } finally {
      if (wasOpen) session.start()
    }
  }

  const load = async (item) => {
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      await loadLayout(item.id, { state, registry, session })
      state.campaignLayout.value = item
    } catch (err) {
      setError(`Could not load ${item.name}: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const menu = () => [
    {
      id: 'close-everything',
      label: 'Close Every Panel',
      icon: 'x',
      // A locked layout keeps its panels.
      run: () => state.refuseLocked?.() || closeEverything(state, registry),
    },
  ]

  if (items === null) {
    return html`<${VerticalLayout} gap="small">
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading the layouts…<//>`}
    <//>`
  }
  const table = (list, heading, label) =>
    html`<${ItemTable}
      label=${label}
      items=${lists[list]}
      current=${current}
      fields=${[{ key: 'name', heading, required: true }]}
      onActivate=${load}
      activateLabel=${(item) => `Load ${item.name}`}
      onEdit=${rename}
      onAdd=${add(list === 'global')}
      addHint="new layout from what is open"
      canDelete=${() => items.length > 1}
      onDelete=${remove}
      rowActions=${(item) => [
        {
          label: item.locked ? `unlock ${item.name}` : `lock ${item.name}`,
          icon: item.locked ? 'lock' : 'lock-open',
          pressed: item.locked === true,
          data: 'lock',
          onClick: () => toggleLock(item),
        },
      ]}
      group="layouts"
      list=${list}
      onMove=${move}
    />`
  return html`<${VerticalLayout} gap="small" data-layouts-panel>
    <${HeaderActions} label="Layout actions">
      <${PanelMenuButton}
        label="layouts menu"
        items=${menu}
        data-layouts-menu
      />
    <//>
    <${ErrorPanel} error=${error} />
    ${table('global', 'Global', 'Global layouts')}
    ${table('session', 'This Session', "This session's layouts")}
  <//>`
}
