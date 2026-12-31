// Shared text of each open document, with autosave. Every save names the
// version it was edited from, so a save made from an older copy (another tab
// or device saved in between) is refused and the GM chooses what to keep.
import { useEffect } from 'preact/hooks'
import { fetchDocumentVersioned } from '../workspace/campaign-api.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { wordCount } from './snippets.mjs'

export const AUTOSAVE_DELAY_MS = 1000

/** How long to wait before each retry of a failed save; the last repeats. */
export const RETRY_DELAYS_MS = [2000, 4000, 8000, 16000, 30000]

/**
 * Save statuses shown in a document column's header:
 * `saved` — the server holds the text shown; `saving` — a save is on its way;
 * `unsaved` — edits are waiting for the autosave; `failed` — the last save
 * was refused or the document changed somewhere else (a conflict);
 * `offline` — the last save could not reach the server.
 */
export const SAVE_STATUSES = ['saved', 'saving', 'unsaved', 'failed', 'offline']

// Browsers refuse a keepalive request whose body is over 64 KiB, so only a
// small save can outlive the page.
const KEEPALIVE_LIMIT = 60_000

/** A save refused because the document changed since it was read. */
export class SaveConflictError extends Error {
  /** @param {{ error?: string, text: string, version: string }} body */
  constructor(body) {
    super(body.error ?? 'This document was changed somewhere else')
    this.conflict = true
    this.text = body.text
    this.version = body.version
  }
}

async function failure(res) {
  const detail = await res.json().catch(() => ({}))
  if (res.status === 409 && detail?.conflict) {
    return new SaveConflictError(detail)
  }
  const error = new Error(detail.error ?? res.statusText ?? `${res.status}`)
  error.status = res.status
  return error
}

/** Whether a failed save is worth trying again by itself. */
function retryable(error) {
  if (!error.status) return true // could not reach the server
  return error.status >= 500 || error.status === 408 || error.status === 429
}

/**
 * Writes a document's text.
 *
 * @param {string} path
 * @param {string} text
 * @param {{ version?: string|null, force?: boolean, keepalive?: boolean }} [options]
 *   `version` goes in `If-Match`; `force` overwrites whatever the server
 *   holds; `keepalive` lets the request finish after the page unloads
 * @returns {Promise<object>} The document's info, with its new `version`
 */
export async function saveDocumentText(
  path,
  text,
  { version = null, force = false, keepalive = false } = {},
) {
  const headers = { 'Content-Type': 'text/markdown' }
  if (version) headers['If-Match'] = `"${version}"`
  const res = await fetch(
    `/api/campaign/documents/content?path=${encodeURIComponent(path)}${
      force ? '&force=1' : ''
    }`,
    {
      method: 'PUT',
      keepalive: keepalive && text.length < KEEPALIVE_LIMIT,
      headers,
      body: text,
    },
  )
  if (!res.ok) throw await failure(res)
  return res.json()
}

/**
 * Saves text as a new document beside `path` (`<name>-copy.md`).
 *
 * @param {string} path
 * @param {string} text
 * @returns {Promise<object>} The copy's info
 */
export async function saveDocumentCopy(path, text) {
  const res = await fetch(
    `/api/campaign/documents/copy?path=${encodeURIComponent(path)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'text/markdown' },
      body: text,
    },
  )
  if (!res.ok) throw await failure(res)
  return res.json()
}

/**
 * One text per document path, shared by every column that shows it. Edits
 * save one `delay` after the last change, when the document's last column
 * closes, and on page unload. Saves of one document run one at a time.
 *
 * @param {{ state?: object, delay?: number }} [options]
 */
export function createDocumentSession({
  state = workspace,
  delay = AUTOSAVE_DELAY_MS,
} = {}) {
  /**
   * path → { store, status, saved, version, timer, retryTimer, failures,
   *          inFlight, loading, queue, conflict }
   */
  const entries = new Map()
  /** Paths whose last save was refused because the document changed. */
  const conflicts = createStore([])
  const conflictListeners = new Set()

  function entry(path) {
    let found = entries.get(path)
    if (!found) {
      found = {
        store: createStore({ text: null, error: null }),
        status: createStore({ status: 'saved', message: '' }),
        saved: null,
        version: null,
        timer: null,
        retryTimer: null,
        failures: 0,
        inFlight: false,
        loading: null,
        queue: Promise.resolve(),
        conflict: null,
      }
      entries.set(path, found)
    }
    return found
  }

  /** Loads a document once; later calls reuse the shared text. */
  function load(path) {
    const e = entry(path)
    if (e.store.value.text !== null) return Promise.resolve(e.store.value.text)
    if (!e.loading) {
      e.loading = fetchDocumentVersioned(path)
        .then(({ text, version }) => {
          e.saved = text
          e.version = version
          e.store.value = { text, error: null }
          return text
        })
        .catch((error) => {
          e.store.value = { text: null, error }
          state.notify(
            `Could not open ${state.documentTitle(path)}: ${error.message}`,
            { level: 'error' },
          )
          throw error
        })
        .finally(() => {
          e.loading = null
        })
    }
    return e.loading
  }

  /** The store `{ text, error }` for a path. */
  function storeFor(path) {
    return entry(path).store
  }

  /** Sets a document's save status (and an optional explanation). */
  function setStatus(e, status, message = '') {
    const current = e.status.value
    if (current.status !== status || current.message !== message) {
      e.status.value = { status, message }
    }
  }

  /**
   * The status once nothing is being sent: `failed` while a conflict waits
   * for the GM, `saved` when the shown text is the server's, else `unsaved`.
   * After a failed save the status (`failed` or `offline`) stays until a save
   * works.
   */
  function settle(e) {
    if (e.inFlight) return
    if (e.conflict) setStatus(e, 'failed', 'Changed somewhere else')
    else if (e.store.value.text === e.saved || e.store.value.text === null)
      setStatus(e, 'saved')
    else if (e.failures === 0) setStatus(e, 'unsaved')
  }

  function tellConflict(path) {
    for (const listener of conflictListeners) listener(path)
  }

  function setConflict(path, conflict) {
    const e = entry(path)
    e.conflict = conflict
    if (conflict) stopRetrying(e)
    const others = conflicts.value.filter((p) => p !== path)
    conflicts.value = conflict ? [...others, path] : others
    settle(e)
    if (conflict) tellConflict(path)
  }

  function stopRetrying(e) {
    clearTimeout(e.retryTimer)
    e.retryTimer = null
    e.failures = 0
  }

  /** Tries a failed save again after the next delay in `RETRY_DELAYS_MS`. */
  function scheduleRetry(path, e) {
    clearTimeout(e.retryTimer)
    const wait =
      RETRY_DELAYS_MS[Math.min(e.failures - 1, RETRY_DELAYS_MS.length - 1)]
    e.retryTimer = setTimeout(() => {
      e.retryTimer = null
      save(path)
    }, wait)
  }

  /** Replaces a document's text and schedules a save. */
  function update(path, text) {
    const e = entry(path)
    e.store.value = { text, error: null }
    settle(e)
    clearTimeout(e.timer)
    e.timer = setTimeout(() => save(path), delay)
    // Saving waits for the GM's choice; editing on reminds them it's needed.
    if (e.conflict) tellConflict(path)
  }

  /** One save attempt: sends the text if it differs from the server's. */
  async function attempt(path, { force = false, keepalive = false } = {}) {
    const e = entries.get(path)
    if (!e) return
    if (e.conflict && !force) return
    const text = e.store.value.text
    if (text === null || (text === e.saved && !force)) {
      settle(e)
      return
    }
    e.inFlight = true
    setStatus(e, 'saving')
    try {
      const details = await saveDocumentText(path, text, {
        version: e.version,
        force,
        keepalive,
      })
      e.saved = text
      if (details?.version) e.version = details.version
      stopRetrying(e)
      // The title, type and aliases may have changed with the text.
      if (details?.path) state.upsertDocument(details)
    } catch (error) {
      if (error.conflict) {
        e.inFlight = false
        setConflict(path, { text: error.text, version: error.version })
        return
      }
      e.failures += 1
      const offline =
        !error.status ||
        (typeof navigator !== 'undefined' && navigator.onLine === false)
      // Say so once per run of failures; the header keeps showing it.
      if (e.failures === 1) {
        state.notify(
          offline
            ? `Could not reach the server to save ${state.documentTitle(path)}. It will try again by itself.`
            : `Could not save ${state.documentTitle(path)}: ${error.message}`,
          { level: 'error' },
        )
      }
      e.inFlight = false
      setStatus(e, offline ? 'offline' : 'failed', error.message)
      if (retryable(error)) scheduleRetry(path, e)
      return
    } finally {
      e.inFlight = false
    }
    settle(e)
  }

  /**
   * Saves now if the text differs from what was last saved. A save asked for
   * while another of the same document runs waits for it, then sends the
   * latest text.
   */
  function save(path, options) {
    const e = entries.get(path)
    if (!e) return Promise.resolve()
    clearTimeout(e.timer)
    e.timer = null
    e.queue = e.queue.then(() => attempt(path, options))
    return e.queue
  }

  /** Whether a save is waiting for the path. */
  function isPending(path) {
    return Boolean(entries.get(path)?.timer)
  }

  /**
   * Saves every document with a pending edit.
   * @param {{ keepalive?: boolean }} [options] - `keepalive` when the page is
   *   unloading
   */
  function flushAll(options) {
    return Promise.all(
      [...entries.keys()].filter(isPending).map((path) => save(path, options)),
    )
  }

  /** The store `{ status, message }` of a document's save status. */
  function statusFor(path) {
    return entry(path).status
  }

  /** Whether any open document has edits the server does not hold yet. */
  function hasUnsaved() {
    for (const e of entries.values()) {
      if (e.timer || e.inFlight || e.conflict) return true
      if (e.store.value.text !== null && e.store.value.text !== e.saved)
        return true
    }
    return false
  }

  /** Retries every failed save now (the browser came back online). */
  function retryNow() {
    for (const [path, e] of entries) {
      if (e.retryTimer) {
        clearTimeout(e.retryTimer)
        e.retryTimer = null
        save(path)
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', retryNow)
  }

  /** The server's text and version for a document in conflict, or null. */
  function conflictFor(path) {
    return entries.get(path)?.conflict ?? null
  }

  /**
   * Calls `listener(path)` when a save of `path` is refused, and again when
   * the GM edits a document that is still waiting for their choice.
   * @returns {() => void} Stops listening
   */
  function onConflict(listener) {
    conflictListeners.add(listener)
    return () => conflictListeners.delete(listener)
  }

  /** Conflict choice: drop this tab's edits and show the server's text. */
  function keepServer(path) {
    const e = entries.get(path)
    if (!e?.conflict) return
    clearTimeout(e.timer)
    e.timer = null
    const { text, version } = e.conflict
    e.saved = text
    e.version = version
    e.store.value = { text, error: null }
    setConflict(path, null)
    settle(e)
  }

  /** Conflict choice: write this tab's text over the server's. */
  async function overwrite(path) {
    const e = entries.get(path)
    if (!e?.conflict) return
    setConflict(path, null)
    await save(path, { force: true })
  }

  /**
   * Conflict choice: save this tab's text as a new document beside the
   * original, then show the server's text in the original.
   * @returns {Promise<object>} The copy's info
   */
  async function saveCopy(path) {
    const e = entries.get(path)
    if (!e?.conflict) return null
    const copy = await saveDocumentCopy(path, e.store.value.text ?? '')
    state.upsertDocument(copy)
    keepServer(path)
    return copy
  }

  /**
   * Puts a kept version of a document back. Pending edits are saved first,
   * so they are in the history too and the restore can be undone.
   *
   * @param {string} path
   * @param {string} id - The version's id
   * @returns {Promise<{ undo: string }>} `undo` restores the text replaced
   */
  async function restore(path, id) {
    const e = entry(path)
    if (!e.conflict) await save(path)
    const res = await fetch('/api/campaign/documents/history/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, id }),
    })
    if (!res.ok) throw await failure(res)
    const { text, undo, ...details } = await res.json()
    clearTimeout(e.timer)
    e.timer = null
    stopRetrying(e)
    e.saved = text
    e.version = details.version ?? null
    e.store.value = { text, error: null }
    if (e.conflict) setConflict(path, null)
    settle(e)
    if (details.path) state.upsertDocument(details)
    return { undo }
  }

  /**
   * Renames a document: sets its first `# ` heading (its title) to `title`
   * and saves now. Throws when the save does not go through.
   *
   * @param {string} path
   * @param {string} title
   */
  async function rename(path, title) {
    await load(path)
    const e = entry(path)
    const next = setDocumentHeading(e.store.value.text ?? '', title)
    if (next !== e.store.value.text) update(path, next)
    await save(path)
    const { status, message } = e.status.value
    if (status !== 'saved') {
      throw new Error(
        message || `Could not rename ${state.documentTitle(path)}`,
      )
    }
  }

  /** Drops a document's text and pending saves, after it is deleted. */
  function forget(path) {
    const e = entries.get(path)
    if (!e) return
    clearTimeout(e.timer)
    stopRetrying(e)
    if (e.conflict) setConflict(path, null)
    entries.delete(path)
  }

  // A document whose last column or floating panel closed is saved now and
  // forgotten, so the next open reads the file again. One still waiting for
  // the GM's choice after a conflict is kept, so their edits are not lost.
  const shownPaths = () =>
    new Set(
      [...state.columns.value, ...(state.floating?.value ?? [])]
        .filter((c) => c.target.kind === 'document')
        .map((c) => c.target.path),
    )
  const forgetClosed = () => {
    const open = shownPaths()
    for (const path of [...entries.keys()]) {
      if (open.has(path)) continue
      save(path).then(() => {
        const e = entries.get(path)
        if (e && !e.conflict && !e.retryTimer && !shownPaths().has(path)) {
          entries.delete(path)
        }
      })
    }
  }
  state.columns.subscribe(forgetClosed)
  state.floating?.subscribe(forgetClosed)

  return {
    load,
    storeFor,
    update,
    save,
    flushAll,
    isPending,
    statusFor,
    hasUnsaved,
    retryNow,
    conflicts,
    conflictFor,
    onConflict,
    keepServer,
    overwrite,
    saveCopy,
    restore,
    rename,
    forget,
  }
}

/**
 * The text with its first `# ` heading (its title) set to `title`. A document
 * with no heading before its first other line gets one at the top, after any
 * front matter.
 *
 * @param {string} text
 * @param {string} title
 */
export function setDocumentHeading(text, title) {
  const clean = String(title).trim().replace(/\s+/g, ' ')
  const front = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/)?.[0] ?? ''
  const body = text.slice(front.length)
  const lines = body.split('\n')
  const first = lines.findIndex((line) => line.trim() !== '')
  if (first >= 0 && /^#\s+/.test(lines[first])) {
    lines[first] = `# ${clean}`
    return front + lines.join('\n')
  }
  return `${front}# ${clean}\n\n${body.replace(/^\s*\n/, '')}`
}

const sessions = new WeakMap()

/** The document session of a workspace state, made on first use. */
export function documentSessionFor(state = workspace) {
  let session = sessions.get(state)
  if (!session) {
    session = createDocumentSession({ state })
    sessions.set(state, session)
  }
  return session
}

/**
 * A column's document text, shared with other columns showing it. The
 * document column also reports its word count.
 *
 * @returns {{ text: string|null, error: Error|null, update: (text: string) => void }}
 */
export function useDocument(column, state = workspace) {
  const session = documentSessionFor(state)
  const path = column.target.path
  const { text, error } = useStore(session.storeFor(path))
  useEffect(() => {
    session.load(path).catch(() => {})
  }, [path])
  useEffect(() => {
    if (column.role === 'document' && text !== null) {
      state.wordCount.value = wordCount(text)
    }
  }, [text, column.role])
  return { text, error, update: (next) => session.update(path, next) }
}
