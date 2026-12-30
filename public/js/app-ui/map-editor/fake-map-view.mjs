/**
 * A stand-in for the 3D map view (map-view.mjs) in tests, where there is no
 * WebGL: it records what it is asked and maps pixels to squares at 10px per
 * square with square 0, 0 at the top left.
 */
export function fakeMapView() {
  const calls = { setMap: [], ghost: [], pan: [], zoom: [], tilted: [] }
  const view = {
    calls,
    scale: 10,
    setMap: (map, tiles, selection) =>
      calls.setMap.push({ map, tiles, selection }),
    setGhost: (rect, ok) => calls.ghost.push(rect ? { ...rect, ok } : null),
    screenToCell: (px, py) => ({
      x: Math.floor(px / 10),
      y: Math.floor(py / 10),
    }),
    panBy: (dx, dy) => calls.pan.push([dx, dy]),
    zoomAt: (x, y, factor) => calls.zoom.push([x, y, factor]),
    setTilted: (tilted) => calls.tilted.push(tilted),
    centerOn: () => {},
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
 */
export function fakeMapsApi(start = [], answers = [], images = []) {
  const store = new Map(start.map((m) => [m.id, structuredClone(m)]))
  const library = [...images]
  const calls = {
    saveMap: [],
    createMap: [],
    deleteMap: [],
    prompts: [],
    uploadImage: [],
    replaceImage: [],
    renderImage: [],
  }
  const entry = (m) => ({ id: m.id, name: m.name, tileCount: m.tiles.length })
  return {
    calls,
    store,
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
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      store.set(id, { id, name, tiles: [] })
      return structuredClone(store.get(id))
    },
    saveMap: async (id, map) => {
      calls.saveMap.push({ id, map: structuredClone(map) })
      store.set(id, {
        id,
        name: map.name,
        tiles: map.tiles,
        ...(map.image ? { image: map.image } : {}),
      })
      return structuredClone(store.get(id))
    },
    deleteMap: async (id) => {
      calls.deleteMap.push(id)
      store.delete(id)
      return { id }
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
    renderImage: async (map) => {
      calls.renderImage.push(map)
      return new Blob(['picture'], { type: 'image/jpeg' })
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
