/**
 * The map editor's maps: the list, the open map, and saving. Every edit is
 * saved after a short quiet time; switching maps or leaving the page saves
 * a pending edit first. The open map is reopened on the next visit.
 */
import { useEffect, useRef, useState } from 'preact/hooks'
import { showDialog, showTextPrompt } from '../../custom-ui/overlays/dialog.mjs'
import { exportMapImage, renderMapImage } from './map-export.mjs'
import {
  createMap,
  deleteMap,
  listImages,
  listMaps,
  loadMap,
  replaceImage,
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
  listImages,
  uploadImage,
  replaceImage,
  renderImage: renderMapImage,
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

/**
 * @param {{ api?: object, storage?: Storage, quietMs?: number }} [options]
 */
export function useBattleMaps({
  api = DEFAULT_MAPS_API,
  storage = globalThis.localStorage,
  quietMs = SAVE_QUIET_MS,
} = {}) {
  const [maps, setMaps] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [map, setMap] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const kept = useRef(storageOf(storage)).current
  const latest = useRef({ id: null, map: null })
  const timer = useRef(null)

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

  /** Save the open map now; true when it saved. */
  async function saveNow() {
    clearTimeout(timer.current)
    timer.current = null
    const { id, map: current } = latest.current
    if (!id || !current) return false
    setStatus('saving…')
    try {
      const saved = await api.saveMap(id, current)
      setStatus('saved')
      setError('')
      setMaps((list) =>
        list?.map((entry) =>
          entry.id === id
            ? { ...entry, name: saved.name, tileCount: saved.tiles.length }
            : entry,
        ),
      )
      return true
    } catch (e) {
      setStatus('')
      setError(`Could not save the map: ${e.message}`)
      return false
    }
  }

  /** Save a pending edit now, if there is one. */
  async function flush() {
    if (timer.current) await saveNow()
  }

  async function open(id) {
    await flush()
    try {
      const loaded = await api.loadMap(id)
      latest.current = { id, map: loaded }
      setMap(loaded)
      setOpenId(id)
      setStatus('')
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
    latest.current = { id: null, map: null }
    setMap(null)
    setOpenId(null)
    setStatus('')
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
    setStatus('saving…')
    clearTimeout(timer.current)
    timer.current = setTimeout(saveNow, quietMs)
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
      await api.saveMap(entry.id, { ...loaded, name })
      await refresh()
    } catch (e) {
      setError(`Could not rename the map: ${e.message}`)
    }
  }

  async function remove(entry) {
    const choice = await api.confirm(
      `Delete ${entry.name}? It moves to the campaign's deleted/battle-maps folder.`,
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
   * Export the open map to the image library (asking first when that
   * replaces its earlier picture), then remember the picture on the map.
   *
   * @param {object[]} tiles - The tile library
   */
  async function exportImage(tiles) {
    await flush()
    const { id, map: current } = latest.current
    if (!id || !current) return
    try {
      const image = await exportMapImage({
        id,
        map: current,
        tiles,
        api,
        render: api.renderImage,
        onRender: () => setStatus('exporting…'),
      })
      if (!image) return
      if (latest.current.id === id && image !== current.image) {
        const next = { ...latest.current.map, image }
        latest.current = { ...latest.current, map: next }
        setMap(next)
        // A failed save shows its own error; the picture is exported anyway.
        if (!(await saveNow())) return
      }
      setError('')
      setStatus('exported')
    } catch (e) {
      setStatus('')
      setError(`Could not export the map: ${e.message}`)
    }
  }

  // First visit: list the maps and reopen the one left open.
  useEffect(() => {
    refresh().then((list) => {
      const id = kept.get()
      if (id && list?.some((entry) => entry.id === id)) open(id)
    })
    const leave = () => {
      if (timer.current) saveNow()
    }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [])

  return {
    maps,
    openId,
    map,
    error,
    status,
    open,
    edit,
    create,
    rename,
    remove,
    exportImage,
  }
}
