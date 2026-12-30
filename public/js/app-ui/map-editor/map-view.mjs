/**
 * The map editor's 3D view: the grid and the placed tiles seen straight down
 * through an orthographic camera (+x to the right, +z down the screen, one
 * unit per half-inch grid square; tile models, in inches, are scaled up), or
 * tilted to look down and north at 45° (`setTilted`). Each tile kind is one InstancedMesh, so a map of
 * hundreds of tiles is a handful of draws. It draws only after a change.
 */
import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { SQUARES_PER_INCH, footprint, libraryById } from './map-model.mjs'
import { loadTileGeometry } from './tile-thumbs.mjs'
import { groundAt } from './view-math.mjs'

/** Pixels per grid square: the least, the most and at first. */
export const MIN_SCALE = 4
export const MAX_SCALE = 60
export const START_SCALE = 20

/** Below this many pixels per square the faint every-square lines hide. */
const MINOR_LINES_FROM = 8

/** Squares between the stronger grid lines: an OpenLOCK 2-inch tile. */
const MAJOR_EVERY = 2 * SQUARES_PER_INCH

/** How far the grid reaches from the middle, in squares. */
const GRID_REACH = 400

/** How much a selected tile's colour turns toward the selection colour. */
const SELECTED_MIX = 0.55

const UP = new Vector3(0, 1, 0)

function gridLines(every, color, opacity) {
  const points = []
  for (let i = -GRID_REACH; i <= GRID_REACH; i += every) {
    points.push(i, 0, -GRID_REACH, i, 0, GRID_REACH)
    points.push(-GRID_REACH, 0, i, GRID_REACH, 0, i)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  return new LineSegments(
    geometry,
    new LineBasicMaterial({ color, transparent: true, opacity }),
  )
}

/** The map's light: even fill, and a sun from the south-west so the south
 * faces the tilted view shows are lit. */
export function addMapLights(scene) {
  scene.add(new AmbientLight(0xffffff, 1.3))
  const sun = new DirectionalLight(0xffffff, 1.8)
  sun.position.set(-4, 10, 6)
  scene.add(sun)
}

/** The box drawn for a placed tile no longer in the library: one square. */
export function createMissingGeometry() {
  const geometry = new BoxGeometry(0.9, 0.3, 0.9)
  geometry.translate(0, 0.15, 0)
  return geometry
}

/** Tiles are flat-shaded in their instance colour. */
export function createTileMaterial() {
  return new MeshStandardMaterial({ color: 0xffffff, flatShading: true })
}

/**
 * One InstancedMesh per tile kind on `map`, each tile placed on its
 * footprint, turned, scaled from inches to squares and coloured (tinted
 * toward `selectedColor` when its index is in `selection`). A kind whose
 * model `geometryFor` does not have yet is left out; a tile not in the
 * library is drawn with `missingGeometry`.
 *
 * @param {{
 *   map: { tiles: object[] },
 *   tiles: object[],
 *   geometryFor: (id: string) => import('three').BufferGeometry|undefined,
 *   material: import('three').Material,
 *   missingGeometry: import('three').BufferGeometry,
 *   selection?: Set<number>,
 *   selectedColor?: import('three').Color,
 * }} options
 * @returns {InstancedMesh[]}
 */
export function tileMeshes({
  map,
  tiles,
  geometryFor,
  material,
  missingGeometry,
  selection = new Set(),
  selectedColor = null,
}) {
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const place = new Vector3()
  const one = new Vector3(1, 1, 1)
  const inches = new Vector3(
    SQUARES_PER_INCH,
    SQUARES_PER_INCH,
    SQUARES_PER_INCH,
  )
  const tint = new Color()
  const lib = libraryById(tiles)
  const groups = new Map()
  map.tiles.forEach((placed, index) => {
    const key = lib.has(placed.tile) ? placed.tile : null
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(index)
  })
  const meshes = []
  for (const [id, indexes] of groups) {
    const geometry = id === null ? missingGeometry : geometryFor(id)
    if (!geometry) continue
    const tile = id === null ? null : lib.get(id)
    const mesh = new InstancedMesh(geometry, material, indexes.length)
    indexes.forEach((index, i) => {
      const placed = map.tiles[index]
      const { w, d } = footprint(tile ?? {}, placed.rotation)
      place.set(placed.x + w / 2, 0, placed.y + d / 2)
      turn.setFromAxisAngle(UP, (-placed.rotation * Math.PI) / 180)
      matrix.compose(place, turn, id === null ? one : inches)
      mesh.setMatrixAt(i, matrix)
      tint.set(tile?.colors?.[0] ?? '#8c8c8c')
      if (selectedColor && selection.has(index)) {
        tint.lerp(selectedColor, SELECTED_MIX)
      }
      mesh.setColorAt(i, tint)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    meshes.push(mesh)
  }
  return meshes
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   colors: { line: string, selected: string, ok: string, bad: string },
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   onError?: (message: string) => void,
 * }} options
 * @returns {object} The view; throws where WebGL is missing
 */
export function createMapView(
  canvas,
  { colors, loadGeometry = loadTileGeometry, onError = () => {} },
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  const scene = new Scene()
  addMapLights(scene)

  // Every half-inch square faintly, every 2 inches (an OpenLOCK tile) more.
  const minor = gridLines(1, colors.line, 0.18)
  minor.position.y = -0.02
  const major = gridLines(MAJOR_EVERY, colors.line, 0.45)
  major.position.y = -0.01
  scene.add(minor, major)

  // Near and far reach well past the map, so a tilted view clips nothing.
  const camera = new OrthographicCamera(-1, 1, 1, -1, -2000, 2000)
  camera.up.set(0, 0, -1)
  let scale = START_SCALE
  let centerX = 0
  let centerZ = 0
  let width = 1
  let height = 1
  let tilted = false

  const geometries = new Map()
  const loading = new Set()
  const meshes = []
  const missingGeometry = createMissingGeometry()
  const tileMaterial = createTileMaterial()
  let current = { map: { tiles: [] }, tiles: [], selection: new Set() }

  const ghostMaterial = new MeshBasicMaterial({
    color: colors.ok,
    transparent: true,
    opacity: 0.35,
    depthTest: false,
    side: DoubleSide,
  })
  const ghost = new Mesh(new PlaneGeometry(1, 1), ghostMaterial)
  ghost.rotation.x = -Math.PI / 2
  ghost.position.y = 5
  ghost.renderOrder = 10
  ghost.visible = false
  scene.add(ghost)

  let frame = 0
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
    })
  }

  function cameraState() {
    return { centerX, centerZ, scale, width, height, tilted }
  }

  function placeCamera() {
    const halfW = width / 2 / scale
    const halfH = height / 2 / scale
    camera.left = -halfW
    camera.right = halfW
    camera.top = halfH
    camera.bottom = -halfH
    minor.visible = scale >= MINOR_LINES_FROM
    // Tilted: above and south of the centre by the same amount, so 45°.
    camera.position.set(centerX, 200, centerZ + (tilted ? 200 : 0))
    camera.lookAt(centerX, 0, centerZ)
    camera.updateProjectionMatrix()
    draw()
  }

  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(window.devicePixelRatio || 1)
    renderer.setSize(width, height, false)
    placeCamera()
  }

  function ensureGeometry(id) {
    if (geometries.has(id) || loading.has(id)) return
    loading.add(id)
    loadGeometry(id)
      .then((geometry) => {
        geometries.set(id, geometry)
        rebuild()
      })
      .catch((error) => onError(`Could not load tile ${id}: ${error.message}`))
      .finally(() => loading.delete(id))
  }

  const selectedColor = new Color(colors.selected)

  /** Draw the placed tiles again from `current`. */
  function rebuild() {
    for (const mesh of meshes.splice(0)) {
      scene.remove(mesh)
      mesh.dispose()
    }
    for (const mesh of tileMeshes({
      map: current.map,
      tiles: current.tiles,
      geometryFor: (id) => {
        ensureGeometry(id)
        return geometries.get(id)
      },
      material: tileMaterial,
      missingGeometry,
      selection: current.selection,
      selectedColor,
    })) {
      meshes.push(mesh)
      scene.add(mesh)
    }
    draw()
  }

  return {
    /** Show `map` with the `tiles` library; `selection` is a Set of indexes. */
    setMap(map, tiles, selection = new Set()) {
      current = { map, tiles, selection }
      rebuild()
    },
    /** Show a translucent box over squares (`{ x, y, w, d }`), or hide it. */
    setGhost(rect, ok = true) {
      ghost.visible = Boolean(rect) && !tilted
      if (rect) {
        ghost.scale.set(rect.w, rect.d, 1)
        ghost.position.set(rect.x + rect.w / 2, 5, rect.y + rect.d / 2)
        ghostMaterial.color.set(ok ? colors.ok : colors.bad)
      }
      draw()
    },
    /** The grid square under a point of the canvas, in CSS pixels. */
    screenToCell(px, py) {
      const { x, z } = groundAt(cameraState(), px, py)
      return { x: Math.floor(x), y: Math.floor(z) }
    },
    /** Move the view by a pointer drag of `dx`, `dy` pixels. */
    panBy(dx, dy) {
      const from = groundAt(cameraState(), 0, 0)
      const to = groundAt(cameraState(), dx, dy)
      centerX -= to.x - from.x
      centerZ -= to.z - from.z
      placeCamera()
    },
    /** Zoom by `factor`, keeping the point under (`px`, `py`) still. */
    zoomAt(px, py, factor) {
      const before = groundAt(cameraState(), px, py)
      scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor))
      const after = groundAt(cameraState(), px, py)
      centerX += before.x - after.x
      centerZ += before.z - after.z
      placeCamera()
    },
    /** Look straight down (false) or down and north at 45° (true). */
    setTilted(next) {
      tilted = Boolean(next)
      if (tilted) ghost.visible = false
      placeCamera()
    },
    /** Centre the view on a box of squares. */
    centerOn(rect) {
      centerX = rect.x + rect.w / 2
      centerZ = rect.y + rect.d / 2
      placeCamera()
    },
    /** Pixels per square now. */
    get scale() {
      return scale
    },
    resize,
    dispose() {
      cancelAnimationFrame(frame)
      for (const mesh of meshes) mesh.dispose()
      for (const geometry of geometries.values()) geometry.dispose()
      missingGeometry.dispose()
      tileMaterial.dispose()
      ghostMaterial.dispose()
      renderer.dispose()
    },
  }
}
