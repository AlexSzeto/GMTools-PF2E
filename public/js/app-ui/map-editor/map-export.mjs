/**
 * Exporting a battle map as a picture in the campaign's image library, where
 * it is a map image like any other and can go on the player display. The
 * picture is the map top down, framed to its tiles, black around them, with
 * no grid or selection.
 *
 * A map remembers the picture its export made (`map.image`) and only ever
 * replaces that one: the campaign already holds hand-made pictures named
 * `battlemap-<name>.jpg`, which an export by name could overwrite.
 */
import { OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { libraryById, mapBounds } from './map-model.mjs'
import {
  createMissingGeometry,
  createTileMaterial,
  tileMeshes,
} from './map-view.mjs'
import { addTileLights } from './tile-lighting.mjs'
import { loadTileGeometry } from './tile-thumbs.mjs'

/** Pixels per half-inch square in an exported picture (60 per inch). */
export const EXPORT_PX_PER_SQUARE = 30

/** The longest side an exported picture may have, GPU allowing. */
export const MAX_EXPORT_SIDE = 8192

/** JPEG quality of an exported picture. */
const JPEG_QUALITY = 0.9

/**
 * The pixel size of a map's picture: `pxPerSquare` per square, scaled down
 * evenly when the long side would pass `maxSide`.
 *
 * @param {{ w: number, d: number }} bounds - The map's size in squares (`mapBounds`)
 * @param {{ pxPerSquare?: number, maxSide?: number }} [options]
 * @returns {{ width: number, height: number, pxPerSquare: number }}
 */
export function exportSize(
  bounds,
  { pxPerSquare = EXPORT_PX_PER_SQUARE, maxSide = MAX_EXPORT_SIDE } = {},
) {
  const longest = Math.max(bounds.w, bounds.d) * pxPerSquare
  const px =
    longest > maxSide ? maxSide / Math.max(bounds.w, bounds.d) : pxPerSquare
  return {
    width: Math.max(1, Math.round(bounds.w * px)),
    height: Math.max(1, Math.round(bounds.d * px)),
    pxPerSquare: px,
  }
}

/**
 * Draw a map top down on an offscreen canvas and return it as a JPEG.
 * Every tile model is loaded first, so the picture is never missing one.
 *
 * @param {{ tiles: object[] }} map
 * @param {object[]} tiles - The tile library
 * @param {{ loadGeometry?: (id: string) => Promise<import('three').BufferGeometry> }} [options]
 * @returns {Promise<Blob>}
 */
export async function renderMapImage(
  map,
  tiles,
  { loadGeometry = loadTileGeometry } = {},
) {
  const bounds = mapBounds(map, tiles)
  if (!bounds) throw new Error('The map has no tiles to export')
  const lib = libraryById(tiles)
  const ids = [...new Set(map.tiles.map((placed) => placed.tile))].filter(
    (id) => lib.has(id),
  )
  const geometries = new Map(
    await Promise.all(ids.map(async (id) => [id, await loadGeometry(id)])),
  )

  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  })
  const material = createTileMaterial()
  const missingGeometry = createMissingGeometry()
  const meshes = []
  try {
    const gl = renderer.getContext()
    const maxSide = Math.min(
      MAX_EXPORT_SIDE,
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      ...gl.getParameter(gl.MAX_VIEWPORT_DIMS),
    )
    const { width, height } = exportSize(bounds, { maxSide })
    renderer.setPixelRatio(1)
    renderer.setSize(width, height, false)
    renderer.setClearColor(0x000000, 1)

    const scene = new Scene()
    addTileLights(scene)
    meshes.push(
      ...tileMeshes({
        map,
        tiles,
        geometryFor: (id) => geometries.get(id),
        material,
        missingGeometry,
      }),
    )
    for (const mesh of meshes) scene.add(mesh)

    const camera = new OrthographicCamera(
      -bounds.w / 2,
      bounds.w / 2,
      bounds.d / 2,
      -bounds.d / 2,
      -2000,
      2000,
    )
    const cx = bounds.x + bounds.w / 2
    const cz = bounds.y + bounds.d / 2
    camera.up.set(0, 0, -1)
    camera.position.set(cx, 200, cz)
    camera.lookAt(cx, 0, cz)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)

    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error('The browser could not make the picture')),
        'image/jpeg',
        JPEG_QUALITY,
      ),
    )
  } finally {
    for (const mesh of meshes) mesh.dispose()
    for (const geometry of geometries.values()) geometry.dispose()
    missingGeometry.dispose()
    material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

/**
 * Export a map to the image library. When the picture its last export made
 * is still there, ask first and replace it (keeping its label and tags);
 * otherwise upload a new `battlemap-<id>.jpg`, which the server never lets
 * overwrite another file.
 *
 * @param {{
 *   id: string,
 *   map: { name: string, tiles: object[], image?: string },
 *   tiles: object[],
 *   api: { listImages: Function, uploadImage: Function, replaceImage: Function, confirm: Function },
 *   render?: (map: object, tiles: object[]) => Promise<Blob>,
 *   onRender?: () => void,
 * }} options - `onRender` hears when the drawing starts, after any question
 * @returns {Promise<string|null>} The picture's path under images/, or null when cancelled
 */
export async function exportMapImage({
  id,
  map,
  tiles,
  api,
  render = renderMapImage,
  onRender = () => {},
}) {
  const images = map.image ? await api.listImages() : []
  const existing = map.image
    ? images.find((image) => image.path === map.image)
    : null
  if (existing) {
    const choice = await api.confirm(
      `Replace the picture exported from ${map.name} (${existing.path})? The old picture moves to the campaign's deleted/images folder.`,
      'Export Image',
      ['Replace', 'Cancel'],
    )
    if (choice !== 'Replace') return null
    onRender()
    const blob = await render(map, tiles)
    await api.replaceImage(existing.path, blob)
    return existing.path
  }
  onRender()
  const blob = await render(map, tiles)
  const entry = await api.uploadImage(`battlemap-${id}.jpg`, blob, {
    label: map.name,
    subtype: 'map',
  })
  return entry.path
}
