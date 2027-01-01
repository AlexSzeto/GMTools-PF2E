/**
 * The map editor's maps: the list, the open map, and saving. Every edit is
 * saved after a short quiet time; switching maps or leaving the page saves
 * a pending edit first. The open map is reopened on the next visit.
 *
 * Saving works as it does for documents: each save names the revision it
 * was edited from, and a save refused because the map changed somewhere
 * else waits for the GM's choice (keep the saved map, overwrite it, or save
 * a copy). A save that cannot reach the server, or that the server fails,
 * is tried again after `RETRY_DELAYS_MS` and as soon as the browser is back
 * online. `saveStatus` is one of the documents' save statuses.
 */
import { useEffect, useRef, useState } from 'preact/hooks'
import { showDialog, showTextPrompt } from '../../custom-ui/overlays/dialog.mjs'
import { RETRY_DELAYS_MS } from '../documents/document-session.mjs'
import { visibleMap } from './visibility.mjs'
import {
  exportMapImage,
  exportViewImage,
  renderMapImage,
  renderViewImage,
} from './map-export.mjs'
import {
  createMap,
  deleteMap,
  listImages,
  listMapHistory,
  listMaps,
  loadMap,
  loadMapVersion,
  replaceImage,
  restoreMapVersion,
  saveMap,
  uploadImage,
} from './maps-api.mjs'

/** Where the open map's id is kept between visits. */
export const OPEN_MAP_KEY = 'gmtools.mapEditor.openMap'

/** How long after the last edit a map is saved, in ms. */
export const SAVE_QUIET_MS = 600

/** The server and dialogs the hook uses; tests pass stand-ins. */
export const DEFAULT_MAPS_API = {
  listMaps,
  loadMap,
  createMap,
  saveMap,
  deleteMap,
  listMapHistory,
  loadMapVersion,
  restoreMapVersion,
  listImages,
  uploadImage,
  replaceImage,
  renderImage: renderMapImage,
  renderView: renderViewImage,
  prompt: showTextPrompt,
  confirm: showDialog,
}

function storageOf(storage) {
  return {
    get: () => {
      try {
        return storage?.getItem?.(OPEN_MAP_KEY) ?? null
      } catch {
        return null
      }
    },
    set: (id) => {
      try {
        if (id) storage?.setItem?.(OPEN_MAP_KEY, id)
        else storage?.removeItem?.(OPEN_MAP_KEY)
      } catch {
        // Private browsing can refuse storage; the map is still open now.
      }
    },
  }
}

/** Whether a failed save is worth trying again by itself. */
function retryable(error) {
  if (!error.status) return true // could not reach the server
  return error.status >= 500 || error.status === 408 || error.status === 429
}

const SAVED = { status: 'saved', message: '' }

/**
 * @param {{ api?: object, storage?: Storage, quietMs?: number, retryDelays?: number[] }} [options]
 */
export function useBattleMaps({
  api = DEFAULT_MAPS_API,
  storage = globalThis.localStorage,
  quietMs = SAVE_QUIET_MS,
  retryDelays = RETRY_DELAYS_MS,
} = {}) {
  const [maps, setMaps] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [map, setMap] = useState(null)
  // Bumped when the open map is replaced from outside the editor (the
  // saved version kept, a version restored), so the editor starts afresh.
  const [generation, setGeneration] = useState(0)
  const [error, setError] = useState('')
  const [saveStatus, setSaveStatus] = useState(SAVED)
  // The latest message for the page's status bar (export progress).
  const [note, setNote] = useState('')
  // A refused save: `{ name, map, revision }` of the map saved elsewhere.
  const [conflict, setConflict] = useState(null)
  const [conflictOpen, setConflictOpen] = useState(false)
  const kept = useRef(storageOf(storage)).current
  // The open map as edited (`map`), as last saved (`saved`) and the
  // revision that save made; `conflict` while a refused save waits.
  const latest = useRef({ id: null, map: null, saved: null, revision: null })
  const timer = useRef(null)
  const retry = useRef({ timer: null, failures: 0 })
  const queue = useRef(Promise.resolve())

  const dirty = () =>
    Boolean(latest.current.id) && latest.current.map !== latest.current.saved

  async function refresh() {
    try {
      const list = await api.listMaps()
      setMaps(list)
      return list
    } catch (e) {
      setError(`Could not load the maps: ${e.message}`)
      return null
    }
  }

  function stopRetrying() {
    clearTimeout(retry.current.timer)
    retry.current = { timer: null, failures: 0 }
  }

  /** The status once nothing is being sent. */
  function settle() {
    if (latest.current.conflict) {
      setSaveStatus({ status: 'failed', message: 'changed somewhere else' })
    } else if (!dirty()) setSaveStatus(SAVED)
    else if (retry.current.failures === 0) {
      setSaveStatus({ status: 'unsaved', message: '' })
    }
  }

  /** One save of the open map, if it has edits (or `force`). */
  async function attempt({ force = false, keepalive = false } = {}) {
    const { id, map: current, revision } = latest.current
    if (!id || !current) return false
    if (latest.current.conflict && !force) return false
    if (current === latest.current.saved && !force) {
      settle()
      return true
    }
    setSaveStatus({ status: 'saving', message: '' })
    try {
      const saved = await api.saveMap(id, current, {
        revision,
        force,
        keepalive,
      })
      if (latest.current.id !== id) return true
      latest.current = {
        ...latest.current,
        saved: current,
        revision: saved.revision ?? revision,
        conflict: null,
      }
      stopRetrying()
      setConflict(null)
      setConflictOpen(false)
      setError('')
      setMaps((list) =>
        list?.map((entry) =>
          entry.id === id
            ? { ...entry, name: saved.name, tileCount: saved.tiles.length }
            : entry,
        ),
      )
      settle()
      return true
    } catch (e) {
      if (latest.current.id !== id) return false
      if (e.conflict) {
        stopRetrying()
        const found = { name: current.name, map: e.map, revision: e.revision }
        latest.current = { ...latest.current, conflict: found }
        setConflict(found)
        setConflictOpen(true)
        settle()
        return false
      }
      retry.current.failures += 1
      const offline =
        !e.status ||
        (typeof navigator !== 'undefined' && navigator.onLine === false)
      // Say so once per run of failures; the status icon keeps showing it.
      if (retry.current.failures === 1) {
        setError(
          offline
            ? `Could not reach the server to save ${current.name}. It will try again by itself.`
            : `Could not save the map: ${e.message}`,
        )
      }
      setSaveStatus({
        status: offline ? 'offline' : 'failed',
        message: e.message,
      })
      if (retryable(e)) {
        clearTimeout(retry.current.timer)
        const failures = retry.current.failures
        retry.current.timer = setTimeout(
          () => saveNow(),
          retryDelays[Math.min(failures - 1, retryDelays.length - 1)],
        )
      }
      return false
    }
  }

  /**
   * Save the open map now; true when it is saved. Saves run one at a time,
   * so a save asked for while one runs sends the latest edits after it.
   */
  function saveNow(options) {
    clearTimeout(timer.current)
    timer.current = null
    const run = queue.current.then(() => attempt(options))
    queue.current = run.catch(() => {})
    return run
  }

  /** Save pending edits now, if there are any. */
  async function flush() {
    if (dirty()) await saveNow()
  }

  /** Make `loaded` the open map, as saved. */
  function show(id, loaded) {
    stopRetrying()
    latest.current = {
      id,
      map: loaded,
      saved: loaded,
      revision: loaded.revision ?? null,
      conflict: null,
    }
    setMap(loaded)
    setOpenId(id)
    setGeneration((n) => n + 1)
    setConflict(null)
    setConflictOpen(false)
    setSaveStatus(SAVED)
  }

  async function open(id) {
    await flush()
    try {
      const loaded = await api.loadMap(id)
      show(id, loaded)
      setNote('')
      setError('')
      kept.set(id)
    } catch (e) {
      setError(`Could not open the map: ${e.message}`)
      kept.set(null)
    }
  }

  function close() {
    clearTimeout(timer.current)
    timer.current = null
    stopRetrying()
    latest.current = { id: null, map: null, saved: null, revision: null }
    setMap(null)
    setOpenId(null)
    setNote('')
    setConflict(null)
    setConflictOpen(false)
    setSaveStatus(SAVED)
    kept.set(null)
  }

  /** An edit of the open map: shown at once, saved after the quiet time. */
  function edit(next) {
    // The exported picture is not part of the editing history, so an undo
    // never loses the map's link to it.
    const image = latest.current.map?.image
    if (image && next.image !== image) next = { ...next, image }
    latest.current = { ...latest.current, map: next }
    setMap(next)
    setNote('')
    // Saving waits for the GM's choice; editing on asks again.
    if (latest.current.conflict) {
      setConflictOpen(true)
      return
    }
    settle()
    clearTimeout(timer.current)
    timer.current = setTimeout(() => saveNow(), quietMs)
  }

  /** Drop the edits that were refused and show the map as saved elsewhere. */
  function keepSaved() {
    const found = latest.current.conflict
    if (!found) return
    show(latest.current.id, { ...found.map, revision: found.revision })
  }

  /** Save the refused edits over the map saved elsewhere. */
  async function overwrite() {
    if (!(await saveNow({ force: true }))) {
      throw new Error('the map could not be saved')
    }
  }

  /** Save the refused edits as a new map "<name> (copy)", and open it. */
  async function saveCopy() {
    const { map: mine } = latest.current
    if (!mine) return
    const made = await api.createMap(`${mine.name} (copy)`)
    // The copy has no picture yet; exporting it makes its own.
    const copy = await api.saveMap(
      made.id,
      {
        name: made.name,
        tiles: mine.tiles,
        labels: mine.labels ?? [],
        props: mine.props ?? [],
      },
      { revision: made.revision },
    )
    // The original stays as it was saved elsewhere; the copy opens.
    show(made.id, copy)
    kept.set(made.id)
    await refresh()
  }

  /** Hide the conflict question; editing on asks it again. */
  function dismissConflict() {
    setConflictOpen(false)
  }

  /** A map's kept versions (the open map's pending edits are saved first). */
  async function history(id) {
    if (id === latest.current.id) await flush()
    return api.listMapHistory(id)
  }

  /**
   * Put a kept version of a map back. When it is the open map, its pending
   * edits are saved first (so the restore can be undone back to them) and
   * the restored map is shown.
   *
   * @returns {Promise<{ undo: string }>}
   */
  async function restoreVersion(id, versionId) {
    if (id === latest.current.id) await flush()
    const restored = await api.restoreMapVersion(id, versionId)
    const { undo, ...rest } = restored
    if (id === latest.current.id) show(id, rest)
    await refresh()
    return { undo }
  }

  async function create() {
    const name = (await api.prompt('New Map', '', 'map name'))?.trim()
    if (!name) return
    try {
      const made = await api.createMap(name)
      await refresh()
      await open(made.id)
    } catch (e) {
      setError(`Could not create the map: ${e.message}`)
    }
  }

  async function rename(entry) {
    const name = (
      await api.prompt('Rename Map', entry.name, 'map name')
    )?.trim()
    if (!name || name === entry.name) return
    if (entry.id === latest.current.id) {
      edit({ ...latest.current.map, name })
      await saveNow()
      return
    }
    try {
      const loaded = await api.loadMap(entry.id)
      await api.saveMap(
        entry.id,
        { ...loaded, name },
        { revision: loaded.revision },
      )
      await refresh()
    } catch (e) {
      setError(`Could not rename the map: ${e.message}`)
    }
  }

  async function remove(entry) {
    const choice = await api.confirm(
      `Delete ${entry.name}? It moves to the campaign's deleted/battle-maps folder, and a copy stays in its history.`,
      'Delete Map',
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    if (entry.id === latest.current.id) close()
    try {
      await api.deleteMap(entry.id)
    } catch (e) {
      setError(`Could not delete the map: ${e.message}`)
    }
    await refresh()
  }

  /**
   * Export the whole open map, with padding, to the image library as
   * "<name> Map" (asking first when that replaces its earlier picture),
   * then remember the picture on the map.
   *
   * @param {object[]} tiles - The tile library
   * @param {{ edges?: boolean, props?: object[], heightShade?: boolean }} [options]
   *   - `edges` draws the tiles' wall edges, as the map shows them; `props`
   *   is the props library; `heightShade` lightens surfaces by their height,
   *   as the top-down view does while it is on
   */
  async function exportImage(
    tiles,
    { edges = false, props = [], visibility = null, heightShade = false } = {},
  ) {
    await flush()
    const { id, map: current } = latest.current
    if (!id || !current) {
      setNote('open a map to export it')
      return
    }
    try {
      const image = await exportMapImage({
        id,
        map: current,
        tiles,
        api,
        // Hidden props and labels are left out of the picture.
        render: (m, t) =>
          api.renderImage(
            visibility ? visibleMap(m, visibility, props) : m,
            t,
            {
              edges,
              props,
              heightShade,
            },
          ),
        onRender: () => setNote('exporting…'),
      })
      if (!image) return
      if (latest.current.id === id && image !== current.image) {
        const next = { ...latest.current.map, image }
        latest.current = { ...latest.current, map: next }
        setMap(next)
        // A failed save shows its own error; the picture is exported anyway.
        if (!(await saveNow())) {
          setNote('')
          return
        }
      }
      setError('')
      setNote(`exported to images/${image}`)
    } catch (e) {
      setNote('')
      setError(`Could not export the map: ${e.message}`)
    }
  }

  /**
   * Export a screenshot of the 45° view to the image library as a new
   * "<name> View" picture (numbered past the ones there); the map does not
   * remember it.
   *
   * @param {{ captureCanvas: () => HTMLCanvasElement }} view - map-view.mjs
   * @param {{ visibility?: object|null, props?: object[] }} [options] - the
   *   labels drawn are those `visibleMap` shows (prop names from `props`)
   */
  async function exportView(view, { visibility = null, props = [] } = {}) {
    const { id, map: current } = latest.current
    if (!id || !current || !view) {
      setNote('open a map to export it')
      return
    }
    try {
      const image = await exportViewImage({
        id,
        map: current,
        api,
        render: () =>
          api.renderView(view, {
            // The labels that show: the map's (unless hidden) and, with
            // Prop Names on, the props' names.
            labels:
              (visibility ? visibleMap(current, visibility, props) : current)
                .labels ?? [],
          }),
        onRender: () => setNote('exporting…'),
      })
      setError('')
      setNote(`exported to images/${image}`)
    } catch (e) {
      setNote('')
      setError(`Could not export the view: ${e.message}`)
    }
  }

  // First visit: list the maps and reopen the one left open.
  useEffect(() => {
    refresh().then((list) => {
      const id = kept.get()
      if (id && list?.some((entry) => entry.id === id)) open(id)
    })
    // Pending edits are sent as the page goes; while anything is not saved
    // yet, the browser asks before closing the tab.
    const leave = () => {
      if (dirty() && !latest.current.conflict) saveNow({ keepalive: true })
    }
    const beforeUnload = (event) => {
      const unsaved = dirty()
      leave()
      if (unsaved) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    // Back online: try a failed save again now.
    const online = () => {
      if (retry.current.failures > 0) saveNow()
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('online', online)
      clearTimeout(retry.current.timer)
      leave()
    }
  }, [])

  return {
    maps,
    openId,
    map,
    generation,
    error,
    saveStatus,
    note,
    conflict,
    conflictOpen,
    open,
    edit,
    create,
    rename,
    remove,
    exportImage,
    exportView,
    keepSaved,
    overwrite,
    saveCopy,
    dismissConflict,
    history,
    restoreVersion,
  }
}
