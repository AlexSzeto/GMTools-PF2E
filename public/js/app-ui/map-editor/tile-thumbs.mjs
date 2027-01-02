/**
 * Thumbnails of library tiles: each tile's model drawn once in its colour
 * and kept as a PNG data URL for the page's life. One offscreen renderer
 * draws them all, one at a time, because a browser allows only a few WebGL
 * contexts at once.
 */
import { WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { log } from '../../custom-ui/logger.mjs'
import { orientGeometry } from './prop-orientation.mjs'
import { renderTile } from './tile-preview.mjs'
import { tileWater } from './tile-water.mjs'
import { paintedColor, paintedSquares } from './tile-paint.mjs'
import { propModelUrl } from './props-api.mjs'
import { tileModelUrl } from './tiles-api.mjs'

/** Side of a thumbnail in pixels (drawn at twice the grid's 96px cell). */
export const THUMB_PX = 192

const cache = new Map()
let queue = Promise.resolve()
let renderer
let noWebGl = false

/**
 * What a thumbnail is drawn from: a recolour, a re-import, a water change
 * or a change of painted squares draws again.
 * `prefix` keeps a prop's thumbnail apart from a tile's with the same id;
 * a prop's base rotation draws it again too.
 */
export function thumbKey(tile, prefix = '') {
  const turn = tile.baseRotation ? `|${tile.baseRotation.join(',')}` : ''
  const water = tileWater(tile)
  const wet = water ? `|water ${water.height} ${water.color}` : ''
  const squares = paintedSquares(tile)
  const paint = squares.length
    ? `|paint ${paintedColor(tile)} ${squares.map((s) => s.join(',')).join(' ')}`
    : ''
  return `${prefix}${tile.id}|${tile.colors?.[0] ?? ''}|${tile.triangles ?? ''}${turn}${wet}${paint}`
}

/** The first mesh's geometry in a loaded glTF scene. */
export function firstGeometry(scene) {
  let geometry = null
  scene.traverse((node) => {
    if (!geometry && node.isMesh) geometry = node.geometry
  })
  return geometry
}

/** Load a model (a tile's or a prop's) and return its geometry. */
export async function loadModelGeometry(url) {
  const gltf = await new GLTFLoader().loadAsync(url)
  const geometry = firstGeometry(gltf.scene)
  if (!geometry) throw new Error('the model has no mesh')
  return geometry
}

/** Load a tile's model and return its geometry. */
export function loadTileGeometry(id) {
  return loadModelGeometry(tileModelUrl(id))
}

/** Load a prop's model and return its geometry. */
export function loadPropGeometry(id) {
  return loadModelGeometry(propModelUrl(id))
}

function sharedRenderer() {
  // A context the GPU dropped (a driver reset, a big export) never draws
  // again; start over with a new one.
  if (renderer?.getContext().isContextLost?.()) {
    renderer.dispose()
    renderer = null
  }
  if (renderer || noWebGl) return renderer ?? null
  try {
    const canvas = document.createElement('canvas')
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
    renderer.setPixelRatio(1)
    renderer.setSize(THUMB_PX, THUMB_PX, false)
    renderer.setClearColor(0x000000, 0)
  } catch (error) {
    noWebGl = true
    log('map-editor', 'warn', `No tile thumbnails: ${error.message}`)
  }
  return renderer ?? null
}

async function draw(tile, loadGeometry) {
  const target = sharedRenderer()
  if (!target) return null
  const geometry = await loadGeometry(tile.id)
  if (tile.baseRotation) orientGeometry(geometry, tile.baseRotation)
  const materials = renderTile(
    target,
    geometry,
    tile.colors?.[0] ?? '#8c8c8c',
    null,
    1,
    tile,
  )
  const url = target.domElement.toDataURL('image/png')
  materials.dispose()
  geometry.dispose()
  return url
}

/**
 * A PNG data URL of `tile`, or null where WebGL is missing or the model
 * cannot be read.
 *
 * @param {object} tile - A library tile or prop (`id`, `colors`, `triangles`)
 * @param {(id: string) => Promise<object>} [loadGeometry]
 * @param {string} [keyPrefix] - 'prop:' for a prop
 * @returns {Promise<string|null>}
 */
export function tileThumb(
  tile,
  loadGeometry = loadTileGeometry,
  keyPrefix = '',
) {
  const key = thumbKey(tile, keyPrefix)
  if (!cache.has(key)) {
    const job = queue.then(() =>
      draw(tile, loadGeometry).catch((error) => {
        log(
          'map-editor',
          'warn',
          `No thumbnail for ${tile.id}: ${error.message}`,
        )
        return null
      }),
    )
    queue = job
    cache.set(key, job)
  }
  return cache.get(key)
}
