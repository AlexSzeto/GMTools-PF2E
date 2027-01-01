/**
 * Define Edges: a library tile top down on a grid one square bigger than it
 * all round, drawn as the top-down map draws it, with the grid over it and
 * an unlabeled checkbox in each outside square next to an edge. A ticked
 * box is a wall edge (tile-edges.mjs), shown at once as a line in the
 * theme's primary colour. **Entrance** below the grid marks the tile as an
 * entrance: a circle in its middle, and edges that join nothing. **Orbit
 * View** switches to the tile's Orbit View.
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
import { loadTileGeometry } from './tile-thumbs.mjs'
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
 * are (`createTileMaterial`). Throws where WebGL is missing.
 */
export function drawTileTopDown(
  canvas,
  geometry,
  color,
  columns,
  rows,
  shaded = false,
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  const material = createTileMaterial(shaded ? { value: HEIGHT_SHADE } : null)
  material.color.set(color)
  try {
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(window.devicePixelRatio || 1)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    const scene = new Scene()
    addTileLights(scene)
    const mesh = new Mesh(geometry, material)
    mesh.scale.set(SQUARES_PER_INCH, SQUARES_PER_INCH, SQUARES_PER_INCH)
    scene.add(mesh)
    const camera = new OrthographicCamera(
      -columns / 2,
      columns / 2,
      rows / 2,
      -rows / 2,
      -2000,
      2000,
    )
    camera.up.set(0, 0, -1)
    camera.position.set(0, 200, 0)
    camera.lookAt(new Vector3(0, 0, 0))
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  } finally {
    material.dispose()
    geometry.dispose()
    renderer.dispose()
  }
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
 *   heightShade?: boolean,
 *   onHeightShade?: (on: boolean) => void,
 * }} props - `tile` is the library tile whose edges are set (null when
 *   closed); `onSaved` hears the stored info. `onOrbit`, when given, adds
 *   an **Orbit View** action that switches to the tile's Orbit View (after
 *   asking, when there are unsaved changes). `loadGeometry`, `saveInfo`
 *   and `drawTile` are stand-ins in tests. `heightShade` draws the tile
 *   height shaded, as the map does (not a Floors tile); **H** in the modal
 *   asks `onHeightShade` to turn it over, the map's temporary toggle.
 */
export function TileEdgesModal({
  tile,
  onClose,
  onSaved = () => {},
  onOrbit = null,
  loadGeometry = loadTileGeometry,
  saveInfo = saveTileInfo,
  drawTile = drawTileTopDown,
  heightShade = true,
  onHeightShade = () => {},
}) {
  const canvas = useRef(null)
  const [edges, setEdges] = useState(() =>
    tile ? normalizeEdges(tile.edges, tile) : emptyEdges(),
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const theme = currentTheme.value

  useEffect(() => {
    if (!tile) return undefined
    setEdges(normalizeEdges(tile.edges, tile))
    setError('')
    let live = true
    loadGeometry(tile.id)
      .then((geometry) => {
        if (!live || !canvas.current) return geometry.dispose()
        try {
          drawTile(
            canvas.current,
            geometry,
            tile.colors?.[0] ?? '#8c8c8c',
            tile.width + 2,
            tile.depth + 2,
            heightShade && !isUnshadedTile(tile),
          )
        } catch (e) {
          log('map-editor', 'warn', `No edge view: ${e.message}`)
          setError(`The tile picture needs WebGL: ${e.message}`)
        }
      })
      .catch((e) => live && setError(`Could not load the tile: ${e.message}`))
    return () => {
      live = false
    }
  }, [tile?.id, heightShade])

  // H turns height shading over while the modal is open, wherever the focus
  // is (it stays on the page when the modal opens), but not typed in a field.
  useEffect(() => {
    if (!tile) return undefined
    const onKey = (e) => {
      const typing =
        e.target?.isContentEditable ||
        /^(text|search|number|textarea)$/.test(e.target?.type ?? '')
      if (e.key?.toLowerCase() !== 'h' || e.ctrlKey || e.altKey || typing) {
        return
      }
      e.preventDefault()
      onHeightShade(!heightShade)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tile?.id, heightShade, onHeightShade])

  if (!tile) return null
  const px = squarePx(tile)
  const columns = tile.width + 2
  const rows = tile.depth + 2
  const line = opaque(theme.colors.text.secondary)
  const primary = opaque(theme.colors.primary.background)

  async function save() {
    setSaving(true)
    setError('')
    try {
      const { id, ...info } = tile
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
      JSON.stringify(normalizeEdges(tile.edges, tile))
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
    title=${`Define Edges: ${tile.name}`}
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
