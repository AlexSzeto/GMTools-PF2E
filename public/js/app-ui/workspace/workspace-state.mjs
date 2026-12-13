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
  const notifications = createStore([])
  const wordCount = createStore(0)
  const focusRequest = createStore(null)
  const menuEntries = createStore([])
  let focusNonce = 0
  let notificationNonce = 0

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
      role: placement === 'beside' ? 'resource' : 'document',
      width: Math.max(MIN_COLUMN_WIDTH, width ?? DEFAULT_COLUMN_WIDTH),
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
    notifications,
    wordCount,
    focusRequest,
    menuEntries,
    openColumn,
    closeColumn,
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
