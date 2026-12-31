/**
 * Exporting a battle map as a picture in the campaign's image library, where
 * it is a map image like any other and can go on the player display. The
 * picture is the map top down on the parchment page image, whatever the
 * theme, with no grid or selection: framed to its tiles with
 * `EXPORT_PADDING` empty squares around them, or to a given region (what the
 * top-down view shows).
 *
 * A map remembers the picture its export made (`map.image`) and only ever
 * replaces that one: the campaign already holds hand-made pictures named
 * `battlemap-<name>.jpg`, which an export by name could overwrite.
 */
import { OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { PARCHMENT_IMAGE, parchmentColors } from '../theme/parchment-theme.mjs'
import { libraryById, mapBounds } from './map-model.mjs'
import {
  createEdgeMaterial,
  createMissingGeometry,
  createTileMaterial,
  edgeMeshes,
  tileMeshes,
} from './map-view.mjs'
import { addTileLights } from './tile-lighting.mjs'
import { loadTileGeometry } from './tile-thumbs.mjs'

/** Pixels per half-inch square in an exported picture (60 per inch). */
export const EXPORT_PX_PER_SQUARE = 30

/** The longest side an exported picture may have, GPU allowing. */
export const MAX_EXPORT_SIDE = 8192

/** Empty squares around a map's tiles in an exported picture. */
export const EXPORT_PADDING = 2

/**
 * The squares a whole-map picture shows: the tiles' bounds and
 * `EXPORT_PADDING` on every side, or null for a map with no tiles.
 */
export function exportRegion(map, tiles) {
  const bounds = mapBounds(map, tiles)
  if (!bounds) return null
  return {
    x: bounds.x - EXPORT_PADDING,
    y: bounds.y - EXPORT_PADDING,
    w: bounds.w + 2 * EXPORT_PADDING,
    d: bounds.d + 2 * EXPORT_PADDING,
  }
}

/** The parchment page image, loaded. */
export async function loadParchment() {
  const image = new Image()
  image.src = PARCHMENT_IMAGE
  await image.decode()
  return image
}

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
 * Draw a map top down over the parchment image on an offscreen canvas and
 * return it as a JPEG. Every tile model is loaded first, so the picture is
 * never missing one.
 *
 * @param {{ tiles: object[] }} map
 * @param {object[]} tiles - The tile library
 * @param {{
 *   region?: { x: number, y: number, w: number, d: number },
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   loadBackground?: () => Promise<CanvasImageSource>,
 *   edges?: boolean,
 * }} [options] - `region` is the squares to draw; by default the whole
 *   map with padding (`exportRegion`). `edges` draws the tiles' wall edges
 *   over them (as the map shows them), in the parchment theme's primary
 *   colour, since the picture is parchment whatever the theme.
 * @returns {Promise<Blob>}
 */
export async function renderMapImage(
  map,
  tiles,
  {
    region = null,
    loadGeometry = loadTileGeometry,
    loadBackground = loadParchment,
    edges = false,
  } = {},
) {
  if (!map.tiles.length) throw new Error('The map has no tiles to export')
  const bounds = region ?? exportRegion(map, tiles)
  const lib = libraryById(tiles)
  const ids = [...new Set(map.tiles.map((placed) => placed.tile))].filter(
    (id) => lib.has(id),
  )
  const geometries = new Map(
    await Promise.all(ids.map(async (id) => [id, await loadGeometry(id)])),
  )
  const background = await loadBackground()

  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  const material = createTileMaterial()
  const edgeMaterial = createEdgeMaterial(parchmentColors.primary.background)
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
    renderer.setClearColor(0x000000, 0)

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
    if (edges) {
      // Edge lines and entrance circles; their geometry is their own.
      for (const mesh of edgeMeshes({ map, tiles, material: edgeMaterial })) {
        mesh.userData.ownGeometry = true
        meshes.push(mesh)
      }
    }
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

    return await onParchment(canvas, background)
  } finally {
    for (const mesh of meshes) {
      if (mesh.userData.ownGeometry) mesh.geometry.dispose()
      mesh.dispose()
    }
    for (const geometry of geometries.values()) geometry.dispose()
    missingGeometry.dispose()
    material.dispose()
    edgeMaterial.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

/**
 * `source` (a canvas, transparent where nothing is drawn) over the
 * parchment, tiled at its own size, as a JPEG.
 */
async function onParchment(source, background) {
  const { width, height } = source
  const picture = document.createElement('canvas')
  picture.width = width
  picture.height = height
  const context = picture.getContext('2d')
  context.fillStyle = context.createPattern(background, 'repeat')
  context.fillRect(0, 0, width, height)
  context.drawImage(source, 0, 0)
  return await new Promise((resolve, reject) =>
    picture.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error('The browser could not make the picture')),
      'image/jpeg',
      JPEG_QUALITY,
    ),
  )
}

/**
 * What the 45° view shows, as a screenshot on parchment: `view.captureCanvas()`
 * (map-view.mjs) draws it without grid lines or ghosts onto a copy, at the
 * canvas's pixel size.
 *
 * @param {{ captureCanvas: () => HTMLCanvasElement }} view
 * @param {{ loadBackground?: () => Promise<CanvasImageSource> }} [options]
 * @returns {Promise<Blob>} A JPEG
 */
export async function renderViewImage(
  view,
  { loadBackground = loadParchment } = {},
) {
  const background = await loadBackground()
  return await onParchment(view.captureCanvas(), background)
}

/** "<name> View", or "<name> View 2", 3… when the library has that label. */
export function nextViewLabel(images, name) {
  const taken = new Set(images.map((image) => image.label))
  const base = `${name} View`
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/**
 * Upload a new screenshot of the 45° view to the image library, labelled
 * "<name> View" (numbered past the labels already there). It never replaces
 * a picture and is not remembered on the map.
 *
 * @param {{
 *   id: string,
 *   map: { name: string },
 *   api: { listImages: Function, uploadImage: Function },
 *   render: () => Promise<Blob>,
 *   onRender?: () => void,
 * }} options
 * @returns {Promise<string>} The picture's path under images/
 */
export async function exportViewImage({
  id,
  map,
  api,
  render,
  onRender = () => {},
}) {
  onRender()
  const blob = await render()
  const label = nextViewLabel(await api.listImages(), map.name)
  const entry = await api.uploadImage(`battlemap-${id}-view.jpg`, blob, {
    label,
    subtype: 'map',
  })
  return entry.path
}

/**
 * Export a map to the image library. When the picture its last export made
 * is still there, ask first and replace it (keeping its label and tags);
 * otherwise upload a new `battlemap-<id>.jpg` labelled "<name> Map", which
 * the server never lets overwrite another file.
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
    label: `${map.name} Map`,
    subtype: 'map',
  })
  return entry.path
}
