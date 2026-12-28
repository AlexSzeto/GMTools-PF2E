// The Layouts modal: the saved layouts the current session can see, each a
// Name and "This session only" form (Save, Revert, Delete), loaded with one
// click, and a new one saved from what is open. Above them, Close every
// panel and the open layout's own "This session only" switch. Opened by the
// layout's name in the footer. It is a modal because it changes the layout
// around it.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { DynamicList } from '../../custom-ui/layout/dynamic-list.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import {
  Caption,
  HorizontalEdgesLayout,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { formButtonStates, useFormRecord } from '../forms.mjs'
import { fetchLayouts } from './campaign-api.mjs'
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

/** Saves a layout's name and scope; a new one holds `layout` and opens. */
export const saveLayout = (item, { name, global }, layout) =>
  item.id
    ? call(layoutUrl(item.id), 'PUT', { name, global })
    : call('/api/campaign/layouts', 'POST', { name, global, layout })
/** Makes a layout global or this session's own. */
export const setLayoutScope = (id, global) =>
  call(layoutUrl(id), 'PUT', { global })
/** Deletes a layout. */
export const deleteLayout = (id) => call(layoutUrl(id), 'DELETE')

/** Closes every column, floating panel and pinned panel. */
export function closeEverything(state, registry) {
  state.clearWorkspace()
  for (const panel of registry.open.value) {
    if (panel.kind === 'floating') registry.closePanel(panel.instanceId)
  }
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

/** One layout's form (pattern B: Save, Revert, Delete). */
function LayoutForm({ item, onSaved, onDelete, snapshot }) {
  const form = useFormRecord({
    name: item.name ?? '',
    global: item.global ?? true,
  })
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
      const saved = await saveLayout(
        item,
        form.data,
        recorded ? undefined : snapshot(),
      )
      form.markSaved({ name: saved.name, global: saved.global })
      setError(null)
      onSaved(item, saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const revert = async () => {
    const choice = await showDialog(
      'Revert this layout to its saved name and scope?',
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

  return html`<${VerticalLayout} gap="small" data-layout-form=${key}>
    <${Input}
      id=${`layout-name-${key}`}
      label="Name"
      size="small"
      widthScale="full"
      value=${form.data.name}
      onInput=${(e) => form.set({ name: e.target.value })}
    />
    <${ToggleSwitch}
      id=${`layout-session-${key}`}
      size="small"
      label="This session only"
      checked=${!form.data.global}
      onChange=${(e) => form.set({ global: !e.target.checked })}
    />
    ${
      !recorded &&
      html`<${Caption}>Create saves what is open now and opens it.<//>`
    }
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
    return layouts
  }

  useEffect(() => {
    fetchLayouts()
      .then((list) => setItems(take(list)))
      .catch((err) => setError(err.message))
  }, [])

  const onSaved = (item, saved) => {
    setItems((list) => list.map((l) => (l === item ? saved : l)))
    // A new layout opens; a saved one may be the open one.
    if (!item.id || saved.id === current) state.campaignLayout.value = saved
  }

  const remove = async (item) => {
    if (!item.id) {
      setItems((list) => list.filter((l) => l !== item))
      return
    }
    const choice = await showDialog(
      `Delete the layout ${item.name}?${
        item.id === current ? ' It is open, so the next layout loads.' : ''
      }`,
      'Delete layout',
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
      const list = take(await deleteLayout(item.id))
      setItems((rows) => [...list, ...rows.filter((l) => !l.id)])
      if (wasOpen) {
        closeEverything(state, registry)
        await new Promise((resolve) => setTimeout(resolve, 0))
        await session.restore()
      }
    } finally {
      if (wasOpen) session.start()
    }
  }

  const load = async (item) => {
    if (!item.id || item.id === current) return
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

  const setOpenScope = async (sessionOnly) => {
    if (!open) return
    try {
      const saved = await setLayoutScope(open.id, !sessionOnly)
      state.campaignLayout.value = saved
      setItems((list) => list.map((l) => (l.id === saved.id ? saved : l)))
    } catch (err) {
      setError(err.message)
    }
  }

  if (items === null) {
    return html`<${VerticalLayout} gap="small">
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading the layouts…<//>`}
    <//>`
  }
  return html`<${VerticalLayout} gap="medium" data-layouts-panel>
    <${HorizontalEdgesLayout}>
      <${ToggleSwitch}
        id="open-layout-session-only"
        size="small"
        label=${`${open?.name ?? 'The open layout'}: this session only`}
        checked=${open ? !open.global : false}
        disabled=${!open}
        onChange=${(e) => setOpenScope(e.target.checked)}
      />
      <${Button}
        size="small"
        color="danger"
        icon="x"
        data-close-everything
        onClick=${() => closeEverything(state, registry)}
        >Close every panel<//
      >
    <//>
    <${Caption}
      >The open layout saves as you work. A layout for this session only is not
      offered in other sessions.<//
    >
    <${ErrorPanel} error=${error} />
    <${DynamicList}
      items=${items}
      getTitle=${(item) =>
        `${item.name || 'New layout'}${item.id && item.id === current ? ' (current)' : ''}${
          item.id && !item.global ? ' · this session' : ''
        }`}
      renderItem=${(item) =>
        html`<${LayoutForm}
          item=${item}
          onSaved=${onSaved}
          onDelete=${remove}
          snapshot=${() => snapshotLayout(state, registry)}
        />`}
      createItem=${() => ({
        _localId: String(Date.now()),
        name: '',
        global: true,
      })}
      onChange=${setItems}
      addLabel="Save what is open as a new layout"
      showDragButton=${false}
      onDelete=${remove}
      headerActions=${[
        {
          icon: 'arrow-right',
          title: 'Load this layout',
          onClick: (item) => !busy && load(item),
        },
      ]}
    />
  <//>`
}
