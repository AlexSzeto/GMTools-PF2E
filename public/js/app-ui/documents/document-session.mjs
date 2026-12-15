// Shared text of each open document, with autosave. Every save names the
// version it was edited from, so a save made from an older copy (another tab
// or device saved in between) is refused and the GM chooses what to keep.
import { useEffect } from 'preact/hooks'
import { fetchDocumentVersioned } from '../workspace/campaign-api.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { wordCount } from './snippets.mjs'

export const AUTOSAVE_DELAY_MS = 1000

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
  /** path → { store, saved, version, timer, loading, queue, conflict } */
  const entries = new Map()
  /** Paths whose last save was refused because the document changed. */
  const conflicts = createStore([])
  const conflictListeners = new Set()

  function entry(path) {
    let found = entries.get(path)
    if (!found) {
      found = {
        store: createStore({ text: null, error: null }),
        saved: null,
        version: null,
        timer: null,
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

  function tellConflict(path) {
    for (const listener of conflictListeners) listener(path)
  }

  function setConflict(path, conflict) {
    const e = entry(path)
    e.conflict = conflict
    const others = conflicts.value.filter((p) => p !== path)
    conflicts.value = conflict ? [...others, path] : others
    if (conflict) tellConflict(path)
  }

  /** Replaces a document's text and schedules a save. */
  function update(path, text) {
    const e = entry(path)
    e.store.value = { text, error: null }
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
    if (text === null || (text === e.saved && !force)) return
    try {
      const details = await saveDocumentText(path, text, {
        version: e.version,
        force,
        keepalive,
      })
      e.saved = text
      if (details?.version) e.version = details.version
      // The title, type and aliases may have changed with the text.
      if (details?.path) state.upsertDocument(details)
      state.notify(`Saved ${state.documentTitle(path)}`, { level: 'success' })
    } catch (error) {
      if (error.conflict) {
        setConflict(path, { text: error.text, version: error.version })
        return
      }
      state.notify(
        `Could not save ${state.documentTitle(path)}: ${error.message}`,
        { level: 'error' },
      )
    }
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

  // A document whose last column closed is saved now and forgotten, so the
  // next open reads the file again. One still waiting for the GM's choice
  // after a conflict is kept, so their edits are not lost.
  state.columns.subscribe((columns) => {
    const open = new Set(
      columns
        .filter((c) => c.target.kind === 'document')
        .map((c) => c.target.path),
    )
    for (const path of [...entries.keys()]) {
      if (open.has(path)) continue
      save(path).then(() => {
        const e = entries.get(path)
        if (
          e &&
          !e.conflict &&
          !state.columns.value.some((c) => c.target.path === path)
        ) {
          entries.delete(path)
        }
      })
    }
  })

  return {
    load,
    storeFor,
    update,
    save,
    flushAll,
    isPending,
    conflicts,
    conflictFor,
    onConflict,
    keepServer,
    overwrite,
    saveCopy,
  }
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
