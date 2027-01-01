/**
 * Reading an OpenLOCK tile's file name: `A-TRP-HeavyWall-v3.5.stl` is piece
 * code A, set TRP, shape Heavy Wall, version 3.5. The file name stays the
 * tile's id; the display name, category and the rest are only guesses the GM
 * corrects in the import table.
 */

/** Tile categories, by OpenLOCK shape. */
export const TILE_CATEGORIES = [
  'Floors',
  'Walls',
  'Doors',
  'Corners',
  'Stairs',
  'Columns',
  'Other',
]

// The first category with a matching word wins, so a door in a wall is a
// door and a cavern staircase is stairs. Words of four letters or more also
// match longer words that start with them (stair → stairs).
const CATEGORY_WORDS = [
  ['Doors', ['door', 'gate', 'arch', 'window', 'portcullis']],
  ['Stairs', ['stair', 'step', 'ladder']],
  ['Corners', ['corner', 'cnr']],
  ['Columns', ['column', 'col', 'pillar']],
  ['Walls', ['wall', 'bar']],
  [
    'Floors',
    ['floor', 'tile', 'tiles', 'cavern', 'water', 'mine', 'quarry', 'ground'],
  ],
]

const VERSION = /^v\.?(\d+(?:\.\d+)*)$/i
const PIECE_CODE = /^[A-Za-z]{1,3}$/
const SET_CODE = /^[A-Z]{2,4}$/

/** `HeavyWall` → `Heavy Wall`. */
function splitWords(token) {
  return token
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
}

/** The file name without its folder and extension. */
export function fileStem(fileName) {
  const base = String(fileName).split(/[\\/]/).pop()
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(0, dot) : base
}

/** The id a file name gives a tile: its stem as a slug. */
export function tileIdFor(fileName) {
  return fileStem(fileName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * The category a tile's words suggest.
 * @param {string} text - Shape and piece code, in any case
 * @returns {string} One of TILE_CATEGORIES
 */
export function categoryFor(text) {
  const words = splitWords(String(text))
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
  for (const [category, keys] of CATEGORY_WORDS) {
    const hit = words.some((word) =>
      keys.some((key) =>
        key.length >= 4 ? word.startsWith(key) : word === key,
      ),
    )
    if (hit) return category
  }
  return 'Other'
}

/**
 * What a tile's file name says about it.
 *
 * @param {string} fileName - e.g. `A-TRP-HeavyWall-v3.5.stl`
 * @returns {{ id: string, sourceName: string, name: string, code: string, set: string, shape: string, version: string, category: string, recognized: boolean }}
 *   `recognized` is false when the name does not follow the
 *   `<code>-<set>-<Shape>` pattern; the shape is then the whole stem.
 */
export function parseTileFileName(fileName) {
  const sourceName = String(fileName).split(/[\\/]/).pop()
  const stem = fileStem(sourceName)
  const tokens = stem
    .split('-')
    .map((token) => token.trim())
    .filter(Boolean)

  let version = ''
  if (tokens.length > 1 && VERSION.test(tokens[tokens.length - 1])) {
    version = tokens.pop().match(VERSION)[1]
  }
  let code = ''
  if (tokens.length > 1 && PIECE_CODE.test(tokens[0])) code = tokens.shift()
  let set = ''
  const setAt = tokens.findIndex((token) => SET_CODE.test(token))
  if (setAt >= 0 && tokens.length > 1) set = tokens.splice(setAt, 1)[0]

  const recognized = Boolean(code) && tokens.length > 0
  const shape = recognized
    ? tokens.map(splitWords).join(' ').replace(/\s+/g, ' ').trim()
    : splitWords(stem.replace(/[-_]+/g, ' ')).replace(/\s+/g, ' ').trim()
  return {
    id: tileIdFor(sourceName),
    sourceName,
    name: code && recognized ? `${shape} ${code}` : shape,
    code: recognized ? code : '',
    set: recognized ? set : '',
    shape,
    version,
    category: categoryFor(`${code} ${shape}`),
    recognized,
  }
}
