// Saves the open columns, floating panels and pinned panels to GM data and restores them on startup.
import { columnTitle } from './column-views.mjs'
import { linkActions } from './link-actions.mjs'
import { panels } from './panel-registry.mjs'
import { restoreTray, trayStore } from './tray-store.mjs'
import { workspace } from './workspace-state.mjs'

export const SAVE_DELAY_MS = 1000

/**
 * The layout to save: every panel in order (a bottom row's panel marked
 * `row: 'bottom'`, a split column's top marked `split` with its `rowHeight`),
 * the panels floating over the columns, the pinned registry panels, the
 * last width of every panel ever opened and the Cards panel's tray.
 *
 * @param {object} state - Workspace state
 * @param {object} registry - Panel registry
 * @param {object} [tray] - The Cards panel's reading tray
 * @returns {{ columns: object[], floating: object[], panels: object[], widths: object, tray: object }}
 */
export function snapshotLayout(state, registry, tray = trayStore) {
  return {
    columns: state.columns.value.map((column) => ({
      target: { kind: column.target.kind, path: column.target.path },
      role: column.role,
      width: column.width,
      ...(column.row === 'bottom' ? { row: 'bottom' } : {}),
      ...(column.split ? { split: true, rowHeight: column.rowHeight } : {}),
    })),
    floating: state.floating.value.map((panel) => ({
      target: { kind: panel.target.kind, path: panel.target.path },
    })),
    panels: registry.open.value
      .filter((panel) => panel.kind === 'floating' && panel.pinned)
      .map((panel) => ({
        id: panel.id,
        key: panel.instanceKey.slice(panel.id.length + 1),
        pinned: true,
        minimized: panel.minimized,
        props: panel.props,
      })),
    widths: { ...state.columnWidths.value },
    tray: {
      items: tray.value.items.map(({ kind, path }) => ({ kind, path })),
      layout: tray.value.layout,
    },
  }
}

/**
 * @param {{ state?: object, registry?: object, links?: object, delay?: number }} [deps]
 */
export function createSessionStore({
  state = workspace,
  registry = panels,
  links = linkActions,
  tray = trayStore,
  delay = SAVE_DELAY_MS,
} = {}) {
  let timer = null
  let lastSaved = null
  let stops = []

  async function save() {
    timer = null
    const layout = snapshotLayout(state, registry, tray)
    const body = JSON.stringify(layout)
    if (body === lastSaved) return
    try {
      const res = await fetch('/api/gm-data/layout', {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}))
        throw new Error(detail.error ?? res.statusText)
      }
      lastSaved = body
    } catch (error) {
      state.notify(`Could not save the open layout: ${error.message}`, {
        level: 'warning',
      })
    }
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(save, delay)
  }

  /** Saves one `delay` after the last change to the columns or panels. */
  function start() {
    stop()
    stops = [
      state.columns.subscribe(schedule),
      state.floating.subscribe(schedule),
      registry.open.subscribe(schedule),
      tray.subscribe(schedule),
    ]
  }

  function stop() {
    for (const unsubscribe of stops) unsubscribe()
    stops = []
    clearTimeout(timer)
    timer = null
  }

  /** Saves now if a save is waiting. */
  async function flush() {
    if (timer === null) return
    clearTimeout(timer)
    await save()
  }

  /**
   * Reopens the saved layout, split columns, empty bottom rows and floating
   * panels included.
   * Documents missing from `state.documents` are skipped with a notification
   * (a missing bottom document leaves its row empty, a missing top document
   * lets its bottom panel fill the column); panels whose definition is gone
   * are skipped.
   */
  async function restore() {
    let layout
    try {
      const res = await fetch('/api/gm-data/layout')
      if (!res.ok) throw new Error(res.statusText)
      layout = await res.json()
    } catch (error) {
      state.notify(`Could not restore the open layout: ${error.message}`, {
        level: 'warning',
      })
      return
    }
    state.columnWidths.value = { ...state.columnWidths.value, ...layout.widths }
    restoreTray(layout.tray, tray)
    const known = new Set(state.documents.value.map((doc) => doc.path))
    const missing = []
    const entries = []
    // The top panel of the saved column being read was skipped: its bottom
    // panel, if any, fills the column instead.
    let skippedTop = null
    for (const column of layout.columns ?? []) {
      const { target } = column
      const gone = target.kind === 'document' && !known.has(target.path)
      if (gone) missing.push(target.path)
      const entry = { ...column, title: columnTitle(target, state) }
      if (column.row === 'bottom') {
        // A missing bottom document leaves its row empty.
        if (gone) continue
        if (skippedTop) {
          const { row, ...full } = entry
          entries.push({ ...full, width: skippedTop.width ?? column.width })
          skippedTop = null
          continue
        }
        entries.push(entry)
        continue
      }
      skippedTop = gone && column.split ? column : null
      if (!gone) entries.push(entry)
    }
    state.restoreColumns(entries)
    const floating = []
    for (const { target } of layout.floating ?? []) {
      if (target.kind === 'document' && !known.has(target.path)) {
        missing.push(target.path)
        continue
      }
      floating.push({ target, title: columnTitle(target, state) })
    }
    state.restoreFloating(floating)
    for (const saved of layout.panels ?? []) {
      if (!registry.getDefinition(saved.id)) continue
      const panel = registry.openPanel(saved.id, saved.props ?? {}, {
        key: saved.key ?? '',
      })
      if (!panel) continue
      if (!panel.pinned) registry.togglePin(panel.instanceId)
      if (saved.minimized) registry.minimizePanel(panel.instanceId)
    }
    lastSaved = JSON.stringify(snapshotLayout(state, registry, tray))
    if (missing.length) {
      state.notify(
        `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} no longer in the campaign, so ${missing.length === 1 ? 'it was' : 'they were'} not reopened.`,
        { level: 'warning' },
      )
    }
    return { missing }
  }

  return { start, stop, flush, restore, save }
}

/** The app's session store. */
export const sessionStore = createSessionStore()
