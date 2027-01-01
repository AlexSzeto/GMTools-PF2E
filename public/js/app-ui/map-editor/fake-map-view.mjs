/**
 * A stand-in for the 3D map view (map-view.mjs) in tests, where there is no
 * WebGL: it records what it is asked and maps pixels to squares at 10px per
 * square with square 0, 0 at the top left.
 */
export function fakeMapView() {
  const calls = {
    setMap: [],
    ghost: [],
    ghostTiles: [],
    ghostProps: [],
    pan: [],
    zoom: [],
    tilted: [],
    turn: [],
    edges: [],
    center: [],
    heightShade: [],
  }
  const listeners = new Set()
  let tilted = false
  let turn = 0
  const view = {
    calls,
    scale: 10,
    setMap: (map, tiles, selection, extra = {}) =>
      calls.setMap.push({
        map,
        tiles,
        selection,
        props: extra.props ?? [],
        propSelection: extra.propSelection ?? new Set(),
      }),
    setGhost: (rect, ok) => calls.ghost.push(rect ? { ...rect, ok } : null),
    setGhostTiles: (placed = []) =>
      calls.ghostTiles.push(placed.map((p) => ({ ...p }))),
    setGhostProps: (placed = []) =>
      calls.ghostProps.push(placed.map((p) => ({ ...p }))),
    cellRectToScreen: (rect) => ({
      left: rect.x * 10,
      top: rect.y * 10,
      width: rect.w * 10,
      height: rect.d * 10,
    }),
    captureCanvas: () => ({ captured: true, width: 400, height: 300 }),
    screenToCell: (px, py) => ({
      x: Math.floor(px / 10),
      y: Math.floor(py / 10),
    }),
    panBy: (dx, dy) => calls.pan.push([dx, dy]),
    zoomAt: (x, y, factor) => calls.zoom.push([x, y, factor]),
    setTilted: (next) => {
      tilted = Boolean(next)
      calls.tilted.push(next)
    },
    get tilted() {
      return tilted
    },
    pointToScreen: (x, y) => ({ left: x * 10, top: y * 10, scale: 10 }),
    screenToPoint: (px, py) => ({ x: px / 10, y: py / 10 }),
    onCameraChange: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    /** Tell the camera listeners it moved, as a pan or zoom would. */
    moveCamera: () => [...listeners].forEach((listener) => listener()),
    turnView: (by) => {
      calls.turn.push(by)
      turn = (((turn + by) % 4) + 4) % 4
      listeners.forEach((listener) => listener())
    },
    /** Map north on screen: up, turned a quarter clockwise per turn. */
    northAngle: () => 90 * turn,
    setEdges: (show) => calls.edges.push(show),
    setHeightShade: (on) => calls.heightShade.push(on),
    centerOn: (rect) => calls.center.push(rect),
    resize: () => {},
    dispose: () => {},
  }
  const createView = () => view
  return { view, createView }
}

/**
 * A stand-in for the maps server and dialogs (`DEFAULT_MAPS_API` in
 * use-battle-maps.mjs), keeping maps in memory. `answers` feeds the prompts
 * and confirmations in order.
 *
 * Like the server, every map has a `revision` that a save must name (or be
 * forced), and an overwrite or restore keeps the map it replaces in the
 * map's history. `changeElsewhere(id, map)` saves as another tab would, and
 * `failNext(error)` makes the next save throw `error`.
 */
export function fakeMapsApi(start = [], answers = [], images = []) {
  let counter = 0
  const nextRevision = () => `r${++counter}`
  const store = new Map(
    start.map((m) => [
      m.id,
      { ...structuredClone(m), revision: nextRevision() },
    ]),
  )
  const library = [...images]
  const kept = new Map() // id → [{ id, savedAt, reason, map }], newest first
  const failures = []
  const calls = {
    saveMap: [],
    createMap: [],
    deleteMap: [],
    prompts: [],
    uploadImage: [],
    replaceImage: [],
    renderImage: [],
    renderView: [],
    restore: [],
  }
  const entry = (m) => ({ id: m.id, name: m.name, tileCount: m.tiles.length })
  const keep = (id, reason) => {
    const versionId = `v${++counter}--${reason}`
    const list = kept.get(id) ?? []
    list.unshift({
      id: versionId,
      savedAt: new Date(2026, 11, 30, 12, counter).toISOString(),
      reason,
      size: 100,
      map: structuredClone(store.get(id)),
    })
    kept.set(id, list)
    return versionId
  }
  const put = (id, map) => {
    store.set(id, {
      id,
      name: map.name,
      tiles: structuredClone(map.tiles),
      ...(map.labels ? { labels: structuredClone(map.labels) } : {}),
      ...(map.props ? { props: structuredClone(map.props) } : {}),
      ...(map.image ? { image: map.image } : {}),
      revision: nextRevision(),
    })
    return structuredClone(store.get(id))
  }
  return {
    calls,
    store,
    changeElsewhere: (id, map) => put(id, map),
    failNext: (error) => failures.push(error),
    listMaps: async () =>
      [...store.values()]
        .map(entry)
        .sort((a, b) => a.name.localeCompare(b.name)),
    loadMap: async (id) => {
      if (!store.has(id)) throw new Error('No such map')
      return structuredClone(store.get(id))
    },
    createMap: async (name) => {
      calls.createMap.push(name)
      const id = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/-$/, '')
      return put(id, { name, tiles: [] })
    },
    saveMap: async (id, map, options = {}) => {
      calls.saveMap.push({ id, map: structuredClone(map), options })
      if (failures.length) throw failures.shift()
      const saved = store.get(id)
      if (!saved) throw Object.assign(new Error('No such map'), { status: 404 })
      if (!options.force && options.revision !== saved.revision) {
        throw Object.assign(new Error('The map was changed somewhere else'), {
          status: 409,
          conflict: true,
          map: structuredClone(saved),
          revision: saved.revision,
        })
      }
      if (options.force) keep(id, 'before-overwrite')
      return put(id, map)
    },
    deleteMap: async (id) => {
      calls.deleteMap.push(id)
      store.delete(id)
      return { id }
    },
    listMapHistory: async (id) =>
      (kept.get(id) ?? []).map(({ map, ...version }) => ({
        ...version,
        tileCount: map.tiles.length,
      })),
    loadMapVersion: async (id, versionId) =>
      structuredClone(kept.get(id).find((v) => v.id === versionId).map),
    restoreMapVersion: async (id, versionId) => {
      calls.restore.push({ id, versionId })
      const version = kept.get(id).find((v) => v.id === versionId)
      const undo = keep(id, 'before-restore')
      return { ...put(id, version.map), undo }
    },
    listImages: async () => library.map((image) => ({ ...image })),
    uploadImage: async (name, blob, details) => {
      calls.uploadImage.push({ name, blob, details })
      // Like the server: a taken name gets a number.
      let path = name
      for (let n = 2; library.some((image) => image.path === path); n++) {
        path = name.replace(/\.jpg$/, `-${n}.jpg`)
      }
      library.push({ path, ...details })
      return { path, ...details }
    },
    replaceImage: async (path, blob) => {
      calls.replaceImage.push({ path, blob })
      return library.find((image) => image.path === path)
    },
    renderImage: async (map, tiles, options = {}) => {
      calls.renderImage.push({
        ...map,
        region: options.region,
        edges: options.edges,
        labels: map.labels,
        propLibrary: options.props,
      })
      return new Blob(['picture'], { type: 'image/jpeg' })
    },
    renderView: async (view, options = {}) => {
      calls.renderView.push({ ...view.captureCanvas(), labels: options.labels })
      return new Blob(['view'], { type: 'image/jpeg' })
    },
    prompt: async (...args) => {
      calls.prompts.push(args)
      return answers.shift() ?? null
    },
    confirm: async (...args) => {
      calls.prompts.push(args)
      return answers.shift() ?? null
    },
  }
}
