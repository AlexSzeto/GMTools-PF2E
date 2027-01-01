/**
 * Exporting a battle map as a picture in the campaign's image library, where
 * it is a map image like any other and can go on the player display. The
 * picture is the map top down on the parchment page image, whatever the
 * theme, with no grid or selection: framed to its tiles and props with
 * `EXPORT_PADDING` empty squares around them, or to a given region (what the
 * top-down view shows). Props are drawn over the tiles and labels over both,
 * as the editor shows them top down.
 *
 * A map remembers the picture its export made (`map.image`) and only ever
 * replaces that one: the campaign already holds hand-made pictures named
 * `battlemap-<name>.jpg`, which an export by name could overwrite.
 */
import { OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { PARCHMENT_IMAGE, parchmentColors } from '../theme/parchment-theme.mjs'
import { labelStyle } from './map-labels.mjs'
import {
  labelsOf,
  libraryById,
  mapBounds,
  propBounds,
  propsOf,
} from './map-model.mjs'
import {
  createEdgeMaterial,
  createMissingGeometry,
  createTileMaterial,
  HEIGHT_SHADE,
  edgeMeshes,
  LABEL_HEIGHT,
  propMeshes,
  tileMeshes,
} from './map-view.mjs'
import { addTileLights } from './tile-lighting.mjs'
import { loadPropGeometry, loadTileGeometry } from './tile-thumbs.mjs'

/** Pixels per half-inch square in an exported picture (60 per inch). */
export const EXPORT_PX_PER_SQUARE = 30

/** The longest side an exported picture may have, GPU allowing. */
export const MAX_EXPORT_SIDE = 8192

/**
 * The most pixels an exported picture may have (4096 × 4096). A weak GPU or
 * a ChromeOS device cannot hold much more in one go.
 */
export const MAX_EXPORT_PIXELS = 4096 * 4096

/**
 * The largest piece of the picture the GPU draws at once, in pixels a side.
 * The picture is drawn piece by piece, so the GPU never holds more than this.
 */
export const EXPORT_CHUNK = 1024

/** Empty squares around a map's tiles in an exported picture. */
export const EXPORT_PADDING = 2

/** `bounds` grown to hold `box` (both `{ x, y, w, d }`), in whole squares. */
function grow(bounds, box) {
  const x = Math.floor(Math.min(bounds?.x ?? Infinity, box.x))
  const y = Math.floor(Math.min(bounds?.y ?? Infinity, box.y))
  const right = Math.ceil(
    Math.max(bounds ? bounds.x + bounds.w : -Infinity, box.x + box.w),
  )
  const bottom = Math.ceil(
    Math.max(bounds ? bounds.y + bounds.d : -Infinity, box.y + box.d),
  )
  return { x, y, w: right - x, d: bottom - y }
}

/**
 * The squares a whole-map picture shows: the tiles' and props' bounds and
 * `EXPORT_PADDING` on every side, or null for a map with neither.
 *
 * @param {object} map
 * @param {object[]} tiles - The tile library
 * @param {object[]} [props] - The props library
 */
export function exportRegion(map, tiles, props = []) {
  let bounds = mapBounds(map, tiles)
  for (const placed of propsOf(map)) {
    bounds = grow(bounds, propBounds(placed, props))
  }
  if (!bounds) return null
  // Labels outside the tiles are in the picture too.
  for (const label of labelsOf(map)) {
    const x = Math.min(bounds.x, Math.floor(label.x))
    const y = Math.min(bounds.y, Math.floor(label.y))
    const right = Math.max(bounds.x + bounds.w, Math.ceil(label.x))
    const bottom = Math.max(bounds.y + bounds.d, Math.ceil(label.y))
    bounds = { x, y, w: right - x, d: bottom - y }
  }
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
 * evenly when the long side would pass `maxSide` or the picture would have
 * more than `maxPixels` pixels.
 *
 * @param {{ w: number, d: number }} bounds - The map's size in squares (`mapBounds`)
 * @param {{ pxPerSquare?: number, maxSide?: number, maxPixels?: number }} [options]
 * @returns {{ width: number, height: number, pxPerSquare: number }}
 */
export function exportSize(
  bounds,
  {
    pxPerSquare = EXPORT_PX_PER_SQUARE,
    maxSide = MAX_EXPORT_SIDE,
    maxPixels = MAX_EXPORT_PIXELS,
  } = {},
) {
  const px = Math.min(
    pxPerSquare,
    maxSide / Math.max(bounds.w, bounds.d),
    Math.sqrt(maxPixels / (bounds.w * bounds.d)),
  )
  return {
    width: Math.max(1, Math.round(bounds.w * px)),
    height: Math.max(1, Math.round(bounds.d * px)),
    pxPerSquare: px,
  }
}

/**
 * The pieces a `width` × `height` picture is drawn in, left to right and top
 * to bottom, none wider or taller than `size`: `{ x, y, width, height }`.
 */
export function exportChunks(width, height, size = EXPORT_CHUNK) {
  const chunks = []
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      chunks.push({
        x,
        y,
        width: Math.min(size, width - x),
        height: Math.min(size, height - y),
      })
    }
  }
  return chunks
}

/**
 * Draw a map top down over the parchment image on an offscreen canvas and
 * return it as a JPEG. Every tile model is loaded first, so the picture is
 * never missing one.
 *
 * @param {{ tiles: object[], props?: object[] }} map
 * @param {object[]} tiles - The tile library
 * @param {{
 *   region?: { x: number, y: number, w: number, d: number },
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   loadPropModel?: (id: string) => Promise<import('three').BufferGeometry>,
 *   loadBackground?: () => Promise<CanvasImageSource>,
 *   edges?: boolean,
 *   props?: object[],
 *   heightShade?: boolean,
 * }} [options] - `props` is the props library, drawn over the tiles.
 *   `heightShade` lightens surfaces by their height, as the top-down view
 *   does while it is on (`createTileMaterial`).
 *   `region` is the squares to draw; by default the whole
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
    loadPropModel = loadPropGeometry,
    loadBackground = loadParchment,
    edges = false,
    props = [],
    heightShade = false,
  } = {},
) {
  const placedProps = propsOf(map)
  if (!map.tiles.length && !placedProps.length) {
    throw new Error('The map has no tiles or props to export')
  }
  const bounds = region ?? exportRegion(map, tiles, props)
  const lib = libraryById(tiles)
  const ids = [...new Set(map.tiles.map((placed) => placed.tile))].filter(
    (id) => lib.has(id),
  )
  const geometries = new Map(
    await Promise.all(ids.map(async (id) => [id, await loadGeometry(id)])),
  )
  const propLib = libraryById(props)
  const propIds = [...new Set(placedProps.map((placed) => placed.prop))].filter(
    (id) => propLib.has(id),
  )
  const propGeometries = new Map(
    await Promise.all(propIds.map(async (id) => [id, await loadPropModel(id)])),
  )
  const background = await loadBackground()

  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  const material = createTileMaterial(
    heightShade ? { value: HEIGHT_SHADE } : null,
  )
  // Floors are never height shaded (`isUnshadedTile`).
  const plainMaterial = heightShade ? createTileMaterial() : material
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
    const chunk = Math.min(EXPORT_CHUNK, maxSide)
    renderer.setPixelRatio(1)
    renderer.setSize(Math.min(chunk, width), Math.min(chunk, height), false)
    renderer.setClearColor(0x000000, 0)

    const scene = new Scene()
    addTileLights(scene)
    meshes.push(
      ...tileMeshes({
        map,
        tiles,
        geometryFor: (id) => geometries.get(id),
        material,
        plainMaterial,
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
    // Props in their own scene, drawn over the tiles as the editor does.
    const propScene = new Scene()
    addTileLights(propScene)
    const propList = propMeshes({
      map,
      props,
      geometryFor: (id) => propGeometries.get(id),
      material,
      missingGeometry,
    })
    meshes.push(...propList)
    for (const mesh of propList) propScene.add(mesh)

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

    // Piece by piece onto the picture, so the GPU only ever holds one piece.
    const px = width / bounds.w
    return await onParchment(width, height, background, async (context) => {
      for (const piece of exportChunks(width, height, chunk)) {
        camera.setViewOffset(
          width,
          height,
          piece.x,
          piece.y,
          canvas.width,
          canvas.height,
        )
        renderer.render(scene, camera)
        if (propList.length) {
          renderer.autoClear = false
          renderer.clearDepth()
          renderer.render(propScene, camera)
          renderer.autoClear = true
        }
        if (gl.isContextLost?.()) {
          throw new Error(
            'The graphics card stopped while drawing the picture. Try again, or reload the page if the map stops drawing.',
          )
        }
        context.drawImage(
          canvas,
          0,
          0,
          piece.width,
          piece.height,
          piece.x,
          piece.y,
          piece.width,
          piece.height,
        )
      }
      // Labels at their place on the picture, as the editor draws them.
      await drawLabels(context, labelsOf(map), {
        toPixel: (label) => ({
          left: (label.x - bounds.x) * px,
          top: (label.y - bounds.y) * px,
          scale: px,
        }),
      })
    })
  } finally {
    for (const mesh of meshes) {
      if (mesh.userData.ownGeometry) mesh.geometry.dispose()
      mesh.dispose()
    }
    for (const geometry of geometries.values()) geometry.dispose()
    for (const geometry of propGeometries.values()) geometry.dispose()
    missingGeometry.dispose()
    material.dispose()
    if (plainMaterial !== material) plainMaterial.dispose()
    edgeMaterial.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

/**
 * Draw labels on a 2D canvas as the editor shows them (`labelStyle`): the
 * text centred on its pixel, on a rounded box of the theme's background at
 * 50%, in the heading or body font, sized by the pixels per square there.
 * The fonts are loaded first, so the picture never falls back to another.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {object[]} labels - `{ x, y, text, font }`
 * @param {{
 *   toPixel: (label: object) => { left: number, top: number, scale: number }|null,
 *   theme?: object,
 *   fonts?: { load: (font: string) => Promise<unknown> }|null,
 * }} options - `toPixel` places a label's point on the canvas and says how
 *   many pixels a square is there
 */
export async function drawLabels(
  context,
  labels,
  { toPixel, theme = currentTheme.value, fonts = globalThis.document?.fonts },
) {
  const placed = labels
    .map((label) => {
      const at = toPixel(label)
      return at && { label, at, look: labelStyle(theme, label.font, at.scale) }
    })
    .filter(Boolean)
  const css = ({ look }) => `${look.size}px ${look.family}`
  await Promise.all(
    [...new Set(placed.map(css))].map((font) =>
      fonts?.load?.(font).catch(() => {}),
    ),
  )
  context.save()
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const entry of placed) {
    const { label, at, look } = entry
    context.font = css(entry)
    // The same box as the editor's: 0.1em above and below, 0.4em aside.
    const width = context.measureText(label.text).width + 0.8 * look.size
    const height = 1.4 * look.size
    const radius = Math.min(4, height / 2)
    context.fillStyle = look.background
    context.beginPath()
    if (context.roundRect) {
      context.roundRect(
        at.left - width / 2,
        at.top - height / 2,
        width,
        height,
        radius,
      )
    } else {
      context.rect(at.left - width / 2, at.top - height / 2, width, height)
    }
    context.fill()
    context.fillStyle = look.color
    context.fillText(label.text, at.left, at.top)
  }
  context.restore()
}

/**
 * A `width` × `height` picture on the parchment, tiled at its own size, as a
 * JPEG. `paint(context)` draws the map (transparent where nothing is drawn)
 * and the labels over it before it is encoded.
 */
async function onParchment(width, height, background, paint) {
  const picture = document.createElement('canvas')
  picture.width = width
  picture.height = height
  const context = picture.getContext('2d')
  context.fillStyle = context.createPattern(background, 'repeat')
  context.fillRect(0, 0, width, height)
  await paint(context)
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
 * `labels` are drawn where the view shows them, over everything, as in the
 * editor; the canvas is at the device's pixel ratio, so they are scaled to it.
 *
 * @param {{ captureCanvas: () => HTMLCanvasElement, pointToScreen?: Function }} view
 * @param {{
 *   loadBackground?: () => Promise<CanvasImageSource>,
 *   labels?: object[],
 *   pixelRatio?: number,
 * }} [options]
 * @returns {Promise<Blob>} A JPEG
 */
export async function renderViewImage(
  view,
  {
    loadBackground = loadParchment,
    labels = [],
    pixelRatio = globalThis.devicePixelRatio || 1,
  } = {},
) {
  const background = await loadBackground()
  const source = view.captureCanvas()
  return await onParchment(
    source.width,
    source.height,
    background,
    (context) => {
      context.drawImage(source, 0, 0)
      return drawLabels(context, labels, {
        toPixel: (label) => {
          const at = view.pointToScreen?.(label.x, label.y, LABEL_HEIGHT)
          return (
            at && {
              left: at.left * pixelRatio,
              top: at.top * pixelRatio,
              scale: at.scale * pixelRatio,
            }
          )
        },
      })
    },
  )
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
