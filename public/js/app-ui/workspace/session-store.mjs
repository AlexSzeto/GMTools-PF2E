// Saves the open columns, floating panels and pinned panels into the open
// layout (the campaign's, see the Layouts modal) and restores them on startup.
import { columnTitle } from './column-views.mjs'
import { linkActions } from './link-actions.mjs'
import { panels } from './panel-registry.mjs'
import { isGridKind, workspace } from './workspace-state.mjs'

export const SAVE_DELAY_MS = 1000

/** The open layout of the current session. */
export const LAYOUT_URL = '/api/campaign/layout'

/** Column kinds that were removed; a saved layout's panels of them are skipped. */
export const RETIRED_KINDS = new Set(['dcs'])
/**
 * The layout to save: every panel in order (a bottom row's panel marked
 * `row: 'bottom'`, a split column's top marked `split` with its `rowHeight`),
 * the panels floating over the columns (with where each was left), the
 * pinned registry panels and the
 * last width of every panel ever opened.
 *
 * @param {object} state - Workspace state
 * @param {object} registry - Panel registry
 * @returns {{ columns: object[], floating: object[], panels: object[], widths: object }}
 */
export function snapshotLayout(state, registry) {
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
      ...(panel.position && {
        position: { left: panel.position.left, top: panel.position.top },
      }),
    })),
    grid: (state.gridCards?.value ?? []).map((card) => ({
      target: { kind: card.target.kind, path: card.target.path },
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
  }
}

/**
 * @param {{ state?: object, registry?: object, links?: object, delay?: number }} [deps]
 */
export function createSessionStore({
  state = workspace,
  registry = panels,
  links = linkActions,
  delay = SAVE_DELAY_MS,
} = {}) {
  let timer = null
  let lastSaved = null
  let stops = []

  async function save() {
    timer = null
    // A locked layout keeps what it holds (the server drops saves into it).
    if (state.isLocked?.()) return
    const layout = snapshotLayout(state, registry)
    const body = JSON.stringify(layout)
    if (body === lastSaved) return
    try {
      const res = await fetch(LAYOUT_URL, {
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
      ...(state.gridCards ? [state.gridCards.subscribe(schedule)] : []),
      registry.open.subscribe(schedule),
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
    // Panels that no longer exist (the DCs panel, removed with the
    // two-tier menu) are dropped from a saved layout without a word.
    const retired = (target) => RETIRED_KINDS.has(target?.kind)
    let layout
    try {
      const res = await fetch(LAYOUT_URL)
      if (!res.ok) throw new Error(res.statusText)
      layout = await res.json()
    } catch (error) {
      state.notify(`Could not restore the open layout: ${error.message}`, {
        level: 'warning',
      })
      return
    }
    // A locked layout is put back as saved: the lock is for the GM's changes.
    const apply = () => {
      state.columnWidths.value = {
        ...state.columnWidths.value,
        ...layout.widths,
      }
      const known = new Set(state.documents.value.map((doc) => doc.path))
      const missing = []
      const entries = []
      // The top panel of the saved column being read was skipped: its bottom
      // panel, if any, fills the column instead.
      let skippedTop = null
      // Cards docked as columns in a layout saved before the Card Grid move
      // into the grid, after the cards saved there.
      const grid = [...(layout.grid ?? [])]
      for (const column of layout.columns ?? []) {
        const { target } = column
        if (retired(target)) {
          // Its bottom panel, if any, fills the column, as a missing
          // document's does.
          if (column.row !== 'bottom') skippedTop = column.split ? column : null
          continue
        }
        const card = isGridKind(target.kind)
        if (card) grid.push({ target })
        const gone =
          card || (target.kind === 'document' && !known.has(target.path))
        if (gone && !card) missing.push(target.path)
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
      for (const { target, position } of layout.floating ?? []) {
        if (retired(target)) continue
        if (target.kind === 'document' && !known.has(target.path)) {
          missing.push(target.path)
          continue
        }
        floating.push({
          target,
          title: columnTitle(target, state),
          ...(position && { position }),
        })
      }
      state.restoreFloating(floating)
      state.restoreGrid?.(
        grid.map(({ target }) => ({
          target,
          title: columnTitle(target, state),
        })),
      )
      for (const saved of layout.panels ?? []) {
        if (!registry.getDefinition(saved.id)) continue
        const panel = registry.openPanel(saved.id, saved.props ?? {}, {
          key: saved.key ?? '',
        })
        if (!panel) continue
        if (!panel.pinned) registry.togglePin(panel.instanceId)
        if (saved.minimized) registry.minimizePanel(panel.instanceId)
      }
      return missing
    }
    const missing = state.unlocked ? state.unlocked(apply) : apply()
    lastSaved = JSON.stringify(snapshotLayout(state, registry))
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
