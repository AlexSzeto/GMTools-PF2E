/**
 * Define Edges / Multicolor: a library tile top down on a grid one square bigger than it
 * all round, drawn as the top-down map draws it, with the grid over it and
 * an unlabeled checkbox in each outside square next to an edge. A ticked
 * box is a wall edge (tile-edges.mjs), shown at once as a line in the
 * theme's primary colour. **Entrance** below the grid marks the tile as an
 * entrance: a circle in its middle, and edges that join nothing. Dragging
 * over the tile paints its squares in the extra colour (`tile-paint.mjs`).
 * **Orbit View** switches to the tile's Orbit View.
 */
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  Caption,
  HorizontalLayout,
  Label,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { opaque } from './map-canvas.mjs'
import { SQUARES_PER_INCH } from './map-model.mjs'
import {
  createTileMaterial,
  HEIGHT_SHADE,
  isUnshadedTile,
} from './map-view.mjs'
import { ARROW_OPACITY, orientationArrow } from './orientation-arrow.mjs'
import {
  edgeLines,
  edgeSlots,
  emptyEdges,
  entranceCircle,
  hasEdge,
  hasEdgeMarks,
  normalizeEdges,
  setEntrance,
  toggleEdge,
} from './tile-edges.mjs'
import { addTileLights } from './tile-lighting.mjs'
import { ColorField, drawnColor } from './color-palette.mjs'
import { loadFilamentPalette } from './palette-api.mjs'
import { loadTileGeometry } from './tile-thumbs.mjs'
import {
  createWaterMaterial,
  DEFAULT_WATER_COLOR,
  tileWater,
  waterGeometry,
} from './tile-water.mjs'
import {
  addPaint,
  isPainted,
  paintedColor,
  paintedSquares,
  paintSquare,
  withMulticolor,
} from './tile-paint.mjs'
import { saveTileInfo } from './tiles-api.mjs'

/** The most and fewest pixels a square takes in the modal. */
const MAX_SQUARE_PX = 64
const MIN_SQUARE_PX = 24

/** The room the grid has before it scrolls, in pixels. */
const GRID_ROOM_PX = 560

/** Pixels per square for a tile's grid. */
export function squarePx(tile) {
  const squares = Math.max(tile.width, tile.depth) + 2
  return Math.max(
    MIN_SQUARE_PX,
    Math.min(MAX_SQUARE_PX, Math.floor(GRID_ROOM_PX / squares)),
  )
}

/**
 * Draw `geometry` top down on `canvas`, as the top-down map draws a tile:
 * its colour, the tiles' light, an orthographic camera looking straight
 * down with north up, `columns` × `rows` squares across the canvas and the
 * tile in the middle. With `shaded` it is height shaded as the map's tiles
 * are (`createTileMaterial`). `tile`, when given, adds its water plane
 * (`tile-water.mjs`) or its painted squares (`tile-paint.mjs`), if it has
 * them. Throws where WebGL is missing.
 *
 * The view stays open for live changes: `draw(tile)` draws it again with
 * that tile's water and painted squares (Define Edges / Multicolor paints
 * as the pointer drags), and `dispose()` frees the renderer, the materials
 * and `geometry`.
 *
 * @returns {{ draw: (tile: object|null) => void, dispose: () => void }}
 */
export function drawTileTopDown(
  canvas,
  geometry,
  color,
  columns,
  rows,
  shaded = false,
  tile = null,
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  const shade = shaded ? { value: HEIGHT_SHADE } : null
  const scene = new Scene()
  const mesh = new Mesh(geometry)
  const water = new Mesh()
  let material = null
  const camera = new OrthographicCamera(
    -columns / 2,
    columns / 2,
    rows / 2,
    -rows / 2,
    -2000,
    2000,
  )

  function clearWater() {
    water.geometry.dispose()
    water.material.dispose()
  }

  function draw(shown) {
    material?.dispose()
    material = createTileMaterial(shade)
    material.color.set(color)
    addPaint(material, shown, paintedColor(shown))
    mesh.material = material
    clearWater()
    const wet = tileWater(shown)
    if (wet) {
      geometry.computeBoundingBox()
      water.geometry = waterGeometry(shown, wet.height, geometry.boundingBox)
      water.material = createWaterMaterial(wet.color)
    }
    water.visible = Boolean(wet)
    renderer.render(scene, camera)
  }

  function dispose() {
    material?.dispose()
    clearWater()
    geometry.dispose()
    renderer.dispose()
  }

  try {
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(window.devicePixelRatio || 1)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    addTileLights(scene)
    mesh.scale.set(SQUARES_PER_INCH, SQUARES_PER_INCH, SQUARES_PER_INCH)
    water.scale.copy(mesh.scale)
    scene.add(mesh, water)
    camera.up.set(0, 0, -1)
    camera.position.set(0, 200, 0)
    camera.lookAt(new Vector3(0, 0, 0))
    camera.updateProjectionMatrix()
    draw(tile)
  } catch (error) {
    dispose()
    throw error
  }
  return { draw, dispose }
}

function gridClass(theme) {
  return css`
    position: relative;
    margin: 0 auto;
    border-radius: ${theme.border.radius.small};
    background: ${theme.colors.background.secondary};
    & > canvas,
    & > svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    & > svg {
      pointer-events: none;
      /* the orientation arrow runs half a square past the grid */
      overflow: visible;
    }
    & > [data-edge-slot] {
      position: absolute;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    & > [data-paint-area] {
      position: absolute;
      cursor: crosshair;
      touch-action: none;
    }
    & > [data-paint-area][data-disabled] {
      cursor: not-allowed;
    }
  `
}

function scrollClass() {
  return css`
    max-height: 62vh;
    overflow: auto;
  `
}

/**
 * @param {{
 *   tile: object|null,
 *   onClose: () => void,
 *   onSaved?: (info: object) => void,
 *   onOrbit?: () => void,
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   saveInfo?: (id: string, info: object) => Promise<object>,
 *   drawTile?: typeof drawTileTopDown,
 *   loadPalette?: typeof loadFilamentPalette,
 * }} props - `tile` is the library tile whose edges are set (null when
 *   closed); `onSaved` hears the stored info. `onOrbit`, when given, adds
 *   an **Orbit View** action that switches to the tile's Orbit View (after
 *   asking, when there are unsaved changes). `loadGeometry`, `saveInfo`,
 *   `drawTile` and `loadPalette` are stand-ins in tests. The tile is drawn
 *   in its map colour (`drawnColor`) and height shaded as the map shades it
 *   (not a Floors tile).
 *
 * Multicolor (Alex, 2027-01-02): dragging over the tile paints its squares
 * (a drag that starts on a painted square clears instead), shown at once in
 * the **Painted Color**, the extra colour (`colors[1]`, the slot water's
 * colour uses); **Remove Multicolor** clears every painted square. All of
 * it is disabled while the tile's water is on.
 */
export function TileEdgesModal({
  tile,
  onClose,
  onSaved = () => {},
  onOrbit = null,
  loadGeometry = loadTileGeometry,
  saveInfo = saveTileInfo,
  drawTile = drawTileTopDown,
  loadPalette = loadFilamentPalette,
}) {
  const canvas = useRef(null)
  const view = useRef(null)
  // The tile as shown now, for a picture that finishes loading after a change.
  const latest = useRef(null)
  // The drag painting or clearing squares: { paint: boolean } or null.
  const stroke = useRef(null)
  const [edges, setEdges] = useState(() =>
    tile ? normalizeEdges(tile.edges, tile) : emptyEdges(),
  )
  const [painted, setPainted] = useState(() => paintedSquares(tile))
  const [color, setColor] = useState(() => tile?.colors?.[1] ?? '')
  const [palette, setPalette] = useState({ colors: [], error: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const theme = currentTheme.value

  useEffect(() => {
    if (!tile) return undefined
    let live = true
    loadPalette()
      .then(({ colors }) => live && setPalette({ colors, error: '' }))
      .catch(
        (e) =>
          live &&
          setPalette({
            colors: [],
            error: `Could not load the filament palette: ${e.message}`,
          }),
      )
    return () => {
      live = false
    }
  }, [tile?.id])

  useEffect(() => {
    if (!tile) return undefined
    setEdges(normalizeEdges(tile.edges, tile))
    setPainted(paintedSquares(tile))
    setColor(tile.colors?.[1] ?? '')
    setError('')
    let live = true
    loadGeometry(tile.id)
      .then((geometry) => {
        if (!live || !canvas.current) return geometry.dispose()
        try {
          view.current = drawTile(
            canvas.current,
            geometry,
            drawnColor(tile),
            tile.width + 2,
            tile.depth + 2,
            !isUnshadedTile(tile),
            latest.current ?? tile,
          )
        } catch (e) {
          log('map-editor', 'warn', `No edge view: ${e.message}`)
          setError(`The tile picture needs WebGL: ${e.message}`)
        }
      })
      .catch((e) => live && setError(`Could not load the tile: ${e.message}`))
    return () => {
      live = false
      view.current?.dispose?.()
      view.current = null
    }
  }, [tile?.id])

  // The painted squares and their colour as set so far, on the picture.
  useEffect(() => {
    if (tile) view.current?.draw?.(withMulticolor(tile, painted, color))
  }, [painted, color])

  if (!tile) return null
  latest.current = withMulticolor(tile, painted, color)
  const watery = Boolean(tile.water?.enabled)
  const px = squarePx(tile)
  const columns = tile.width + 2
  const rows = tile.depth + 2
  const line = opaque(theme.colors.text.secondary)
  const primary = opaque(theme.colors.primary.background)

  async function save() {
    setSaving(true)
    setError('')
    try {
      const { id, ...info } = withMulticolor(tile, painted, color)
      const next = { ...info, edges: normalizeEdges(edges, tile) }
      if (!hasEdgeMarks(next.edges)) delete next.edges
      const stored = await saveInfo(id, next)
      onSaved(stored)
      onClose()
    } catch (e) {
      setError(`Could not save the edges: ${e.message}`)
    } finally {
      setSaving(false)
    }
  }

  /** Switch to Orbit View, once unsaved changes may be dropped. */
  async function orbit() {
    const unsaved =
      JSON.stringify(normalizeEdges(edges, tile)) !==
        JSON.stringify(normalizeEdges(tile.edges, tile)) ||
      JSON.stringify(painted) !== JSON.stringify(paintedSquares(tile)) ||
      color !== (tile.colors?.[1] ?? '')
    if (unsaved) {
      const choice = await showDialog(
        'The edge changes are not saved. Switch to Orbit View and drop them?',
        'Unsaved Edges',
        ['Discard', 'Cancel'],
      )
      if (choice !== 'Discard') return
    }
    onOrbit()
  }

  /** The tile square under a pointer event over the paint area, or null. */
  function squareAt(e) {
    const box = e.currentTarget.getBoundingClientRect()
    const x = Math.floor(((e.clientX - box.left) / box.width) * tile.width)
    const y = Math.floor(((e.clientY - box.top) / box.height) * tile.depth)
    if (x < 0 || y < 0 || x >= tile.width || y >= tile.depth) return null
    return [x, y]
  }
  function paintAt(square) {
    if (!square || !stroke.current) return
    setPainted((current) => paintSquare(current, square, stroke.current.paint))
  }
  function onPaintDown(e) {
    if (watery || saving) return
    const square = squareAt(e)
    if (!square) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    stroke.current = { paint: !isPainted(painted, square) }
    paintAt(square)
  }

  const circle = entranceCircle(tile, edges)
  const gridLines = [
    ...Array.from({ length: columns + 1 }, (_, i) => [i, 0, i, rows]),
    ...Array.from({ length: rows + 1 }, (_, i) => [0, i, columns, i]),
  ]
  const sideName = (side) => `${side} edge`
  // Out of the tile's +x side, under the right-hand checkboxes.
  const arrow = orientationArrow({
    maxX: tile.width + 1,
    centerZ: 1 + tile.depth / 2,
  })

  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title=${`Define Edges / Multicolor: ${tile.name}`}
    size="medium"
  >
    <${VerticalLayout} gap="medium" data-tile-edges>
      <div class=${scrollClass()}>
        <div
          class=${gridClass(theme)}
          style=${{ width: `${columns * px}px`, height: `${rows * px}px` }}
          data-edge-grid
        >
          <canvas ref=${canvas} aria-label=${`${tile.name}, top down`}></canvas>
          <svg
            viewBox=${`0 0 ${columns} ${rows}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            ${gridLines.map(
              ([x1, y1, x2, y2]) =>
                html`<line
                  x1=${x1}
                  y1=${y1}
                  x2=${x2}
                  y2=${y2}
                  stroke=${line}
                  stroke-opacity="0.45"
                  stroke-width="1"
                  vector-effect="non-scaling-stroke"
                />`,
            )}
            ${edgeLines(tile, edges).map(
              (r) =>
                html`<rect
                  data-edge-line
                  x=${r.x + 1}
                  y=${r.z + 1}
                  width=${r.w}
                  height=${r.d}
                  fill=${primary}
                />`,
            )}
            ${
              circle &&
              html`<circle
                data-entrance-circle
                cx=${circle.x + 1}
                cy=${circle.z + 1}
                r=${circle.r}
                fill=${primary}
              />`
            }
            <g data-orientation-arrow>
              ${arrow.map(
                ([x1, y1, x2, y2]) =>
                  html`<line
                    x1=${x1}
                    y1=${y1}
                    x2=${x2}
                    y2=${y2}
                    stroke=${primary}
                    stroke-opacity=${ARROW_OPACITY}
                    stroke-width=${theme.border.width}
                    stroke-linecap="round"
                    vector-effect="non-scaling-stroke"
                  />`,
              )}
            </g>
          </svg>
          <div
            data-paint-area
            data-disabled=${watery ? '' : undefined}
            aria-label=${`${tile.name}, squares to paint`}
            style=${{
              left: `${px}px`,
              top: `${px}px`,
              width: `${tile.width * px}px`,
              height: `${tile.depth * px}px`,
            }}
            onPointerDown=${onPaintDown}
            onPointerMove=${(e) => paintAt(squareAt(e))}
            onPointerUp=${() => (stroke.current = null)}
            onPointerCancel=${() => (stroke.current = null)}
          ></div>
          ${edgeSlots(tile).map(
            (slot) =>
              html`<div
                key=${`${slot.side}-${slot.index}`}
                data-edge-slot=${`${slot.side}-${slot.index}`}
                style=${{
                  left: `${slot.column * px}px`,
                  top: `${slot.row * px}px`,
                  width: `${px}px`,
                  height: `${px}px`,
                }}
              >
                <${Checkbox}
                  size="small"
                  checked=${hasEdge(edges, slot.side, slot.index)}
                  aria-label=${`${sideName(slot.side)}, square ${slot.index + 1}`}
                  onChange=${() =>
                    setEdges((current) =>
                      toggleEdge(current, slot.side, slot.index),
                    )}
                />
              </div>`,
          )}
        </div>
      </div>
      <${Checkbox}
        label="Entrance"
        size="small"
        checked=${edges.entrance === true}
        onChange=${() =>
          setEdges((current) => setEntrance(current, !current.entrance))}
        data-entrance
      />
      <${Caption} style=${{ margin: 0 }}
        >tick the squares a wall runs through; lines that meet join up, but not
        on an entrance<//
      >
      <${HorizontalLayout} gap="small" alignItems="center" data-multicolor>
        <${Label}>Painted Color<//>
        <${ColorField}
          value=${color || DEFAULT_WATER_COLOR}
          colors=${palette.colors}
          error=${palette.error}
          disabled=${watery || saving}
          label="painted colour"
          onChange=${(hex) => setColor(hex.toLowerCase())}
        />
        <${Button}
          size="small"
          icon="x"
          disabled=${watery || saving || painted.length === 0}
          onClick=${() => setPainted([])}
          data-remove-multicolor
          >Remove Multicolor<//
        >
      <//>
      <${Caption} style=${{ margin: 0 }} data-multicolor-hint
        >${
          watery
            ? 'water is on · turn it off in Orbit View / Define Water to paint squares'
            : 'drag over the tile to paint squares in the painted color; a drag from a painted square clears'
        }<//
      >
      <${ErrorPanel} error=${error} />
      <${HorizontalLayout}
        gap="small"
        justifyContent="flex-end"
        style=${MODAL_ACTIONS_STYLE}
      >
        ${
          onOrbit &&
          html`<${Button}
            size="small"
            icon="eye"
            onClick=${orbit}
            disabled=${saving}
            data-switch-orbit
            >Orbit View<//
          >`
        }
        <${Button}
          size="small"
          color="primary"
          icon="save"
          disabled=${saving}
          onClick=${save}
          data-save-edges
          >Save<//
        >
        <${Button} size="small" onClick=${onClose} disabled=${saving}>Cancel<//>
      <//>
    <//>
  <//>`
}
