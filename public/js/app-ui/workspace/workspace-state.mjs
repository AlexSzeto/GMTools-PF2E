// Workspace state: open columns, notifications, word count and menu entries.
import { createStore } from './store.mjs'

export const DEFAULT_COLUMN_WIDTH = 560
export const MIN_COLUMN_WIDTH = 240
export const MAX_NOTIFICATIONS = 50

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

/**
 * Creates an independent workspace state. The app uses the shared `workspace`
 * instance below; tests make their own.
 *
 * @param {{ now?: () => Date }} [options]
 */
export function createWorkspaceState({ now = () => new Date() } = {}) {
  const campaign = createStore(null)
  const documents = createStore([])
  const favorites = createStore([])
  const columns = createStore([])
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
   * The width a column for `id` opens at: the given width, else the width its
   * target last had, else the default.
   */
  function widthFor(id, width) {
    return Math.max(
      MIN_COLUMN_WIDTH,
      width ?? columnWidths.value[id] ?? DEFAULT_COLUMN_WIDTH,
    )
  }

  /** Asks the column with `id` to scroll into view and flash. */
  function focusColumn(id) {
    focusNonce += 1
    focusRequest.value = { id, nonce: focusNonce }
  }

  /**
   * Opens a target in a column, or focuses its column when already open.
   *
   * `placement: 'document'` replaces the document column (always first);
   * `placement: 'beside'` adds a resource column at the right end.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string, placement?: 'document'|'beside', width?: number, focus?: boolean }} [options]
   *   `beside` adds a resource column at the end, or the document column when none is open
   *   `focus: false` skips the scroll-and-flash (used when restoring a session)
   * @returns {object} The opened or existing column
   */
  function openColumn(
    target,
    { title, placement = 'document', width, focus = true } = {},
  ) {
    const id = targetId(target)
    const existing = columns.value.find((column) => column.id === id)
    if (existing) {
      focusColumn(id)
      return existing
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
      width: widthFor(id, width),
    }
    if (column.role === 'document') {
      const resources = columns.value.filter((c) => c.role !== 'document')
      columns.value = [column, ...resources]
      wordCount.value = 0
    } else {
      columns.value = [...columns.value, column]
    }
    if (focus) focusColumn(id)
    return column
  }

  /**
   * Puts a target in place of the column with `id`, keeping that column's
   * width and role (a document dropped on a column). A target already open in
   * another column moves here; dropping it on its own column only focuses it.
   * When the move empties the document column, the first column takes its role.
   *
   * @param {string} id - The column to replace
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string }} [options]
   * @returns {object|null} The new column, or null when `id` is not open
   */
  function replaceColumn(id, target, { title } = {}) {
    const newId = targetId(target)
    const old = columns.value.find((column) => column.id === id)
    if (!old) return null
    if (newId === id) {
      focusColumn(id)
      return old
    }
    const column = {
      ...old,
      id: newId,
      target,
      title: title ?? target.path,
      // A target opened before comes back at its own last width.
      width: columnWidths.value[newId] ?? old.width,
    }
    const list = columns.value
      .filter((c) => c.id !== newId)
      .map((c) => (c.id === id ? column : c))
    // Moving the document column's target leaves no document column: the
    // first column takes that role.
    if (!list.some((c) => c.role === 'document')) {
      list[0] = { ...list[0], role: 'document' }
    }
    columns.value = list
    if (list.some((c) => c.id === newId && c.role === 'document')) {
      wordCount.value = 0
    }
    focusColumn(newId)
    return list.find((c) => c.id === newId)
  }

  /**
   * Opens a target in a new column at `index` (a document dropped on open
   * space), or focuses its column when already open. It becomes the document
   * column when there is none yet; otherwise it is a resource column, never
   * placed before the document column.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ title?: string, index?: number, width?: number }} [options] -
   *   `index` defaults to the right end
   * @returns {object} The opened or existing column
   */
  function insertColumn(target, { title, index, width } = {}) {
    const id = targetId(target)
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
      width: widthFor(id, width),
    }
    const list = [...columns.value]
    const at = Math.min(Math.max(index ?? list.length, 1), list.length)
    list.splice(at, 0, column)
    columns.value = list
    focusColumn(id)
    return column
  }

  /**
   * Gives the first column the document role and every other column the
   * resource role, after columns change places. A new first column clears the
   * word count until its view reports one.
   */
  function setColumnOrder(list) {
    const first = columns.value[0]?.id
    columns.value = list.map((column, index) => {
      const role = index === 0 ? 'document' : 'resource'
      return column.role === role ? column : { ...column, role }
    })
    if (list[0]?.id !== first) wordCount.value = 0
  }

  /**
   * Moves the column with `id` to `index` (a column dragged onto open space or
   * between two columns), keeping its width. `index` counts positions in the
   * list as it was before the move, so dropping a column right before or
   * after itself changes nothing.
   *
   * @param {string} id
   * @param {number} index - 0 is the front, the column count is the end
   * @returns {boolean} Whether the column moved
   */
  function moveColumn(id, index) {
    const list = [...columns.value]
    const from = list.findIndex((column) => column.id === id)
    if (from < 0) return false
    const at = Math.min(Math.max(index, 0), list.length)
    const to = at > from ? at - 1 : at
    if (to === from) return false
    const [column] = list.splice(from, 1)
    list.splice(to, 0, column)
    setColumnOrder(list)
    focusColumn(id)
    return true
  }

  /**
   * Swaps two columns' places and widths (a column dragged onto another).
   *
   * @param {string} id - The dragged column
   * @param {string} otherId - The column it was dropped on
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
    list[a] = { ...second, width: first.width }
    list[b] = { ...first, width: second.width }
    setColumnOrder(list)
    focusColumn(id)
    return true
  }

  /** Closes the column with `id`; closing the document column clears the word count. */
  function closeColumn(id) {
    const closing = columns.value.find((column) => column.id === id)
    if (!closing) return
    columns.value = columns.value.filter((column) => column.id !== id)
    if (closing.role === 'document') wordCount.value = 0
  }

  /** Closes every column. */
  function clearWorkspace() {
    columns.value = []
    wordCount.value = 0
  }

  /** Sets a column's width, never below the minimum. */
  function setColumnWidth(id, width) {
    const clamped = Math.max(MIN_COLUMN_WIDTH, Math.round(width))
    columns.value = columns.value.map((column) =>
      column.id === id ? { ...column, width: clamped } : column,
    )
  }

  /** Changes a column's header title. */
  function setColumnTitle(id, title) {
    columns.value = columns.value.map((column) =>
      column.id === id ? { ...column, title } : column,
    )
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
   * Adds a document to the list or replaces its entry, keeping the list
   * sorted by label. Only `path`, `label`, `type` and `aliases` are kept.
   *
   * @param {{ path: string, label: string, type?: string|null, aliases?: string[] }} doc
   */
  function upsertDocument({ path, label, type = null, aliases = [] }) {
    const rest = documents.value.filter((d) => d.path !== path)
    documents.value = [...rest, { path, label, type, aliases }].sort((a, b) =>
      a.label.localeCompare(b.label),
    )
  }

  /** The label of a campaign document, else its column title, else its path. */
  function documentTitle(path) {
    return (
      documents.value.find((doc) => doc.path === path)?.label ??
      columns.value.find((column) => column.target.path === path)?.title ??
      path
    )
  }

  return {
    campaign,
    documents,
    favorites,
    columns,
    columnWidths,
    notifications,
    wordCount,
    focusRequest,
    menuEntries,
    openColumn,
    replaceColumn,
    insertColumn,
    closeColumn,
    moveColumn,
    swapColumns,
    clearWorkspace,
    focusColumn,
    setColumnWidth,
    setColumnTitle,
    notify,
    latestNotification,
    registerMenuEntry,
    documentTitle,
    upsertDocument,
  }
}

/** The app's workspace. */
export const workspace = createWorkspaceState()
