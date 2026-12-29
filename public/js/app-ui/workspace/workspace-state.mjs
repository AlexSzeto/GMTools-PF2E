// Workspace state: open columns, notifications, word count and menu entries.
import { createStore } from './store.mjs'

export const DEFAULT_COLUMN_WIDTH = 560
export const MIN_COLUMN_WIDTH = 275

/** Default widths by target kind, for kinds that open narrower or wider. */
const defaultWidths = new Map()

/** Sets the width a column of `kind` opens at, instead of the default. */
export function setDefaultColumnWidth(kind, width) {
  if (width) defaultWidths.set(kind, width)
  else defaultWidths.delete(kind)
}

/** The width a column of `kind` opens at when nothing else sets one. */
export function defaultColumnWidth(kind) {
  return defaultWidths.get(kind) ?? DEFAULT_COLUMN_WIDTH
}
export const MAX_NOTIFICATIONS = 50

/** What a refused change in a locked layout says. */
export const LOCKED_MESSAGE =
  'This layout is locked. Unlock it, or save it as a new layout, in the Layouts modal to change it.'
/** The locked notice shows at most once in this many milliseconds. */
export const LOCK_NOTICE_MS = 4000

/** The Card Grid panel: the grid that cards open into. */
export const CARD_GRID_TARGET = { kind: 'card-grid', path: 'cards' }
export const CARD_GRID_TITLE = 'Card Grid'

const GRID_ID = `${CARD_GRID_TARGET.kind}:${CARD_GRID_TARGET.path}`

/** Kinds whose panels are cards, which open in the Cards panel's grid. */
const gridKinds = new Set()

/** Makes panels of `kind` cards: they open and dock into the card grid. */
export function setGridKind(kind, on = true) {
  if (on) gridKinds.add(kind)
  else gridKinds.delete(kind)
}

/** Whether panels of `kind` are cards that live in the card grid. */
export function isGridKind(kind) {
  return gridKinds.has(kind)
}

/**
 * The id a column gets for a target: `<kind>:<path>`.
 *
 * @param {{ kind: string, path: string }} target
 * @returns {string}
 */
export function targetId(target) {
  return `${target.kind}:${target.path}`
}

/**
 * Counts the words of a markdown document, ignoring YAML front matter.
 *
 * @param {string} text
 * @returns {number}
 */
export function countWords(text) {
  if (typeof text !== 'string') return 0
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  return body.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length
}

/** Smallest and largest share of a split column's height the top row takes. */
export const MIN_ROW_SHARE = 0.2
export const MAX_ROW_SHARE = 0.8
export const DEFAULT_ROW_SHARE = 0.5

/** Clamps a top row's height share, rounded to three places. */
export function clampRowShare(share) {
  const value = Number.isFinite(share) ? share : DEFAULT_ROW_SHARE
  return (
    Math.round(Math.min(MAX_ROW_SHARE, Math.max(MIN_ROW_SHARE, value)) * 1000) /
    1000
  )
}

/**
 * The columns of a panel list, in order. A column is a top panel and, when
 * the top is split (`split: true`), the bottom panel right after it
 * (`row: 'bottom'`), or null when the bottom row is empty.
 *
 * @param {object[]} list - The `columns` store's panels
 * @returns {{ top: object, bottom: object|null, split: boolean }[]}
 */
export function columnGroups(list) {
  const groups = []
  for (const panel of list) {
    const last = groups[groups.length - 1]
    if (panel.row === 'bottom' && last?.split && !last.bottom) {
      last.bottom = panel
      continue
    }
    groups.push({ top: panel, bottom: null, split: Boolean(panel.split) })
  }
  return groups
}

/** A panel as a full column: no row fields. */
function asFull(panel) {
  const { row, split, rowHeight, ...rest } = panel
  return rest
}

/** The flat panel list of a list of columns. */
function flatten(groups) {
  return groups.flatMap((group) =>
    group.bottom ? [group.top, group.bottom] : [group.top],
  )
}

/**
 * Repairs a panel list's rows: a bottom panel that does not follow a split
 * top becomes a full column, an unsplit panel loses its row height, a bottom
 * panel takes its column's width and the resource role, and only the first
 * column's top may keep the document role.
 */
function normalize(list) {
  const out = []
  let open = null
  for (const panel of list) {
    if (panel.row === 'bottom' && open) {
      const bottom =
        panel.role === 'resource' && panel.width === open.width
          ? panel
          : { ...panel, role: 'resource', width: open.width }
      out.push(bottom)
      open = null
      continue
    }
    let top = panel.row === 'bottom' ? asFull(panel) : panel
    if (top.split) {
      if (top.rowHeight !== clampRowShare(top.rowHeight)) {
        top = { ...top, rowHeight: clampRowShare(top.rowHeight) }
      }
    } else if ('split' in top || 'rowHeight' in top) {
      top = asFull(top)
    }
    if (out.length && top.role === 'document')
      top = { ...top, role: 'resource' }
    out.push(top)
    open = top.split ? top : null
  }
  return out
}

/**
 * Takes the panel with `id` out of its row, as closing it does: a bottom
 * panel leaves its row empty and its column joins; a top panel with a bottom
 * panel lets the bottom one fill the column, with the column's width and the
 * top's role; a panel alone in its column removes the column.
 *
 * @returns {{ groups: object[], removed: object|null }}
 */
function detach(groups, id) {
  const next = [...groups]
  const index = next.findIndex(
    (group) => group.top.id === id || group.bottom?.id === id,
  )
  if (index < 0) return { groups: next, removed: null }
  const group = next[index]
  if (group.bottom?.id === id) {
    next[index] = { top: asFull(group.top), bottom: null, split: false }
    return { groups: next, removed: group.bottom }
  }
  if (group.bottom) {
    next[index] = {
      top: {
        ...asFull(group.bottom),
        role: group.top.role,
        width: group.top.width,
      },
      bottom: null,
      split: false,
    }
    return { groups: next, removed: group.top }
  }
  next.splice(index, 1)
  return { groups: next, removed: group.top }
}

/** The index of the column holding the panel with `id`, or -1. */
function groupIndexOf(groups, id) {
  return groups.findIndex(
    (group) => group.top.id === id || group.bottom?.id === id,
  )
}

/**
 * Creates an independent workspace state. The app uses the shared `workspace`
 * instance below; tests make their own.
 *
 * @param {{ now?: () => Date }} [options]
 */
export function createWorkspaceState({ now = () => new Date() } = {}) {
  const campaign = createStore(null)
  // The current campaign session, `{ id, name }`.
  const campaignSession = createStore(null)
  // The session's open layout, `{ id, name, global, locked? }`. While it is
  // locked, its panels keep their places (see `isLocked`).
  const campaignLayout = createStore(null)
  const documents = createStore([])
  const favorites = createStore([])
  const columns = createStore([])
  // Panels floating over the columns, `{ id, target, title }[]`; the last is
  // drawn on top.
  const floating = createStore([])
  // The cards in the Cards panel's grid, `{ id, target, title }[]` in order.
  const gridCards = createStore([])
  // The last width each target's column had, by column id, so a target
  // reopens at the size it was last used. Saved with the layout.
  const columnWidths = createStore({})
  const notifications = createStore([])
  const wordCount = createStore(0)
  const focusRequest = createStore(null)
  const menuEntries = createStore([])
  let focusNonce = 0
  let notificationNonce = 0

  /** Keeps the width of every open column as its target's last width. */
  function rememberWidths(list) {
    const known = columnWidths.value
    const changed = list.filter((column) => known[column.id] !== column.width)
    if (!changed.length) return
    const next = { ...known }
    for (const column of changed) next[column.id] = column.width
    columnWidths.value = next
  }
  columns.subscribe(rememberWidths)

  /**
   * The width a column for `target` opens at: the given width, else the width
   * the target last had, else its kind's default.
   */
  function widthFor(target, width) {
    return Math.max(
      MIN_COLUMN_WIDTH,
      width ??
        columnWidths.value[targetId(target)] ??
        defaultColumnWidth(target.kind),
    )
  }

  /**
   * Asks the column with `id` to scroll into view and flash, and to send the
   * keyboard to its field (see panel-focus.mjs). A `quiet` request, for a
   * panel that has just opened, only moves the keyboard.
   *
   * @param {string} id
   * @param {{ quiet?: boolean }} [options]
   */
  function focusColumn(id, { quiet = false } = {}) {
    focusNonce += 1
    focusRequest.value = { id, nonce: focusNonce, ...(quiet && { quiet }) }
  }

  /** Takes the panel with `id` out of the floating panels, if it is there. */
  function unfloat(id) {
    const panel = floating.value.find((p) => p.id === id)
    if (panel) floating.value = floating.value.filter((p) => p.id !== id)
    return panel ?? null
  }

  /** Saves a list of columns as the panel list, with its rows repaired. */
  function commit(groups) {
    columns.value = normalize(flatten(groups))
  }

  /**
   * Opens a target, or focuses its column when already open.
   *
   * A new panel goes in the leftmost empty bottom row when there is one.
   * Otherwise `placement: 'document'` replaces the document column (always
   * first; a split document column keeps its split and bottom row), and
   * `placement: 'beside'` adds a resource column at the right end. With
   * `after` naming an open column (a document link names its document's),
   * the new panel is a full-height resource column right after that one,
   * and empty bottom rows are left as they are.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string, placement?: 'document'|'beside', width?: number, focus?: boolean, after?: string }} [options]
   *   `after` is a column id: the new column goes right after it
   *   `beside` adds a resource column at the end, or the document column when none is open
   *   `focus: false` skips the scroll-and-flash
   * @returns {object} The opened or existing panel
   */
  function openColumn(
    target,
    { title, placement = 'document', width, focus = true, after } = {},
  ) {
    if (isGridKind(target.kind)) return openInGrid(target, { title, focus })
    const id = targetId(target)
    const existing = columns.value.find((column) => column.id === id)
    if (existing) {
      focusColumn(id)
      return existing
    }
    const afloat = floating.value.find((panel) => panel.id === id)
    if (afloat) {
      raiseFloating(id)
      focusColumn(id)
      return afloat
    }
    const groups = columnGroups(columns.value)
    const source = after
      ? groups.findIndex(
          (group) => group.top.id === after || group.bottom?.id === after,
        )
      : -1
    if (source >= 0) {
      const column = {
        id,
        target,
        title: title ?? target.path,
        role: 'resource',
        width: widthFor(target, width),
      }
      groups.splice(source + 1, 0, { top: column, bottom: null, split: false })
      commit(groups)
      if (focus) focusColumn(id)
      return columns.value.find((c) => c.id === id)
    }
    const empty = groups.findIndex((group) => group.split && !group.bottom)
    if (empty >= 0) {
      const host = groups[empty].top
      groups[empty] = {
        ...groups[empty],
        bottom: {
          id,
          target,
          title: title ?? target.path,
          role: 'resource',
          row: 'bottom',
          width: host.width,
        },
      }
      commit(groups)
      if (focus) focusColumn(id)
      return columns.value.find((column) => column.id === id)
    }
    const column = {
      id,
      target,
      title: title ?? target.path,
      // A column opened beside becomes the document column when there is none.
      role:
        placement === 'beside' &&
        columns.value.some((c) => c.role === 'document')
          ? 'resource'
          : 'document',
      width: widthFor(target, width),
    }
    if (column.role === 'document') {
      const index = groups.findIndex((group) => group.top.role === 'document')
      const old = index >= 0 ? groups[index] : null
      if (index >= 0) groups.splice(index, 1)
      groups.unshift(
        old?.split
          ? {
              top: {
                ...column,
                split: true,
                rowHeight: old.top.rowHeight,
                width: old.top.width,
              },
              bottom: old.bottom,
              split: true,
            }
          : { top: column, bottom: null, split: false },
      )
      commit(groups)
      wordCount.value = 0
    } else {
      commit([...groups, { top: column, bottom: null, split: false }])
    }
    if (focus) focusColumn(id)
    return columns.value.find((c) => c.id === id)
  }

  /**
   * Puts a target in place of the panel with `id`, keeping that panel's row,
   * width and role (a document dropped on a panel). A target already open in
   * another panel moves here, and the row it leaves closes; dropping it on
   * its own panel only focuses it. When the move empties the document column,
   * the first column takes its role.
   *
   * @param {string} id - The panel to replace
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string }} [options]
   * @returns {object|null} The new panel, or null when `id` is not open
   */
  function replaceColumn(id, target, { title } = {}) {
    const newId = targetId(target)
    const old = columns.value.find((column) => column.id === id)
    if (!old) return null
    if (newId === id) {
      focusColumn(id)
      return old
    }
    unfloat(newId)
    if (id === GRID_ID) gridCards.value = []
    const groups = detach(columnGroups(columns.value), newId).groups
    const index = groupIndexOf(groups, id)
    const group = groups[index]
    const slot = group.top.id === id ? group.top : group.bottom
    const panel = {
      ...slot,
      id: newId,
      target,
      title: title ?? target.path,
      // A target opened before comes back at its own last width, unless it
      // shares a split column's width.
      width: group.split
        ? slot.width
        : (columnWidths.value[newId] ?? slot.width),
    }
    groups[index] =
      group.top.id === id
        ? { ...group, top: panel }
        : { ...group, bottom: panel }
    // Moving the document column's target leaves no document column: the
    // first column takes that role.
    if (!flatten(groups).some((c) => c.role === 'document')) {
      groups[0] = { ...groups[0], top: { ...groups[0].top, role: 'document' } }
    }
    commit(groups)
    if (columns.value.some((c) => c.id === newId && c.role === 'document')) {
      wordCount.value = 0
    }
    focusColumn(newId)
    return columns.value.find((c) => c.id === newId)
  }

  /**
   * Opens a target in a new column at `index` (a document dropped on open
   * space), or focuses its column when already open. It becomes the document
   * column when there is none yet; otherwise it is a resource column, never
   * placed before the document column.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string, index?: number, width?: number }} [options] -
   *   `index` counts columns (`columnGroups`) and defaults to the right end
   * @returns {object} The opened or existing panel
   */
  function insertColumn(target, { title, index, width } = {}) {
    const id = targetId(target)
    unfloat(id)
    const existing = columns.value.find((column) => column.id === id)
    if (existing) {
      focusColumn(id)
      return existing
    }
    const hasDocument = columns.value.some((c) => c.role === 'document')
    if (!hasDocument) return openColumn(target, { title, width })
    const column = {
      id,
      target,
      title: title ?? target.path,
      role: 'resource',
      width: widthFor(target, width),
    }
    const groups = columnGroups(columns.value)
    const at = Math.min(Math.max(index ?? groups.length, 1), groups.length)
    groups.splice(at, 0, { top: column, bottom: null, split: false })
    commit(groups)
    focusColumn(id)
    return column
  }

  /**
   * Gives the first column's top panel the document role and every other
   * panel the resource role, after panels change places. A new first panel
   * clears the word count until its view reports one.
   */
  function setColumnOrder(groups) {
    const first = columns.value[0]?.id
    const list = flatten(groups).map((column, index) => {
      const role = index === 0 ? 'document' : 'resource'
      return column.role === role ? column : { ...column, role }
    })
    columns.value = normalize(list)
    if (list[0]?.id !== first) wordCount.value = 0
  }

  /**
   * Moves the panel with `id` to a new column at `index` (a panel dragged
   * onto open space or between two columns), keeping its width. A panel
   * alone in its column moves with the whole column (a split one keeps its
   * empty bottom row); a panel sharing its column leaves its row, the other
   * row fills that column, and it becomes a full column. `index` counts
   * columns in the order before the move, so dropping a lone column right
   * before or after itself changes nothing.
   *
   * @param {string} id
   * @param {number} index - 0 is the front, the column count is the end
   * @returns {boolean} Whether the panel moved
   */
  function moveColumn(id, index) {
    const groups = columnGroups(columns.value)
    const from = groupIndexOf(groups, id)
    if (from < 0) return false
    const at = Math.min(Math.max(index, 0), groups.length)
    if (!groups[from].bottom) {
      const to = at > from ? at - 1 : at
      if (to === from) return false
      const [group] = groups.splice(from, 1)
      groups.splice(to, 0, group)
      setColumnOrder(groups)
    } else {
      const { groups: next, removed } = detach(groups, id)
      next.splice(at, 0, { top: asFull(removed), bottom: null, split: false })
      setColumnOrder(next)
    }
    focusColumn(id)
    return true
  }

  /**
   * Swaps two panels' places (a panel dragged onto another). Each place keeps
   * its width and row; only what the panels show changes places.
   *
   * @param {string} id - The dragged panel
   * @param {string} otherId - The panel it was dropped on
   * @returns {boolean} Whether they swapped
   */
  function swapColumns(id, otherId) {
    if (id === otherId) return false
    const list = [...columns.value]
    const a = list.findIndex((column) => column.id === id)
    const b = list.findIndex((column) => column.id === otherId)
    if (a < 0 || b < 0) return false
    const first = list[a]
    const second = list[b]
    const content = ({ id, target, title }) => ({ id, target, title })
    list[a] = { ...first, ...content(second) }
    list[b] = { ...second, ...content(first) }
    setColumnOrder(columnGroups(list))
    focusColumn(id)
    return true
  }

  /**
   * Closes the panel with `id`. Closing one row of a split column lets the
   * other row fill the column; closing the top of a column whose bottom row
   * is empty removes the column. Closing the document column clears the word
   * count.
   */
  function closeColumn(id) {
    const closing = columns.value.find((column) => column.id === id)
    if (!closing) return
    commit(detach(columnGroups(columns.value), id).groups)
    if (closing.role === 'document') wordCount.value = 0
    if (id === GRID_ID) gridCards.value = []
  }

  /** Closes every column and floating panel. */
  function clearWorkspace() {
    columns.value = []
    floating.value = []
    gridCards.value = []
    wordCount.value = 0
  }

  /**
   * Opens a target as a floating panel over the columns (the special panels:
   * images, player display, image generation). A target already open, in a
   * column or floating, is focused where it is.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string }} [options]
   * @returns {object} The floating or existing panel
   */
  function openFloating(target, { title, at } = {}) {
    const id = targetId(target)
    const existing =
      columns.value.find((column) => column.id === id) ??
      floating.value.find((panel) => panel.id === id) ??
      gridCards.value.find((card) => card.id === id)
    if (existing) {
      raiseFloating(id)
      focusColumn(id)
      return existing
    }
    const panel = { id, target, title: title ?? target.path, ...(at && { at }) }
    floating.value = [...floating.value, panel]
    focusColumn(id, { quiet: true })
    return panel
  }

  /**
   * Takes the panel with `id` out of the columns and floats it. The place it
   * leaves closes as `closeColumn` does.
   *
   * @returns {boolean} Whether it floated
   */
  function floatColumn(id) {
    const panel = columns.value.find((column) => column.id === id)
    if (!panel) return false
    // The Cards panel keeps its cards while it moves.
    const cards = gridCards.value
    closeColumn(id)
    gridCards.value = cards
    const { target, title } = panel
    floating.value = [...floating.value, { id, target, title }]
    return true
  }

  /**
   * Docks the floating panel with `id` into the columns, where a newly
   * opened panel goes: the leftmost empty bottom row, else a new column at
   * the right end.
   *
   * @returns {object|null} The docked panel, or null when `id` is not floating
   */
  function dockFloating(id) {
    const panel = unfloat(id)
    if (!panel) return null
    return openColumn(panel.target, { title: panel.title, placement: 'beside' })
  }

  /** Whether the Cards panel is open, docked or floating. */
  function gridOpen() {
    return (
      columns.value.some((column) => column.id === GRID_ID) ||
      floating.value.some((panel) => panel.id === GRID_ID)
    )
  }

  /** Opens the Cards panel docked, where a newly opened panel goes, if it is not open. */
  function ensureGrid(focus) {
    if (gridOpen()) return
    openColumn(CARD_GRID_TARGET, {
      placement: 'beside',
      title: CARD_GRID_TITLE,
      focus,
    })
  }

  /**
   * Puts a card in the Cards panel's grid, in the last slot, and focuses it.
   * A card already in the grid is only focused. A card floating or docked
   * as a column leaves that place. The Cards panel opens if it is closed.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string, focus?: boolean, index?: number }} [options] -
   *   `index` puts the card in that slot instead of the last (a card already
   *   in the grid moves there; counted as for `moveGridCard`)
   * @returns {object} The card's grid entry
   */
  function openInGrid(target, { title, focus = true, index } = {}) {
    const id = targetId(target)
    const existing = gridCards.value.find((card) => card.id === id)
    if (existing) {
      if (index !== undefined) moveGridCard(id, index)
    } else {
      const was =
        unfloat(id) ?? columns.value.find((column) => column.id === id)
      if (columns.value.some((column) => column.id === id)) closeColumn(id)
      const list = gridCards.value.slice()
      const at = Math.min(Math.max(index ?? list.length, 0), list.length)
      list.splice(at, 0, {
        id,
        target,
        title: title ?? was?.title ?? target.path,
      })
      gridCards.value = list
    }
    ensureGrid(false)
    if (focus) focusColumn(id)
    return gridCards.value.find((card) => card.id === id)
  }

  /**
   * Takes the card with `id` out of the grid and floats it, at `position`
   * (`{ left, top }` in px) when given.
   */
  function floatGridCard(id, { position } = {}) {
    const card = gridCards.value.find((c) => c.id === id)
    if (!card) return false
    gridCards.value = gridCards.value.filter((c) => c.id !== id)
    floating.value = [
      ...floating.value,
      { ...card, ...(position && { position }) },
    ]
    return true
  }

  /** Closes the card with `id` in the grid. */
  function closeGridCard(id) {
    gridCards.value = gridCards.value.filter((c) => c.id !== id)
  }

  /**
   * Points the grid card with `id` at another target, keeping its slot. A
   * target already open elsewhere is focused instead.
   *
   * @returns {object|null} The card, or null when `id` is not in the grid
   */
  function replaceGridCard(id, target, { title } = {}) {
    const index = gridCards.value.findIndex((card) => card.id === id)
    if (index < 0) return null
    const newId = targetId(target)
    if (newId !== id) {
      const open =
        columns.value.find((column) => column.id === newId) ??
        floating.value.find((panel) => panel.id === newId) ??
        gridCards.value.find((card) => card.id === newId)
      if (open) {
        raiseFloating(newId)
        focusColumn(newId)
        return open
      }
    }
    const card = { id: newId, target, title: title ?? target.path }
    const list = gridCards.value.slice()
    list[index] = card
    gridCards.value = list
    return card
  }

  /**
   * Moves the grid card with `id` to slot `index`, counted before the move
   * (the slot count is the end).
   *
   * @returns {boolean} Whether it moved
   */
  function moveGridCard(id, index) {
    const list = gridCards.value.slice()
    const from = list.findIndex((card) => card.id === id)
    if (from < 0) return false
    const at = Math.min(Math.max(index, 0), list.length)
    const to = at > from ? at - 1 : at
    if (to === from) return false
    const [card] = list.splice(from, 1)
    list.splice(to, 0, card)
    gridCards.value = list
    return true
  }

  /** Replaces the grid's cards with saved ones (`{ target, title }[]`). */
  function restoreGrid(entries) {
    const seen = new Set()
    const list = []
    for (const { target, title } of entries) {
      const id = targetId(target)
      if (seen.has(id)) continue
      seen.add(id)
      list.push({
        id,
        target: { kind: target.kind, path: target.path },
        title: title ?? target.path,
      })
    }
    gridCards.value = list
    if (list.length) ensureGrid(false)
  }

  /**
   * Points the floating panel with `id` at another target in place: it keeps
   * its place in the list and its `key`, so it stays where it was on screen.
   * A target already open elsewhere is focused instead.
   *
   * @returns {object|null} The panel, or null when `id` is not floating
   */
  function replaceFloating(id, target, { title } = {}) {
    const index = floating.value.findIndex((panel) => panel.id === id)
    if (index < 0) return null
    const newId = targetId(target)
    if (newId !== id) {
      const open =
        columns.value.find((column) => column.id === newId) ??
        floating.value.find((panel) => panel.id === newId)
      if (open) {
        raiseFloating(newId)
        focusColumn(newId)
        return open
      }
    }
    const old = floating.value[index]
    const panel = {
      ...old,
      id: newId,
      key: old.key ?? old.id,
      target,
      title: title ?? target.path,
    }
    const list = floating.value.slice()
    list[index] = panel
    floating.value = list
    return panel
  }

  /** Closes the floating panel with `id`. */
  function closeFloating(id) {
    unfloat(id)
    if (id === GRID_ID) gridCards.value = []
  }

  /** Draws the floating panel with `id` above the others. */
  function raiseFloating(id) {
    const list = floating.value
    const index = list.findIndex((panel) => panel.id === id)
    if (index < 0 || index === list.length - 1) return
    floating.value = [...list.filter((p) => p.id !== id), list[index]]
  }

  /**
   * Replaces the floating panels with saved ones (restoring a session).
   * A target already open in a column, or repeated, is skipped.
   *
   * @param {{ target: { kind: string, path: string }, title?: string, position?: { left: number, top: number } }[]} entries
   */
  function restoreFloating(entries) {
    const seen = new Set(columns.value.map((column) => column.id))
    const list = []
    for (const { target, title, position } of entries) {
      const id = targetId(target)
      if (seen.has(id)) continue
      seen.add(id)
      list.push({
        id,
        target,
        title: title ?? target.path,
        ...(position && { position }),
      })
    }
    floating.value = list
  }

  /**
   * Records where the floating panel with `id` was left (`{ left, top }` in
   * px), so the layout keeps it.
   */
  function moveFloating(id, position) {
    floating.value = floating.value.map((panel) =>
      panel.id === id
        ? { ...panel, position: { left: position.left, top: position.top } }
        : panel,
    )
  }

  /**
   * Splits the full column of the panel with `id` into two rows, the bottom
   * one empty. Not for a bottom panel or a column that is already split.
   *
   * @returns {boolean} Whether it split
   */
  function splitColumn(id) {
    const panel = columns.value.find((column) => column.id === id)
    if (!panel || panel.row === 'bottom' || panel.split) return false
    columns.value = columns.value.map((column) =>
      column.id === id
        ? { ...column, split: true, rowHeight: DEFAULT_ROW_SHARE }
        : column,
    )
    return true
  }

  /**
   * Joins a split column whose bottom row is empty back into one row.
   *
   * @param {string} id - The column's top panel
   * @returns {boolean} Whether it joined
   */
  function joinColumn(id) {
    const group = columnGroups(columns.value).find((g) => g.top.id === id)
    if (!group?.split || group.bottom) return false
    commit(
      columnGroups(columns.value).map((g) =>
        g.top.id === id
          ? { top: asFull(g.top), bottom: null, split: false }
          : g,
      ),
    )
    return true
  }

  /**
   * Sets the share of a split column's height its top row takes.
   *
   * @param {string} id - The column's top panel
   * @param {number} share - Clamped to MIN_ROW_SHARE…MAX_ROW_SHARE
   * @returns {boolean} Whether the height changed
   */
  function setRowHeight(id, share) {
    const panel = columns.value.find((column) => column.id === id)
    if (!panel?.split) return false
    const rowHeight = clampRowShare(share)
    if (panel.rowHeight === rowHeight) return false
    columns.value = columns.value.map((column) =>
      column.id === id ? { ...column, rowHeight } : column,
    )
    return true
  }

  /**
   * Moves the panel with `id` into the empty bottom row of the column whose
   * top is `topId` (a panel dropped on an empty row). The row it leaves
   * closes as `closeColumn` does.
   *
   * @returns {boolean} Whether it moved
   */
  function moveToRow(id, topId) {
    if (id === topId) return false
    const groups = columnGroups(columns.value)
    const host = groups.find((group) => group.top.id === topId)
    if (!host?.split || host.bottom || groupIndexOf(groups, id) < 0) {
      return false
    }
    const { groups: next, removed } = detach(groups, id)
    const index = next.findIndex((group) => group.top.id === topId)
    next[index] = {
      ...next[index],
      bottom: {
        ...asFull(removed),
        row: 'bottom',
        role: 'resource',
        width: next[index].top.width,
      },
    }
    setColumnOrder(next)
    focusColumn(id)
    return true
  }

  /**
   * Opens a target in the empty bottom row of the column whose top is
   * `topId` (a document dropped on an empty row). A target already open
   * moves there.
   *
   * @param {string} topId
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string }} [options]
   * @returns {boolean} Whether the row was filled
   */
  function openInRow(topId, target, { title } = {}) {
    const id = targetId(target)
    if (unfloat(id)) return openInRow(topId, target, { title })
    if (columns.value.some((column) => column.id === id)) {
      return moveToRow(id, topId)
    }
    const groups = columnGroups(columns.value)
    const index = groups.findIndex((group) => group.top.id === topId)
    if (index < 0 || !groups[index].split || groups[index].bottom) return false
    groups[index] = {
      ...groups[index],
      bottom: {
        id,
        target,
        title: title ?? target.path,
        role: 'resource',
        row: 'bottom',
        width: groups[index].top.width,
      },
    }
    commit(groups)
    focusColumn(id)
    return true
  }

  /**
   * Replaces every column with a saved layout (restoring a session), without
   * focusing any. Entries are panels in order with the row fields as saved;
   * a repeated target is skipped. The first column's top panel is the
   * document column.
   *
   * @param {{ target: { kind: string, path: string }, title?: string, width?: number, row?: 'bottom', split?: boolean, rowHeight?: number }[]} entries
   */
  function restoreColumns(entries) {
    const seen = new Set()
    const list = []
    for (const entry of entries) {
      const id = targetId(entry.target)
      if (seen.has(id)) continue
      seen.add(id)
      const panel = {
        id,
        target: { kind: entry.target.kind, path: entry.target.path },
        title: entry.title ?? entry.target.path,
        role: list.length === 0 ? 'document' : 'resource',
        width: widthFor(entry.target, entry.width),
      }
      if (entry.row === 'bottom') panel.row = 'bottom'
      if (entry.split) {
        panel.split = true
        panel.rowHeight = clampRowShare(entry.rowHeight)
      }
      list.push(panel)
    }
    columns.value = normalize(list)
    wordCount.value = 0
  }

  /** Sets a column's width (both rows of a split column), never below the minimum. */
  function setColumnWidth(id, width) {
    const clamped = Math.max(MIN_COLUMN_WIDTH, Math.round(width))
    const group = columnGroups(columns.value).find(
      (g) => g.top.id === id || g.bottom?.id === id,
    )
    if (!group) return
    const ids = new Set([group.top.id, group.bottom?.id])
    columns.value = columns.value.map((column) =>
      ids.has(column.id) ? { ...column, width: clamped } : column,
    )
  }

  /** Changes a column's (or floating panel's) header title. */
  function setColumnTitle(id, title) {
    columns.value = columns.value.map((column) =>
      column.id === id ? { ...column, title } : column,
    )
    if (floating.value.some((panel) => panel.id === id)) {
      floating.value = floating.value.map((panel) =>
        panel.id === id ? { ...panel, title } : panel,
      )
    }
  }

  /**
   * Adds a notification to the footer log. The newest is last.
   *
   * @param {string} message
   * @param {{ level?: 'info'|'success'|'warning'|'error' }} [options]
   */
  function notify(message, { level = 'info' } = {}) {
    notificationNonce += 1
    const entry = { id: notificationNonce, message, level, time: now() }
    notifications.value = [...notifications.value, entry].slice(
      -MAX_NOTIFICATIONS,
    )
    return entry
  }

  // A locked layout is a preview and template: its docked panels keep their
  // places, sizes and splits, its floating panels can move but not close or
  // dock, and nothing new opens in it. `unlocked(fn)` lifts this while a
  // layout is closed and another restored.
  let unlockDepth = 0
  let lastLockNotice = -Infinity

  /** Whether the open layout is locked against changes right now. */
  function isLocked() {
    return campaignLayout.value?.locked === true && unlockDepth === 0
  }

  /** Runs `fn` with the lock lifted (restoring or clearing a layout). */
  function unlocked(fn) {
    unlockDepth += 1
    try {
      return fn()
    } finally {
      unlockDepth -= 1
    }
  }

  /**
   * True when the open layout is locked, after saying so (at most once every
   * `LOCK_NOTICE_MS`, so a drag does not fill the log).
   */
  function refuseLocked() {
    if (!isLocked()) return false
    const at = Date.now()
    if (at - lastLockNotice >= LOCK_NOTICE_MS) {
      lastLockNotice = at
      notify(LOCKED_MESSAGE, { level: 'warning' })
    }
    return true
  }

  /** `fn`, refused (answering `refused`) while the layout is locked. */
  const whenUnlocked =
    (fn, refused) =>
    (...args) =>
      refuseLocked() ? refused : fn(...args)

  /** The open panel or card showing `target`, if any. */
  function openPanelOf(target) {
    const id = targetId(target)
    return (
      columns.value.find((column) => column.id === id) ??
      floating.value.find((panel) => panel.id === id) ??
      gridCards.value.find((card) => card.id === id) ??
      null
    )
  }

  /**
   * `openColumn` in a locked layout: an open target is focused, and one
   * that would have gone in the document column replaces what it shows.
   * Anything else would add a panel, and is refused.
   */
  function openColumnLocked(target, options = {}) {
    const open = openPanelOf(target)
    if (open) {
      raiseFloating(open.id)
      focusColumn(open.id)
      return open
    }
    const documentColumn = columns.value.find((c) => c.role === 'document')
    if (
      documentColumn &&
      !isGridKind(target.kind) &&
      (options.placement ?? 'document') === 'document' &&
      !options.after
    ) {
      return replaceColumn(documentColumn.id, target, { title: options.title })
    }
    refuseLocked()
    return null
  }

  /** An open target is focused while locked; a new one is refused. */
  const focusOrRefuse =
    (fn) =>
    (target, ...rest) => {
      if (!isLocked()) return fn(target, ...rest)
      const open = openPanelOf(target)
      if (open) {
        raiseFloating(open.id)
        focusColumn(open.id)
        return open
      }
      refuseLocked()
      return null
    }

  /** `replaceColumn`: while locked, a target open elsewhere is only focused. */
  function replaceColumnGuarded(id, target, options) {
    if (isLocked()) {
      const open = openPanelOf(target)
      if (open && open.id !== id) {
        raiseFloating(open.id)
        focusColumn(open.id)
        return open
      }
    }
    return replaceColumn(id, target, options)
  }

  /** The newest notification, or null. */
  function latestNotification() {
    const list = notifications.value
    return list.length ? list[list.length - 1] : null
  }

  /**
   * Adds a top menu button. Re-registering an id replaces it.
   *
   * @param {{ id: string, label: string, icon?: string, onClick: Function }} entry
   * @returns {() => void} Removes the entry
   */
  function registerMenuEntry(entry) {
    menuEntries.value = [
      ...menuEntries.value.filter((existing) => existing.id !== entry.id),
      entry,
    ]
    return () => {
      menuEntries.value = menuEntries.value.filter(
        (existing) => existing !== entry,
      )
    }
  }

  /**
   * Adds a document to the list or replaces its entry. The list is in the
   * GM's order, so a document keeps its place, and a new document or one
   * whose type changed goes last, as the server puts it. Only `path`,
   * `label`, `type` and `aliases` are kept.
   *
   * @param {{ path: string, label: string, type?: string|null, aliases?: string[] }} doc
   */
  function upsertDocument({ path, label, type = null, aliases = [] }) {
    const entry = { path, label, type, aliases }
    const list = documents.value
    const at = list.findIndex((d) => d.path === path)
    // A new label (the top heading changed) retitles the panels showing it.
    retitleDocument(path, label)
    if (at === -1 || (list[at].type ?? null) !== type) {
      documents.value = [...list.filter((d) => d.path !== path), entry]
      return
    }
    documents.value = list.map((d, i) => (i === at ? entry : d))
  }

  /**
   * Gives every column, floating panel and Card Grid card showing the
   * document at `path` a new title, after a rename or a new top heading.
   * Lists with nothing to change are left as they are.
   */
  function retitleDocument(path, title) {
    if (!title) return
    const stale = (panel) =>
      panel.target.kind === 'document' &&
      panel.target.path === path &&
      panel.title !== title
    for (const store of [columns, floating, gridCards]) {
      if (!store.value.some(stale)) continue
      store.value = store.value.map((panel) =>
        stale(panel) ? { ...panel, title } : panel,
      )
    }
  }

  /**
   * Forgets a deleted document: closes its columns and floating panels and
   * drops it from the document list.
   */
  function removeDocument(path) {
    const shows = (panel) =>
      panel.target.kind === 'document' && panel.target.path === path
    for (const column of columns.value.filter(shows)) closeColumn(column.id)
    for (const panel of floating.value.filter(shows)) closeFloating(panel.id)
    documents.value = documents.value.filter((doc) => doc.path !== path)
  }

  /** The label of a campaign document, else its column title, else its path. */
  function documentTitle(path) {
    return (
      documents.value.find((doc) => doc.path === path)?.label ??
      columns.value.find((column) => column.target.path === path)?.title ??
      floating.value.find((panel) => panel.target.path === path)?.title ??
      path
    )
  }

  return {
    campaign,
    campaignSession,
    campaignLayout,
    documents,
    favorites,
    columns,
    floating,
    gridCards,
    columnWidths,
    notifications,
    wordCount,
    focusRequest,
    menuEntries,
    // Changes a locked layout refuses are wrapped; see `isLocked`.
    openColumn: (target, options) =>
      isLocked()
        ? openColumnLocked(target, options)
        : openColumn(target, options),
    replaceColumn: replaceColumnGuarded,
    insertColumn: focusOrRefuse(insertColumn),
    closeColumn: whenUnlocked(closeColumn),
    moveColumn: whenUnlocked(moveColumn, false),
    swapColumns: whenUnlocked(swapColumns, false),
    clearWorkspace,
    splitColumn: whenUnlocked(splitColumn, false),
    joinColumn: whenUnlocked(joinColumn, false),
    setRowHeight: whenUnlocked(setRowHeight, false),
    moveToRow: whenUnlocked(moveToRow, false),
    openInRow: whenUnlocked(openInRow, null),
    restoreColumns,
    openFloating: focusOrRefuse(openFloating),
    floatColumn: whenUnlocked(floatColumn, false),
    dockFloating: whenUnlocked(dockFloating, null),
    closeFloating: whenUnlocked(closeFloating),
    replaceFloating,
    raiseFloating,
    restoreFloating,
    moveFloating,
    openInGrid: focusOrRefuse(openInGrid),
    floatGridCard: whenUnlocked(floatGridCard, false),
    closeGridCard: whenUnlocked(closeGridCard),
    replaceGridCard,
    moveGridCard: whenUnlocked(moveGridCard, false),
    restoreGrid,
    focusColumn,
    setColumnWidth: whenUnlocked(setColumnWidth),
    isLocked,
    unlocked,
    refuseLocked,
    setColumnTitle,
    notify,
    latestNotification,
    registerMenuEntry,
    documentTitle,
    retitleDocument,
    removeDocument,
    upsertDocument,
  }
}

/** The app's workspace. */
export const workspace = createWorkspaceState()
