/**
 * Painted squares (Alex, 2027-01-02): the second way a tile is drawn in two
 * colours, for multi-filament prints. Squares of the unturned tile, painted
 * in Define Edges / Multicolor, are stored as `painted: [[x, y], …]`; every
 * surface whose model-space x and z fall inside a painted square (the
 * square's column, at any height) is drawn in the extra colour
 * (`colors[1]`) instead of the tile colour. Water and painted squares never
 * coexist: while water is on, no square is painted.
 *
 * The square is worked out per pixel in the tile material's shader
 * (`addPaint`), so the boundaries are exact without cutting the model's
 * triangles at the grid lines.
 */
import {
  Color,
  DataTexture,
  NearestFilter,
  RedFormat,
  UnsignedByteType,
} from 'three'
import { brighten, isFloorsTile } from './color-palette.mjs'
import { SQUARES_PER_INCH } from './map-model.mjs'
import { DEFAULT_WATER_COLOR } from './tile-water.mjs'

/**
 * How far, in model inches, a point is moved into the solid behind its face
 * before its square is worked out, so a face lying on a grid line takes the
 * colour of the square it belongs to.
 */
export const PAINT_NUDGE = 0.005

/** `[x, y]` as a key. */
const keyOf = ([x, y]) => `${x},${y}`

/**
 * The tile's painted squares inside its footprint, without repeats, by row
 * then column; none while its water is on.
 *
 * @param {{ width?: number, depth?: number, painted?: number[][], water?: { enabled?: boolean } }|null|undefined} tile
 * @returns {number[][]}
 */
export function paintedSquares(tile) {
  if (!tile || tile.water?.enabled || !Array.isArray(tile.painted)) return []
  const seen = new Map()
  for (const square of tile.painted) {
    if (!Array.isArray(square)) continue
    const [x, y] = square
    if (!Number.isInteger(x) || !Number.isInteger(y)) continue
    if (x < 0 || y < 0 || x >= tile.width || y >= tile.depth) continue
    seen.set(keyOf(square), [x, y])
  }
  return [...seen.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0])
}

/** Whether `square` is among `squares`. */
export function isPainted(squares, [x, y]) {
  return squares.some(([sx, sy]) => sx === x && sy === y)
}

/**
 * `squares` with `square` painted (`paint`) or cleared, in row then column
 * order; the same array when nothing changes.
 *
 * @param {number[][]} squares
 * @param {number[]} square
 * @param {boolean} paint
 * @returns {number[][]}
 */
export function paintSquare(squares, square, paint) {
  if (isPainted(squares, square) === paint) return squares
  const next = paint
    ? [...squares, [square[0], square[1]]]
    : squares.filter(([x, y]) => x !== square[0] || y !== square[1])
  return next.sort((a, b) => a[1] - b[1] || a[0] - b[0])
}

/**
 * The tile's info with `squares` painted in `color` (the extra colour, ''
 * for none): `painted` left out when there are none, and the extra colour
 * kept only when one is set.
 *
 * @param {object} tile
 * @param {number[][]} squares
 * @param {string} color
 * @returns {object}
 */
export function withMulticolor(tile, squares, color) {
  const next = { ...tile }
  if (squares.length) next.painted = squares.map(([x, y]) => [x, y])
  else delete next.painted
  const base = tile.colors?.[0] ?? '#8c8c8c'
  next.colors = color ? [base, color] : [base]
  return next
}

/**
 * The colour painted squares are drawn in: the extra colour, or the default
 * water blue when there is none, brightened on a Floors tile as its tile
 * colour is (`drawnColor`).
 *
 * @param {object} tile
 * @returns {string}
 */
export function paintedColor(tile) {
  const color = tile?.colors?.[1] || DEFAULT_WATER_COLOR
  return isFloorsTile(tile) ? brighten(color) || color : color
}

/**
 * One byte per square of the footprint, row by row from the top (255 for a
 * painted square), as a texture the shader reads; null with none painted.
 *
 * @param {object} tile
 * @returns {DataTexture|null}
 */
export function paintMask(tile) {
  const squares = paintedSquares(tile)
  if (!squares.length) return null
  const data = new Uint8Array(tile.width * tile.depth)
  for (const [x, y] of squares) data[y * tile.width + x] = 255
  const texture = new DataTexture(
    data,
    tile.width,
    tile.depth,
    RedFormat,
    UnsignedByteType,
  )
  texture.magFilter = NearestFilter
  texture.minFilter = NearestFilter
  // Rows are one byte per square, not padded to 4.
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

/** The shader lines `addPaint` adds, for the tests to read. */
export const PAINT_VERTEX = `vPaintLocal = transformed;`
export const PAINT_FRAGMENT = `{
  vec3 paintNormal = cross( dFdx( vPaintLocal ), dFdy( vPaintLocal ) );
  vec3 paintAt = vPaintLocal;
  if ( length( paintNormal ) > 0.0 ) paintAt -= normalize( paintNormal ) * ${PAINT_NUDGE.toFixed(4)};
  vec2 paintSquare = floor( paintAt.xz * ${SQUARES_PER_INCH.toFixed(1)} + paintSize * 0.5 );
  if ( all( greaterThanEqual( paintSquare, vec2( 0.0 ) ) ) && all( lessThan( paintSquare, paintSize ) ) ) {
    if ( texture2D( paintMask, ( paintSquare + 0.5 ) / paintSize ).r > 0.5 ) diffuseColor.rgb = paintColor;
  }
}`

/**
 * Make `material` draw `tile`'s painted squares in `color` (a display
 * colour, as a hex string): the point's model-space x and z (before any
 * placement or instance matrix), moved `PAINT_NUDGE` into the solid behind
 * its face, pick a square of the footprint, and a painted one replaces the
 * colour before lighting, so height shading and the light work on it as on
 * the tile colour. `from` is the material whose shader changes come first
 * (height shading), when `material` is a copy of it; its own are used
 * otherwise. The mask texture is freed with the material. A tile with no
 * painted squares leaves `material` as it is.
 *
 * @template {import('three').Material} M
 * @param {M} material
 * @param {object} tile
 * @param {string} color
 * @param {import('three').Material} [from]
 * @returns {M}
 */
export function addPaint(material, tile, color, from = material) {
  const mask = paintMask(tile)
  if (!mask) return material
  const before = from.onBeforeCompile
  const beforeKey = from.customProgramCacheKey.call(from)
  const uniforms = {
    paintMask: { value: mask },
    paintSize: { value: [tile.width, tile.depth] },
    paintColor: { value: new Color(color) },
  }
  material.onBeforeCompile = (shader, renderer) => {
    before.call(from, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vPaintLocal;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${PAINT_VERTEX}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform sampler2D paintMask;\nuniform vec2 paintSize;\nuniform vec3 paintColor;\nvarying vec3 vPaintLocal;\nvoid main() {',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${PAINT_FRAGMENT}`,
      )
  }
  material.customProgramCacheKey = () => `${beforeKey}|paint`
  material.userData.paint = uniforms
  material.addEventListener('dispose', () => mask.dispose())
  material.needsUpdate = true
  return material
}
