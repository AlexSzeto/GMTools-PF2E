/**
 * A small 3D view of one tile's model in its colour, seen from above at an
 * angle, for checking an import.
 */
import { html } from 'htm/preact'
import { useEffect, useRef } from 'preact/hooks'
import {
  Color,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { log } from '../../custom-ui/logger.mjs'
import { addTileLights } from './tile-lighting.mjs'
import { createWaterMaterial, tileWater, waterGeometry } from './tile-water.mjs'
import { addPaint, paintedColor } from './tile-paint.mjs'

/**
 * Draw `geometry` in `color` with `renderer`, seen from above at an angle
 * and framed to fit, in the tiles' light (tile-lighting.mjs). `background` null leaves it transparent.
 * `tile`, when given, adds its water plane (`tile-water.mjs`) or its painted
 * squares (`tile-paint.mjs`), if it has them.
 * @returns {{ dispose: () => void }} The materials, for the caller to dispose
 */
export function renderTile(
  renderer,
  geometry,
  color,
  background,
  aspect,
  tile = null,
) {
  const scene = new Scene()
  if (background) scene.background = new Color(background)
  addTileLights(scene)
  const material = new MeshStandardMaterial({ color, flatShading: true })
  addPaint(material, tile, paintedColor(tile))
  scene.add(new Mesh(geometry, material))
  geometry.computeBoundingBox()
  const water = tileWater(tile)
  const waterParts = water && {
    geometry: waterGeometry(tile, water.height, geometry.boundingBox),
    material: createWaterMaterial(water.color),
  }
  if (waterParts) scene.add(new Mesh(waterParts.geometry, waterParts.material))

  const box = geometry.boundingBox
  const size = Math.max(
    box.max.x - box.min.x,
    box.max.y - box.min.y,
    box.max.z - box.min.z,
  )
  const half = (size * 0.75) / 2 + 0.25
  const camera = new OrthographicCamera(
    -half * aspect,
    half * aspect,
    half,
    -half,
    -100,
    100,
  )
  const middleY = (box.max.y + box.min.y) / 2
  // From the south-west, as the map's 45° view looks: the west faces are
  // in the light and the south faces in shade.
  camera.position.set(-size, middleY + size, size)
  camera.lookAt(0, middleY, 0)
  renderer.render(scene, camera)
  return {
    dispose() {
      material.dispose()
      waterParts?.geometry.dispose()
      waterParts?.material.dispose()
    },
  }
}

/**
 * Render `geometry` into `canvas`, or do nothing where WebGL is missing.
 * @returns {(() => void)|null} Cleanup
 */
export function drawTile(canvas, geometry, color, background, tile = null) {
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true })
  } catch (error) {
    log('map-editor', 'warn', `No 3D preview: ${error.message}`)
    return null
  }
  const width = canvas.clientWidth || canvas.width
  const height = canvas.clientHeight || canvas.height
  renderer.setPixelRatio(window.devicePixelRatio || 1)
  renderer.setSize(width, height, false)
  const material = renderTile(
    renderer,
    geometry,
    color,
    background,
    width / height,
    tile,
  )
  return () => {
    material.dispose()
    renderer.dispose()
  }
}

/**
 * @param {{ geometry: import('three').BufferGeometry|null, color: string, background: string, label?: string, tile?: object|null }} props
 *   - `tile`, when given, draws its water too
 */
export function TilePreview({
  geometry,
  color,
  background,
  label = '',
  tile = null,
}) {
  const canvas = useRef(null)
  const water = tileWater(tile)
  useEffect(() => {
    if (!geometry || !canvas.current) return undefined
    return (
      drawTile(canvas.current, geometry, color, background, tile) ?? undefined
    )
  }, [geometry, color, background, water?.height, water?.color])
  return html`<canvas
    ref=${canvas}
    data-tile-preview
    aria-label=${label}
    width="240"
    height="180"
    style=${{ width: '240px', height: '180px', display: 'block' }}
  ></canvas>`
}
