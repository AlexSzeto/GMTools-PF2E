/**
 * Thumbnails of library tiles: each tile's model drawn once in its colour
 * and kept as a PNG data URL for the page's life. One offscreen renderer
 * draws them all, one at a time, because a browser allows only a few WebGL
 * contexts at once.
 */
import { WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { log } from '../../custom-ui/logger.mjs'
import { renderTile } from './tile-preview.mjs'
import { tileModelUrl } from './tiles-api.mjs'

/** Side of a thumbnail in pixels (drawn at twice the grid's 96px cell). */
export const THUMB_PX = 192

const cache = new Map()
let queue = Promise.resolve()
let renderer
let noWebGl = false

/** What a thumbnail is drawn from: a recolour or a re-import draws again. */
export function thumbKey(tile) {
  return `${tile.id}|${tile.colors?.[0] ?? ''}|${tile.triangles ?? ''}`
}

/** The first mesh's geometry in a loaded glTF scene. */
export function firstGeometry(scene) {
  let geometry = null
  scene.traverse((node) => {
    if (!geometry && node.isMesh) geometry = node.geometry
  })
  return geometry
}

/** Load a tile's model and return its geometry. */
export async function loadTileGeometry(id) {
  const gltf = await new GLTFLoader().loadAsync(tileModelUrl(id))
  const geometry = firstGeometry(gltf.scene)
  if (!geometry) throw new Error('the model has no mesh')
  return geometry
}

function sharedRenderer() {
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
  const material = renderTile(
    target,
    geometry,
    tile.colors?.[0] ?? '#8c8c8c',
    null,
    1,
  )
  const url = target.domElement.toDataURL('image/png')
  material.dispose()
  geometry.dispose()
  return url
}

/**
 * A PNG data URL of `tile`, or null where WebGL is missing or the model
 * cannot be read.
 *
 * @param {object} tile - A library tile (`id`, `colors`, `triangles`)
 * @returns {Promise<string|null>}
 */
export function tileThumb(tile, loadGeometry = loadTileGeometry) {
  const key = thumbKey(tile)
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
