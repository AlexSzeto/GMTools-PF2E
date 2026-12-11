// Shared text of each open document, with autosave.
import { useEffect } from 'preact/hooks'
import { fetchDocumentText } from '../workspace/campaign-api.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { wordCount } from './snippets.mjs'

export const AUTOSAVE_DELAY_MS = 1000

/**
 * Writes a document's text.
 *
 * @param {string} path
 * @param {string} text
 */
export async function saveDocumentText(path, text) {
  const res = await fetch(
    `/api/campaign/documents/content?path=${encodeURIComponent(path)}`,
    {
      method: 'PUT',
      keepalive: true,
      headers: { 'Content-Type': 'text/markdown' },
      body: text,
    },
  )
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail.error ?? res.statusText)
  }
  return res.json()
}

/**
 * One text per document path, shared by every column that shows it. Edits
 * save one `delay` after the last change, when the document's last column
 * closes, and on page unload.
 *
 * @param {{ state?: object, delay?: number }} [options]
 */
export function createDocumentSession({
  state = workspace,
  delay = AUTOSAVE_DELAY_MS,
} = {}) {
  /** path → { store, saved, timer, loading } */
  const entries = new Map()

  function entry(path) {
    let found = entries.get(path)
    if (!found) {
      found = {
        store: createStore({ text: null, error: null }),
        saved: null,
        timer: null,
        loading: null,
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
      e.loading = fetchDocumentText(path)
        .then((text) => {
          e.saved = text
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

  /** Replaces a document's text and schedules a save. */
  function update(path, text) {
    const e = entry(path)
    e.store.value = { text, error: null }
    clearTimeout(e.timer)
    e.timer = setTimeout(() => save(path), delay)
  }

  /** Saves now if the text differs from what was last saved. */
  async function save(path) {
    const e = entries.get(path)
    if (!e) return
    clearTimeout(e.timer)
    e.timer = null
    const text = e.store.value.text
    if (text === null || text === e.saved) return
    try {
      const details = await saveDocumentText(path, text)
      e.saved = text
      // The title, type and aliases may have changed with the text.
      if (details?.path) state.upsertDocument(details)
      state.notify(`Saved ${state.documentTitle(path)}`, { level: 'success' })
    } catch (error) {
      state.notify(
        `Could not save ${state.documentTitle(path)}: ${error.message}`,
        { level: 'error' },
      )
    }
  }

  /** Whether a save is waiting for the path. */
  function isPending(path) {
    return Boolean(entries.get(path)?.timer)
  }

  /** Saves every document with a pending edit. */
  function flushAll() {
    return Promise.all(
      [...entries.keys()].filter(isPending).map((path) => save(path)),
    )
  }

  // A document whose last column closed is saved now and forgotten, so the
  // next open reads the file again.
  state.columns.subscribe((columns) => {
    const open = new Set(
      columns
        .filter((c) => c.target.kind === 'document')
        .map((c) => c.target.path),
    )
    for (const path of [...entries.keys()]) {
      if (open.has(path)) continue
      save(path).then(() => {
        if (!state.columns.value.some((c) => c.target.path === path)) {
          entries.delete(path)
        }
      })
    }
  })

  return { load, storeFor, update, save, flushAll, isPending }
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
