/**
 * The map editor's 3D view: the grid and the placed tiles seen straight down
 * through an orthographic camera (+x to the right, +z down the screen, one
 * unit per half-inch grid square; tile models, in inches, are scaled up), or
 * tilted (`setTilted`): a perspective camera looking down 45° and diagonally
 * across the grid from the south-west, like an isometric angle. Each tile kind is one InstancedMesh, so a map of
 * hundreds of tiles is a handful of draws. It draws only after a change.
 *
 * Props (`setMap`'s fourth argument) stand centred on their point with their
 * bottom one square up. Top down they are drawn in a second pass over the
 * tiles, so no wall ever covers one; tilted they share the tiles' scene, so
 * walls can hide them.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  LessEqualDepth,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import {
  PROP_HEIGHT,
  SQUARES_PER_INCH,
  footprint,
  libraryById,
} from './map-model.mjs'
import {
  edgeLines,
  entranceCircle,
  hasEdges,
  placeEdgeLine,
  placeEntranceCircle,
} from './tile-edges.mjs'
import { addTileLights, turnSun } from './tile-lighting.mjs'
import { drawnColor, isFloorsTile, lightnessStep } from './color-palette.mjs'
import { baseMatrix } from './prop-orientation.mjs'
import { createWaterMaterial, tileWater, waterGeometry } from './tile-water.mjs'
import { addPaint, paintedColor, paintedSquares } from './tile-paint.mjs'
import { loadPropGeometry, loadTileGeometry } from './tile-thumbs.mjs'
import {
  flatAxes,
  flatToScreen,
  groundAt,
  screenAngle,
  tiltedCamera,
} from './view-math.mjs'

/** Pixels per grid square: the least, the most and at first. */
export const MIN_SCALE = 4
export const MAX_SCALE = 60
export const START_SCALE = 20

/** Below this many pixels per square the faint every-square lines hide. */
const MINOR_LINES_FROM = 8

/** Squares between the stronger grid lines: an OpenLOCK 2-inch tile. */
const MAJOR_EVERY = 2 * SQUARES_PER_INCH

/**
 * How far above the ground a label is centred in the 45° view, in squares:
 * the height props stand at, so a label floats over a floor tile's surface
 * as a prop does. Top down it does not show.
 */
export const LABEL_HEIGHT = PROP_HEIGHT

/** How far the grid reaches from the middle, in squares. */
const GRID_REACH = 400

/** How much a selected tile's colour turns toward the selection colour. */
const SELECTED_MIX = 0.55

/** How see-through the preview of tiles about to be drawn is. */
export const GHOST_TILE_OPACITY = 0.6

const UP = new Vector3(0, 1, 0)

/**
 * Grid lines are cut into pieces this many squares long: a line reaching
 * far behind the tilted perspective camera is dropped by some GPUs
 * (SwiftShader drew no grid at all), while short pieces clip cleanly.
 */
const GRID_PIECE = 10

function gridLines(every, color, opacity) {
  const points = []
  for (let i = -GRID_REACH; i <= GRID_REACH; i += every) {
    for (let a = -GRID_REACH; a < GRID_REACH; a += GRID_PIECE) {
      const b = Math.min(GRID_REACH, a + GRID_PIECE)
      points.push(i, 0, a, i, 0, b)
      points.push(a, 0, i, b, 0, i)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  return new LineSegments(
    geometry,
    new LineBasicMaterial({ color, transparent: true, opacity }),
  )
}

/** The box drawn for a placed tile no longer in the library: one square. */
export function createMissingGeometry() {
  const geometry = new BoxGeometry(0.9, 0.3, 0.9)
  geometry.translate(0, 0.15, 0)
  return geometry
}

/**
 * Height shading's strength (Alex, 2027-01-01): top down, a surface at the
 * table is mixed this far towards white, one at wall height not at all, and
 * one above wall height towards black on the same slope. Walls are drawn in
 * darker colours so they stand out, and stairs between a floor and a wall
 * level blend from the floors' light tint to the walls' own colour.
 */
export const HEIGHT_SHADE = 0.2

/** Where height shading makes no change: wall height, in squares. */
export const SHADE_TOP = 2 * SQUARES_PER_INCH

/**
 * How far height shading mixes a surface `height` squares above the table
 * at `strength`: towards white when positive, towards black when negative;
 * the shader's formula, for tests. Below the table counts as the table,
 * and it never passes black or white.
 */
export function heightShadeAmount(height, strength = HEIGHT_SHADE) {
  const amount = strength * (1 - Math.max(0, height) / SHADE_TOP)
  return Math.min(1, Math.max(-1, amount)) + 0
}

/**
 * A display (sRGB) colour, channels 0 to 1, with `amount` added to its HSL
 * lightness (tapered near white and black, `lightnessStep`), hue and
 * saturation kept, as Floors tiles are brightened (`brighten`): the height shader's formula, for tests. An HSL colour's
 * channels are `L + C × (x − ½)` for hue fractions x, with chroma
 * C = S × (1 − |2L − 1|), so scaling `c − L` by the ratio of that factor
 * at the new and old lightness keeps H and S.
 *
 * @param {number[]} rgb
 * @param {number} amount
 * @returns {number[]}
 */
export function shadeLightness(rgb, amount) {
  const l = (Math.max(...rgb) + Math.min(...rgb)) / 2
  const to = lightnessStep(l, amount)
  const ratio =
    (1 - Math.abs(2 * to - 1)) / Math.max(1 - Math.abs(2 * l - 1), 1e-5)
  return rgb.map((c) => to + (c - l) * ratio)
}

/**
 * Whether height shading leaves `tile` out: tiles in the Floors category
 * (`isFloorsTile`; Alex, 2027-01-01).
 *
 * @param {{ category?: string }|null|undefined} tile
 * @returns {boolean}
 */
export function isUnshadedTile(tile) {
  return isFloorsTile(tile)
}

/**
 * Tiles are flat-shaded in their instance colour. With `shade`, a uniform
 * `{ value }` holding the height shading's strength (0 turns it off), each
 * point is shaded by its height above the table (`heightShadeAmount`):
 * just before it is output, the amount is added to the lit colour's HSL
 * lightness, hue and saturation kept (`shadeLightness`; lighter low down,
 * darker above wall height), as Floors tiles are drawn brighter (`brighten`). It works in
 * display (sRGB) values, where the shader's colour is linear, so 20 points
 * is what shows. (A mix towards white, the first version, washed the
 * colours out.)
 *
 * @param {{ value: number } | null} [shade]
 */
export function createTileMaterial(shade = null) {
  const material = new MeshStandardMaterial({
    color: 0xffffff,
    flatShading: true,
  })
  if (shade) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.heightShade = shade
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying float vShadeY;\nvoid main() {')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
  vec4 shadeAt = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    shadeAt = instanceMatrix * shadeAt;
  #endif
  vShadeY = ( modelMatrix * shadeAt ).y;`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          'uniform float heightShade;\nvarying float vShadeY;\nvoid main() {',
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 shadeShown = sRGBTransferOETF( vec4( clamp( outgoingLight, 0.0, 1.0 ), 1.0 ) ).rgb;
float shadeBy = clamp( heightShade * ( 1.0 - max( vShadeY, 0.0 ) / ${SHADE_TOP.toFixed(1)} ), -1.0, 1.0 );
float shadeL = ( max( max( shadeShown.r, shadeShown.g ), shadeShown.b ) + min( min( shadeShown.r, shadeShown.g ), shadeShown.b ) ) * 0.5;
float shadeRoom = shadeBy > 0.0 ? 2.0 * ( 1.0 - shadeL ) : 2.0 * shadeL;
float shadeToL = clamp( shadeL + shadeBy * clamp( shadeRoom, 0.0, 1.0 ), 0.0, 1.0 );
shadeShown = shadeToL + ( shadeShown - shadeL ) * ( 1.0 - abs( 2.0 * shadeToL - 1.0 ) ) / max( 1.0 - abs( 2.0 * shadeL - 1.0 ), 1e-5 );
outgoingLight = sRGBTransferEOTF( vec4( clamp( shadeShown, 0.0, 1.0 ), 1.0 ) ).rgb;
#include <opaque_fragment>`,
        )
    }
    material.customProgramCacheKey = () => 'height-shade'
  }
  return material
}

/**
 * One InstancedMesh per tile kind on `map`, each tile placed on its
 * footprint, turned, scaled from inches to squares and coloured (tinted
 * toward `selectedColor` when its index is in `selection`). A kind whose
 * model `geometryFor` does not have yet is left out; a tile not in the
 * library is drawn with `missingGeometry`.
 *
 * A kind whose tile `isUnshadedTile` is drawn with `plainMaterial` when one
 * is given (a height-shaded `material` leaves Floors out).
 *
 * A kind with painted squares (`tile-paint.mjs`) is drawn in its own copy
 * of its material (`addPaint`, `userData.ownMaterial`), its selected copies
 * in a mesh of their own so the painted colour can be tinted too; `paint:
 * false` (ghost tiles) draws it plain.
 *
 * A kind with water (`tileWater`) adds a second mesh after its own: the
 * water planes, placed the same way, half see-through in the water colour
 * (or in `waterMaterial`, when given). Its geometry, and its material unless
 * `waterMaterial` was given, are its own (`userData.ownGeometry`,
 * `userData.ownMaterial`), for the caller to dispose.
 *
 * @param {{
 *   map: { tiles: object[] },
 *   tiles: object[],
 *   geometryFor: (id: string) => import('three').BufferGeometry|undefined,
 *   material: import('three').Material,
 *   plainMaterial?: import('three').Material,
 *   missingGeometry: import('three').BufferGeometry,
 *   selection?: Set<number>,
 *   selectedColor?: import('three').Color,
 * }} options
 * @returns {InstancedMesh[]}
 */
export function tileMeshes(options) {
  const {
    map,
    tiles,
    geometryFor,
    material,
    plainMaterial = material,
    missingGeometry,
    selection = new Set(),
    selectedColor = null,
    paint = true,
  } = options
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
  // A painted kind draws its selected copies apart, with the painted
  // colour tinted too: the colour is one per material.
  const parts = []
  for (const [id, indexes] of groups) {
    const tile = id === null ? null : lib.get(id)
    const painted = paint && paintedSquares(tile).length > 0
    const chosen =
      painted && selectedColor
        ? indexes.filter((index) => selection.has(index))
        : []
    const rest = indexes.filter((index) => !chosen.includes(index))
    if (rest.length)
      parts.push({ id, tile, indexes: rest, painted, selected: false })
    if (chosen.length)
      parts.push({ id, tile, indexes: chosen, painted, selected: true })
  }
  const meshes = []
  for (const { id, tile, indexes, painted, selected } of parts) {
    const geometry = id === null ? missingGeometry : geometryFor(id)
    if (!geometry) continue
    const base = isUnshadedTile(tile) ? plainMaterial : material
    const mesh = new InstancedMesh(
      geometry,
      painted
        ? addPaint(
            base.clone(),
            tile,
            selected
              ? new Color(paintedColor(tile)).lerp(selectedColor, SELECTED_MIX)
              : paintedColor(tile),
            base,
          )
        : base,
      indexes.length,
    )
    mesh.userData.ownMaterial = painted
    indexes.forEach((index, i) => {
      const placed = map.tiles[index]
      const { w, d } = footprint(tile ?? {}, placed.rotation)
      place.set(placed.x + w / 2, 0, placed.y + d / 2)
      turn.setFromAxisAngle(UP, (-placed.rotation * Math.PI) / 180)
      matrix.compose(place, turn, id === null ? one : inches)
      mesh.setMatrixAt(i, matrix)
      tint.set(drawnColor(tile))
      if (selectedColor && selection.has(index)) {
        tint.lerp(selectedColor, SELECTED_MIX)
      }
      mesh.setColorAt(i, tint)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    meshes.push(mesh)
    const water = tileWater(tile)
    if (water) {
      meshes.push(waterMesh(mesh, tile, water, indexes, geometry, options))
    }
  }
  return meshes
}

/**
 * The water planes of one tile kind: placed like `tiles` (its instances, in
 * the same order), kept inside the kind's model `geometry`, in the water
 * colour, tinted like the tiles when selected. Its geometry is its own
 * (`userData.ownGeometry`), and so is its half see-through material
 * (`createWaterMaterial`, `userData.ownMaterial`) unless `waterMaterial` is
 * given.
 */
function waterMesh(
  tiles,
  tile,
  water,
  indexes,
  geometry,
  { waterMaterial = null, selection = new Set(), selectedColor },
) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const mesh = new InstancedMesh(
    waterGeometry(tile, water.height, geometry.boundingBox),
    waterMaterial ?? createWaterMaterial(),
    indexes.length,
  )
  mesh.userData.ownGeometry = true
  mesh.userData.ownMaterial = !waterMaterial
  const matrix = new Matrix4()
  const tint = new Color()
  indexes.forEach((index, i) => {
    tiles.getMatrixAt(i, matrix)
    mesh.setMatrixAt(i, matrix)
    tint.set(water.color)
    if (selectedColor && selection.has(index)) {
      tint.lerp(selectedColor, SELECTED_MIX)
    }
    mesh.setColorAt(i, tint)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return mesh
}

/**
 * One InstancedMesh per prop kind on `map`, each prop centred on its point
 * with its bottom at `PROP_HEIGHT`, stood by its library `baseRotation`,
 * turned, scaled from inches to squares and by its library `scale`, and
 * coloured (tinted toward `selectedColor`
 * when its index is in `selection`). A kind whose model `geometryFor` does
 * not have yet is left out; a prop not in the library is drawn with
 * `missingGeometry`.
 *
 * @param {{
 *   map: { props?: object[] },
 *   props: object[],
 *   geometryFor: (id: string) => import('three').BufferGeometry|undefined,
 *   material: import('three').Material,
 *   missingGeometry: import('three').BufferGeometry,
 *   selection?: Set<number>,
 *   selectedColor?: import('three').Color,
 * }} options
 * @returns {InstancedMesh[]}
 */
export function propMeshes({
  map,
  props,
  geometryFor,
  material,
  missingGeometry,
  selection = new Set(),
  selectedColor = null,
}) {
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const place = new Vector3()
  const size = new Vector3()
  const tint = new Color()
  const lib = libraryById(props)
  const placedProps = map.props ?? []
  const groups = new Map()
  placedProps.forEach((placed, index) => {
    const key = lib.has(placed.prop) ? placed.prop : null
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(index)
  })
  const meshes = []
  for (const [id, indexes] of groups) {
    const geometry = id === null ? missingGeometry : geometryFor(id)
    if (!geometry) continue
    const prop = id === null ? null : lib.get(id)
    const factor = prop ? (SQUARES_PER_INCH * (prop.scale ?? 100)) / 100 : 1
    size.set(factor, factor, factor)
    // The library prop's base rotation stands the model; the map's turn of
    // each copy applies on top of it.
    if (prop && !geometry.boundingBox) geometry.computeBoundingBox()
    const base = prop
      ? baseMatrix(prop.baseRotation, geometry.boundingBox)
      : null
    const mesh = new InstancedMesh(geometry, material, indexes.length)
    indexes.forEach((index, i) => {
      const placed = placedProps[index]
      place.set(placed.x, PROP_HEIGHT, placed.y)
      turn.setFromAxisAngle(UP, (-(placed.rotation ?? 0) * Math.PI) / 180)
      matrix.compose(place, turn, size)
      if (base) matrix.multiply(base)
      mesh.setMatrixAt(i, matrix)
      tint.set(prop?.colors?.[0] ?? '#8c8c8c')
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

/** Edge lines draw after the tiles, over them (no depth test). */
const EDGE_RENDER_ORDER = 5

/** The previews' edges draw after the preview tiles and their box. */
const GHOST_EDGE_RENDER_ORDER = 11

/**
 * The wall edges (Define Edges) of every placed tile that has them, as one
 * mesh of flat rectangles in `material`, turned and placed with each tile;
 * null when no placed tile has edges. Drawn over the tiles top down.
 *
 * @param {{ map: { tiles: object[] }, tiles: object[], material: import('three').Material }} options
 * @returns {InstancedMesh|null}
 */
export function edgeMesh({ map, tiles, material }) {
  const lib = libraryById(tiles)
  const rects = []
  for (const placed of map.tiles) {
    const tile = lib.get(placed.tile)
    if (!tile || !hasEdges(tile.edges)) continue
    for (const line of edgeLines(tile, tile.edges)) {
      rects.push(
        placeEdgeLine(line, tile, placed.rotation ?? 0, {
          x: placed.x,
          y: placed.y,
        }),
      )
    }
  }
  if (rects.length === 0) return null
  const mesh = new InstancedMesh(
    new PlaneGeometry(1, 1),
    material,
    rects.length,
  )
  const matrix = new Matrix4()
  const flatOnTable = new Quaternion().setFromAxisAngle(
    new Vector3(1, 0, 0),
    -Math.PI / 2,
  )
  const size = new Vector3()
  const place = new Vector3()
  rects.forEach((r, i) => {
    place.set(r.x + r.w / 2, 0, r.z + r.d / 2)
    size.set(r.w, r.d, 1)
    matrix.compose(place, flatOnTable, size)
    mesh.setMatrixAt(i, matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.renderOrder = EDGE_RENDER_ORDER
  mesh.frustumCulled = false
  return mesh
}

/**
 * The entrance circles (Define Edges) of every placed entrance tile, as one
 * mesh of flat discs in `material` at each tile's centre; null when no
 * placed tile is an entrance.
 *
 * @param {{ map: { tiles: object[] }, tiles: object[], material: import('three').Material }} options
 * @returns {InstancedMesh|null}
 */
export function entranceMesh({ map, tiles, material }) {
  const lib = libraryById(tiles)
  const circles = []
  for (const placed of map.tiles) {
    const tile = lib.get(placed.tile)
    const circle = tile && entranceCircle(tile, tile.edges)
    if (!circle) continue
    circles.push(
      placeEntranceCircle(circle, tile, placed.rotation ?? 0, {
        x: placed.x,
        y: placed.y,
      }),
    )
  }
  if (circles.length === 0) return null
  const mesh = new InstancedMesh(
    new CircleGeometry(1, 32),
    material,
    circles.length,
  )
  const matrix = new Matrix4()
  const flatOnTable = new Quaternion().setFromAxisAngle(
    new Vector3(1, 0, 0),
    -Math.PI / 2,
  )
  const size = new Vector3()
  const place = new Vector3()
  circles.forEach((c, i) => {
    place.set(c.x, 0, c.z)
    size.set(c.r, c.r, 1)
    matrix.compose(place, flatOnTable, size)
    mesh.setMatrixAt(i, matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.renderOrder = EDGE_RENDER_ORDER
  mesh.frustumCulled = false
  return mesh
}

/**
 * Everything Define Edges draws for the placed tiles: the edge lines and
 * the entrance circles, as up to two meshes in `material`.
 *
 * @param {{ map: { tiles: object[] }, tiles: object[], material: import('three').Material }} options
 * @returns {InstancedMesh[]}
 */
export function edgeMeshes(options) {
  return [edgeMesh(options), entranceMesh(options)].filter(Boolean)
}

/** Free `mesh`, and its geometry and material when they are its own (tile water). */
function disposeMesh(mesh) {
  if (mesh.userData.ownGeometry) mesh.geometry.dispose()
  if (mesh.userData.ownMaterial) mesh.material.dispose()
  mesh.dispose()
}

/** Remove `list`'s meshes from `scene` and free them, emptying it. */
function dropMeshes(scene, list) {
  for (const mesh of list.splice(0)) {
    scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.dispose()
  }
}

/**
 * The material edge lines are drawn in: flat `color`, over everything;
 * see-through below an `opacity` of 1 (the previews' edges).
 */
export function createEdgeMaterial(color, opacity = 1) {
  return new MeshBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    ...(opacity < 1 ? { transparent: true, opacity } : {}),
  })
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   colors: { line: string, selected: string, ok: string, bad: string, edge?: string },
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   loadPropModel?: (id: string) => Promise<import('three').BufferGeometry>,
 *   onError?: (message: string) => void,
 * }} options - `loadGeometry` loads a tile's model, `loadPropModel` a prop's
 * @returns {object} The view; throws where WebGL is missing
 */
export function createMapView(
  canvas,
  {
    colors,
    loadGeometry = loadTileGeometry,
    loadPropModel = loadPropGeometry,
    onError = () => {},
  },
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  const scene = new Scene()
  // Each scene's sun, turned with the view so the light stays fixed to it.
  const suns = [addTileLights(scene)[1]]

  // Every half-inch square faintly, every 2 inches (an OpenLOCK tile) more.
  const minor = gridLines(1, colors.line, 0.18)
  minor.position.y = -0.02
  const major = gridLines(MAJOR_EVERY, colors.line, 0.45)
  major.position.y = -0.01
  scene.add(minor, major)

  const flat = new OrthographicCamera(-1, 1, 1, -1, -2000, 2000)
  flat.up.set(0, 0, -1)
  const angled = new PerspectiveCamera(30, 1, 1, 10000)
  let scale = START_SCALE
  let centerX = 0
  let centerZ = 0
  let width = 1
  let height = 1
  let tilted = false
  // Quarter turns of the view round its centre, top down and tilted.
  let turn = 0
  // Whether the tiles' wall edges show (top down only).
  let showEdges = false
  const edgeMaterial = createEdgeMaterial(colors.edge ?? colors.ok)
  const edges = []
  // The previews' edges, as see-through as the preview tiles.
  const ghostEdgeMaterial = createEdgeMaterial(
    colors.edge ?? colors.ok,
    GHOST_TILE_OPACITY,
  )
  const ghostEdges = []

  const geometries = new Map()
  const loading = new Set()
  const meshes = []
  const missingGeometry = createMissingGeometry()
  // Height shading, shared by the tile and prop materials: on top down only.
  const shade = { value: 0 }
  const showHeightShade = () => {
    shade.value = tilted ? 0 : HEIGHT_SHADE
  }
  showHeightShade()
  const tileMaterial = createTileMaterial(shade)
  const plainTileMaterial = createTileMaterial()
  let current = {
    map: { tiles: [] },
    tiles: [],
    selection: new Set(),
    props: [],
    propSelection: new Set(),
  }

  // Props: their models (kept apart from tiles', whose ids may match), and
  // their meshes, in their own scene top down and in the tiles' tilted.
  const propGeometries = new Map()
  const propLoading = new Set()
  const propScene = new Scene()
  suns.push(addTileLights(propScene)[1])
  const propMeshList = []
  const propMaterial = createTileMaterial(shade)

  const ghostMaterial = new MeshBasicMaterial({
    color: colors.ok,
    transparent: true,
    // Light enough that the drawing tile's ghost under it reads.
    opacity: 0.15,
    depthTest: false,
    side: DoubleSide,
  })
  const ghost = new Mesh(new PlaneGeometry(1, 1), ghostMaterial)
  ghost.rotation.x = -Math.PI / 2
  ghost.position.y = 5
  ghost.renderOrder = 10
  ghost.visible = false

  // Tiles about to be drawn (the drawing tile under the pointer, or what a
  // fill would add), see-through, under the overlay and over placed tiles.
  // They are drawn in a second pass with the depth cleared, so they always
  // show over the map; a depth-only pass first keeps their hidden faces
  // from showing through.
  const ghostScene = new Scene()
  suns.push(addTileLights(ghostScene)[1])
  ghostScene.add(ghost)
  const ghostDepthMaterial = new MeshBasicMaterial({ colorWrite: false })
  const ghostTileMaterial = new MeshStandardMaterial({
    color: 0xffffff,
    flatShading: true,
    transparent: true,
    opacity: GHOST_TILE_OPACITY,
    depthWrite: false,
    depthFunc: LessEqualDepth,
  })
  const ghostMeshes = []
  let ghostPlaced = []
  // Props about to be placed, drawn like the ghost tiles.
  let ghostPropsPlaced = []

  // Who hears the camera move (labels drawn over the canvas follow it).
  const cameraListeners = new Set()

  /**
   * Draw the map: the tiles (with the props, tilted), then top down the
   * props over them with the depth cleared, and the ghosts last.
   */
  function render(camera, { ghosts = true } = {}) {
    renderer.render(scene, camera)
    renderer.autoClear = false
    if (!tilted && propMeshList.length) {
      renderer.clearDepth()
      renderer.render(propScene, camera)
    }
    if (ghosts && (ghost.visible || ghostMeshes.length)) {
      renderer.clearDepth()
      renderer.render(ghostScene, camera)
    }
    renderer.autoClear = true
  }

  let frame = 0
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      render(tilted ? angled : flat)
    })
  }

  function cameraState() {
    return { centerX, centerZ, scale, width, height, tilted, turn }
  }

  function placeCamera() {
    minor.visible = scale >= MINOR_LINES_FROM
    for (const sun of suns) turnSun(sun, turn)
    if (tilted) {
      const view = tiltedCamera(cameraState())
      angled.fov = view.fov
      angled.aspect = width / height
      angled.near = view.distance / 100
      angled.far = view.distance * 50
      angled.position.set(...view.position)
      angled.up.set(0, 1, 0)
      angled.lookAt(...view.target)
      angled.updateProjectionMatrix()
      // Now, not at the next draw: the listeners below project labels
      // through this camera, and a stale matrix puts them off the canvas.
      angled.updateMatrixWorld()
    } else {
      const halfW = width / 2 / scale
      const halfH = height / 2 / scale
      flat.left = -halfW
      flat.right = halfW
      flat.top = halfH
      flat.bottom = -halfH
      const { up } = flatAxes(turn)
      flat.up.set(up[0], 0, up[1])
      flat.position.set(centerX, 200, centerZ)
      flat.lookAt(centerX, 0, centerZ)
      flat.updateProjectionMatrix()
      flat.updateMatrixWorld()
    }
    draw()
    for (const listener of [...cameraListeners]) listener()
  }

  const projected = new Vector3()
  /**
   * A ground point's canvas CSS pixel, or null behind the tilted camera;
   * tilted, `lift` squares above the ground. (Not `height`: that is the
   * canvas's, which the top-down branch centres with.)
   */
  function groundToScreen(x, z, lift = 0) {
    if (!tilted) return flatToScreen(cameraState(), x, z)
    projected.set(x, lift, z).project(angled)
    if (projected.z > 1) return null
    return {
      left: ((projected.x + 1) / 2) * width,
      top: ((1 - projected.y) / 2) * height,
    }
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

  function ensurePropGeometry(id) {
    if (propGeometries.has(id) || propLoading.has(id)) return
    propLoading.add(id)
    loadPropModel(id)
      .then((geometry) => {
        propGeometries.set(id, geometry)
        rebuildProps()
        rebuildGhostTiles()
      })
      .catch((error) => onError(`Could not load prop ${id}: ${error.message}`))
      .finally(() => propLoading.delete(id))
  }

  function propGeometryFor(id) {
    ensurePropGeometry(id)
    return propGeometries.get(id)
  }

  /** Draw the placed props again from `current`, in the scene for the view. */
  function rebuildProps() {
    for (const mesh of propMeshList.splice(0)) {
      mesh.parent?.remove(mesh)
      mesh.dispose()
    }
    const target = tilted ? scene : propScene
    for (const mesh of propMeshes({
      map: current.map,
      props: current.props,
      geometryFor: propGeometryFor,
      material: propMaterial,
      missingGeometry,
      selection: current.propSelection,
      selectedColor,
    })) {
      propMeshList.push(mesh)
      target.add(mesh)
    }
    draw()
  }

  /** Draw the placed tiles again from `current`. */
  function rebuild() {
    for (const mesh of meshes.splice(0)) {
      scene.remove(mesh)
      disposeMesh(mesh)
    }
    for (const mesh of tileMeshes({
      map: current.map,
      tiles: current.tiles,
      geometryFor: (id) => {
        ensureGeometry(id)
        return geometries.get(id)
      },
      material: tileMaterial,
      plainMaterial: plainTileMaterial,
      missingGeometry,
      selection: current.selection,
      selectedColor,
    })) {
      meshes.push(mesh)
      scene.add(mesh)
    }
    dropMeshes(scene, edges)
    for (const mesh of edgeMeshes({
      map: current.map,
      tiles: current.tiles,
      material: edgeMaterial,
    })) {
      edges.push(mesh)
      scene.add(mesh)
    }
    showEdgeLines()
    rebuildProps()
    rebuildGhostTiles()
  }

  /** Edge lines show when asked for, top down and tilted. */
  function showEdgeLines() {
    for (const mesh of [...edges, ...ghostEdges]) {
      mesh.visible = showEdges
    }
  }

  /** Draw the ghost tiles again from `ghostPlaced`. */
  function rebuildGhostTiles() {
    for (const mesh of ghostMeshes.splice(0)) {
      ghostScene.remove(mesh)
      disposeMesh(mesh)
    }
    dropMeshes(ghostScene, ghostEdges)
    if (ghostPlaced.length && !tilted) {
      // Their edges, over them, when the map's edges show.
      for (const mesh of edgeMeshes({
        map: { tiles: ghostPlaced },
        tiles: current.tiles,
        material: ghostEdgeMaterial,
      })) {
        mesh.renderOrder = GHOST_EDGE_RENDER_ORDER
        ghostEdges.push(mesh)
        ghostScene.add(mesh)
      }
      showEdgeLines()
      // The same tiles twice: depth only, then see-through colour.
      const passes = [
        [ghostDepthMaterial, 8],
        [ghostTileMaterial, 9],
      ]
      for (const [material, order] of passes) {
        for (const mesh of tileMeshes({
          map: { tiles: ghostPlaced },
          tiles: current.tiles,
          geometryFor: (id) => {
            ensureGeometry(id)
            return geometries.get(id)
          },
          material,
          waterMaterial: material,
          paint: false,
          missingGeometry,
        })) {
          mesh.renderOrder = order
          ghostMeshes.push(mesh)
          ghostScene.add(mesh)
        }
      }
    }
    if (ghostPropsPlaced.length && !tilted) {
      const passes = [
        [ghostDepthMaterial, 8],
        [ghostTileMaterial, 9],
      ]
      for (const [material, order] of passes) {
        for (const mesh of propMeshes({
          map: { props: ghostPropsPlaced },
          props: current.props,
          geometryFor: propGeometryFor,
          material,
          missingGeometry,
        })) {
          mesh.renderOrder = order
          ghostMeshes.push(mesh)
          ghostScene.add(mesh)
        }
      }
    }
    draw()
  }

  return {
    /**
     * Show `map` with the `tiles` library; `selection` is a Set of tile
     * indexes. `props` is the props library and `propSelection` a Set of
     * prop indexes.
     */
    setMap(
      map,
      tiles,
      selection = new Set(),
      { props = [], propSelection = new Set() } = {},
    ) {
      current = { map, tiles, selection, props, propSelection }
      rebuild()
    },
    /**
     * Show props about to be placed (`[{ prop, x, y, rotation }]`) at low
     * opacity, or none with an empty list.
     */
    setGhostProps(placed = []) {
      ghostPropsPlaced = placed
      rebuildGhostTiles()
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
    /**
     * Show tiles about to be drawn (`[{ tile, x, y, rotation }]`) at low
     * opacity, or none with an empty list.
     */
    setGhostTiles(placed = []) {
      ghostPlaced = placed
      rebuildGhostTiles()
    },
    /**
     * A box of squares in canvas CSS pixels (`{ left, top, width, height }`),
     * top down, for an outline drawn over the canvas.
     */
    cellRectToScreen(rect) {
      // Turned, the box's corners swap places on screen: take their bounds.
      const a = flatToScreen(cameraState(), rect.x, rect.y)
      const b = flatToScreen(cameraState(), rect.x + rect.w, rect.y + rect.d)
      return {
        left: Math.min(a.left, b.left),
        top: Math.min(a.top, b.top),
        width: Math.abs(b.left - a.left),
        height: Math.abs(b.top - a.top),
      }
    },
    /**
     * A copy of what the view shows now, without grid lines or ghosts, at
     * the canvas's pixel size and transparent where nothing is drawn. The
     * copy is made right after drawing, so the canvas needs no preserved
     * drawing buffer.
     */
    captureCanvas() {
      const shown = [minor.visible, major.visible]
      minor.visible = false
      major.visible = false
      render(tilted ? angled : flat, { ghosts: false })
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d').drawImage(canvas, 0, 0)
      ;[minor.visible, major.visible] = shown
      draw()
      return copy
    },
    /**
     * Where ground point (`x`, 0, `y`) is on the canvas, in CSS pixels, and
     * how many pixels a square is there (`{ left, top, scale }`), top down or
     * tilted; null when it is behind the tilted camera. Tilted, `lift`
     * raises the point that many squares (labels use `LABEL_HEIGHT`); top
     * down it changes nothing.
     */
    pointToScreen(x, y, lift = 0) {
      const at = groundToScreen(x, y, lift)
      if (!at) return null
      if (!tilted) return { ...at, scale }
      // In perspective a square's size depends on where it is: the mean of
      // one square's width along both ground axes, on screen.
      const ax = groundToScreen(x + 1, y, lift)
      const ay = groundToScreen(x, y + 1, lift)
      const size = (b) => (b ? Math.hypot(b.left - at.left, b.top - at.top) : 0)
      return { ...at, scale: (size(ax) + size(ay)) / 2 || scale }
    },
    /** The ground point under a canvas point, in squares, not rounded. */
    screenToPoint(px, py) {
      const point = groundAt(cameraState(), px, py)
      return point && { x: point.x, y: point.z }
    },
    /**
     * Which way map north (−z) points on the canvas at the view centre, as
     * a clockwise angle from screen up in degrees: 90 × the turn top down,
     * the projected direction tilted.
     */
    northAngle() {
      const at = groundToScreen(centerX, centerZ)
      const north = groundToScreen(centerX, centerZ - 1)
      if (!at || !north) return 90 * turn
      return screenAngle(at, north)
    },
    /** Call `listener` whenever the camera moves; returns a remover. */
    onCameraChange(listener) {
      cameraListeners.add(listener)
      return () => cameraListeners.delete(listener)
    },
    /** Whether the view is tilted (45°). */
    get tilted() {
      return tilted
    },
    /** The grid square under a point of the canvas, in CSS pixels. */
    screenToCell(px, py) {
      const point = groundAt(cameraState(), px, py)
      return point && { x: Math.floor(point.x), y: Math.floor(point.z) }
    },
    /** Move the view by a pointer drag of `dx`, `dy` pixels. */
    panBy(dx, dy) {
      // The ground the middle of the canvas would cross, moved by the drag.
      const from = groundAt(cameraState(), width / 2, height / 2)
      const to = groundAt(cameraState(), width / 2 + dx, height / 2 + dy)
      if (!from || !to) return
      centerX -= to.x - from.x
      centerZ -= to.z - from.z
      placeCamera()
    },
    /** Zoom by `factor`, keeping the point under (`px`, `py`) still. */
    zoomAt(px, py, factor) {
      const before = groundAt(cameraState(), px, py)
      scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor))
      const after = groundAt(cameraState(), px, py)
      if (before && after) {
        centerX += before.x - after.x
        centerZ += before.z - after.z
      }
      placeCamera()
    },
    /** Look straight down (false) or down 45° and diagonally, in perspective (true). */
    setTilted(next) {
      tilted = Boolean(next)
      showHeightShade()
      if (tilted) ghost.visible = false
      showEdgeLines()
      rebuildProps()
      rebuildGhostTiles()
      placeCamera()
    },
    /**
     * Turn the view `by` quarter turns round the point in the canvas middle
     * (1: the map turns clockwise on screen), top down or tilted, without
     * panning or zooming. The lights turn with the view, so they stay fixed
     * to it while the map turns.
     */
    turnView(by = 1) {
      turn = (((turn + by) % 4) + 4) % 4
      placeCamera()
    },
    /** Show the tiles' wall edges over them (top down only), or not. */
    setEdges(show) {
      showEdges = Boolean(show)
      showEdgeLines()
      draw()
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
      cameraListeners.clear()
      for (const mesh of meshes) disposeMesh(mesh)
      for (const mesh of propMeshList) mesh.dispose()
      for (const mesh of ghostMeshes) disposeMesh(mesh)
      for (const geometry of propGeometries.values()) geometry.dispose()
      propMaterial.dispose()
      ghostTileMaterial.dispose()
      ghostDepthMaterial.dispose()
      for (const geometry of geometries.values()) geometry.dispose()
      missingGeometry.dispose()
      tileMaterial.dispose()
      plainTileMaterial.dispose()
      ghostMaterial.dispose()
      dropMeshes(scene, edges)
      dropMeshes(ghostScene, ghostEdges)
      edgeMaterial.dispose()
      ghostEdgeMaterial.dispose()
      renderer.dispose()
    },
  }
}
