/**
 * The Orbit View of a library tile: its model in its colour and the tiles'
 * light, which a drag turns around (orbits) and the wheel zooms. **Define
 * Edges** switches to a tile's Define Edges modal, **Edit Properties** to a
 * prop's Edit Properties modal.
 *
 * A tile's Orbit View is also where its water is set (Orbit View / Define
 * Water, Alex 2027-01-01): a **Water** checkbox, the water's height from the
 * model's base to its top, and its colour (the tile's extra colour), shown on
 * the model as they change and stored with **Save**.
 */
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { Button } from '../../custom-ui/io/button.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Slider } from '../../custom-ui/io/slider.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  Caption,
  HorizontalLayout,
  Label,
} from '../../custom-ui/themed-base.mjs'
import { ColorField, drawnColor } from './color-palette.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { opaque } from './map-canvas.mjs'
import { SQUARES_PER_INCH } from './map-model.mjs'
import {
  ARROW_OPACITY,
  arrowRibbon,
  orientationArrow,
} from './orientation-arrow.mjs'
import { baseMatrix } from './prop-orientation.mjs'
import { addTileLights } from './tile-lighting.mjs'
import { loadFilamentPalette } from './palette-api.mjs'
import { loadTileGeometry } from './tile-thumbs.mjs'
import { saveTileInfo } from './tiles-api.mjs'
import {
  createWaterMaterial,
  DEFAULT_WATER_COLOR,
  tileWater,
  waterGeometry,
} from './tile-water.mjs'
import { addPaint, paintedColor } from './tile-paint.mjs'
import { orbitCamera, orbitDrag } from './view-math.mjs'

/** How much one wheel notch zooms. */
const ZOOM_STEP = 1.15

/**
 * Show `geometry` on `canvas`, orbiting with the pointer. `rotation` is a
 * prop's base rotation (`prop-orientation.mjs`), which stands the model
 * before it is shown; `orient` stands it another way. `arrow`, when given,
 * draws the orientation arrow (`orientation-arrow.mjs`) out of the standing
 * model's +x side, on the table at its base, in `color` and `width` CSS
 * pixels wide on screen; it is in the scene, so the model hides the part
 * behind it. `tile`, when given, draws its painted squares
 * (`tile-paint.mjs`). `water(tile)` shows the tile's water plane (`tile-water.mjs`),
 * or none when it has none. Throws where WebGL is missing.
 *
 * @returns {{ orbit: (dx: number, dy: number) => void, zoom: (factor: number) => void, orient: (rotation: number[]) => void, water: (tile: object|null) => void, dispose: () => void }}
 */
export function createOrbitView(
  canvas,
  geometry,
  color,
  rotation = null,
  { arrow = null, tile = null } = {},
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(window.devicePixelRatio || 1)
  renderer.setSize(canvas.clientWidth || 480, canvas.clientHeight || 360, false)
  const scene = new Scene()
  addTileLights(scene)
  const material = new MeshStandardMaterial({ color, flatShading: true })
  addPaint(material, tile, paintedColor(tile))
  const mesh = new Mesh(geometry, material)
  mesh.matrixAutoUpdate = false
  scene.add(mesh)
  const arrowGeometry = new BufferGeometry()
  const arrowMaterial = new MeshBasicMaterial({
    color: arrow?.color ?? 0,
    transparent: true,
    opacity: ARROW_OPACITY,
    depthWrite: false,
    side: DoubleSide,
  })
  const waterMaterial = createWaterMaterial()
  const waterMesh = new Mesh(new BufferGeometry(), waterMaterial)
  waterMesh.visible = false
  waterMesh.matrixAutoUpdate = false
  scene.add(waterMesh)
  const arrowMesh = new Mesh(arrowGeometry, arrowMaterial)
  arrowMesh.visible = Boolean(arrow)
  arrowMesh.frustumCulled = false
  scene.add(arrowMesh)

  geometry.computeBoundingBox()
  const box = geometry.boundingBox.clone()
  // A turn moves the model's sides, not its diagonal: the camera keeps its
  // distance and aims at the middle of the model as it stands.
  const size = box.getSize(new Vector3()).length()
  const center = new Vector3()
  const standing = new Box3()
  function stand(turn) {
    if (turn) {
      mesh.matrix.copy(baseMatrix(turn, box))
    } else {
      mesh.matrix.identity()
    }
    mesh.matrixWorldNeedsUpdate = true
    waterMesh.matrix.copy(mesh.matrix)
    waterMesh.matrixWorldNeedsUpdate = true
    standing.copy(box).applyMatrix4(mesh.matrix).getCenter(center)
  }
  stand(rotation)
  const camera = new PerspectiveCamera(
    30,
    (canvas.clientWidth || 480) / (canvas.clientHeight || 360),
    size / 100,
    size * 100,
  )
  // From the south-west, as the map's 45° view looks.
  const state = { azimuth: 45, elevation: 35, distance: size * 2.2 }

  function draw() {
    const { position, elevation } = orbitCamera({
      ...state,
      target: center.toArray(),
    })
    state.elevation = elevation
    camera.position.set(...position)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    if (arrow) placeArrow()
    renderer.render(scene, camera)
  }

  /** Rebuild the arrow's ribbon for the camera as it now is. */
  function placeArrow() {
    const segments = orientationArrow({
      maxX: standing.max.x,
      centerZ: center.z,
      unit: 1 / SQUARES_PER_INCH,
    })
    const corners = arrowRibbon(
      camera,
      segments,
      standing.min.y,
      arrow.width,
      canvas.clientHeight || 360,
    )
    arrowGeometry.setAttribute('position', new BufferAttribute(corners, 3))
  }
  draw()

  return {
    orbit(dx, dy) {
      Object.assign(state, orbitDrag(state, dx, dy))
      draw()
    },
    orient(turn) {
      stand(turn)
      draw()
    },
    water(tile) {
      const water = tileWater(tile)
      waterMesh.geometry.dispose()
      waterMesh.geometry = water
        ? waterGeometry(tile, water.height, box)
        : new BufferGeometry()
      waterMesh.visible = Boolean(water)
      if (water) waterMaterial.color.set(water.color)
      draw()
    },
    zoom(factor) {
      state.distance = Math.min(
        size * 10,
        Math.max(size * 0.6, state.distance / factor),
      )
      draw()
    },
    dispose() {
      arrowGeometry.dispose()
      arrowMaterial.dispose()
      waterMesh.geometry.dispose()
      waterMaterial.dispose()
      material.dispose()
      geometry.dispose()
      renderer.dispose()
    },
  }
}

/** How finely the water height is set, in model inches. */
export const WATER_STEP = 0.01

/**
 * The water controls' starting values for `tile`: its stored water, or off
 * at half of `top` (the model's height) when it has none; `color` is its
 * extra colour, or '' when it has none.
 *
 * @param {object} tile
 * @param {number} top
 * @returns {{ enabled: boolean, height: number, color: string }}
 */
export function waterForm(tile, top) {
  const stored = tile?.water
  const height = Number.isFinite(stored?.height)
    ? stored.height
    : Math.round(top / 2 / WATER_STEP) * WATER_STEP
  return {
    enabled: Boolean(stored?.enabled),
    height: Math.min(Math.max(height, 0), top || height),
    color: tile?.colors?.[1] ?? '',
  }
}

/**
 * The tile's info with `form` stored: `water` when it is on or was stored
 * before, and the extra colour when one is set.
 *
 * @param {object} tile - The library tile (with its id)
 * @param {{ enabled: boolean, height: number, color: string }} form
 * @returns {object} The info to save, without the id
 */
export function withWater(tile, form) {
  const { id: _id, ...info } = tile
  const next = { ...info }
  if (form.enabled || info.water) {
    next.water = { enabled: form.enabled, height: form.height }
  }
  const base = info.colors?.[0] ?? '#8c8c8c'
  next.colors = form.color ? [base, form.color] : [base]
  return next
}

/**
 * @param {{
 *   tile: object|null,
 *   onClose: () => void,
 *   onEdges?: () => void,
 *   onProperties?: () => void,
 *   defineWater?: boolean,
 *   onSaved?: (tile: object) => void,
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   createView?: typeof createOrbitView,
 *   saveInfo?: typeof saveTileInfo,
 *   loadPalette?: typeof loadFilamentPalette,
 * }} props - `tile` is the library tile or prop shown (null when closed),
 *   standing by its `baseRotation` when it has one; `onEdges`, when given,
 *   adds a **Define Edges / Multicolor** action that switches to the
 *   tile's Define Edges / Multicolor modal (after asking, when the water
 *   has unsaved changes), and
 *   `onProperties` an **Edit Properties** action that switches to a prop's
 *   Edit Properties modal. `defineWater` (tiles) draws the tile in its map
 *   colour (`drawnColor`) and adds the water controls with **Save** and
 *   **Cancel** (disabled while the tile has painted squares: water and
 *   painted squares never coexist); `onSaved` hears the stored tile. `loadGeometry`,
 *   `createView`, `saveInfo` and `loadPalette` are stand-ins in tests.
 */
export function TileOrbitModal({
  tile,
  onClose,
  onEdges = null,
  onProperties = null,
  defineWater = false,
  onSaved = () => {},
  loadGeometry = loadTileGeometry,
  createView = createOrbitView,
  saveInfo = saveTileInfo,
  loadPalette = loadFilamentPalette,
}) {
  const canvas = useRef(null)
  const view = useRef(null)
  const drag = useRef(null)
  const [error, setError] = useState('')
  // The model's top, in inches: the water height's upper end.
  const [top, setTop] = useState(0)
  const [form, setForm] = useState(() => waterForm(tile, 0))
  const [saving, setSaving] = useState(false)
  const [palette, setPalette] = useState({ colors: [], error: '' })
  const theme = currentTheme.value

  useEffect(() => {
    if (!tile) return undefined
    let live = true
    setError('')
    setTop(0)
    setForm(waterForm(tile, 0))
    loadGeometry(tile.id)
      .then((geometry) => {
        if (!live || !canvas.current) return geometry.dispose()
        geometry.computeBoundingBox()
        const height = Math.max(0, geometry.boundingBox?.max.y ?? 0)
        setTop(height)
        setForm(waterForm(tile, height))
        try {
          view.current = createView(
            canvas.current,
            geometry,
            defineWater ? drawnColor(tile) : (tile.colors?.[0] ?? '#8c8c8c'),
            tile.baseRotation,
            {
              arrow: {
                color: opaque(theme.colors.primary.background),
                width: parseFloat(theme.border.width) || 2,
              },
              tile: defineWater ? tile : null,
            },
          )
        } catch (e) {
          geometry.dispose()
          log('map-editor', 'warn', `No orbit view: ${e.message}`)
          setError(`The orbit view needs WebGL: ${e.message}`)
        }
      })
      .catch((e) => live && setError(`Could not load the tile: ${e.message}`))
    return () => {
      live = false
      view.current?.dispose()
      view.current = null
    }
  }, [tile?.id])

  useEffect(() => {
    if (!tile || !defineWater) return undefined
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
  }, [tile?.id, defineWater])

  // The water as set so far, on the model.
  useEffect(() => {
    if (!tile || !defineWater) return
    view.current?.water?.({ ...tile, ...withWater(tile, form) })
  }, [tile?.id, form, top])

  const stored = waterForm(tile, top)
  const unsaved =
    defineWater &&
    (form.enabled !== stored.enabled ||
      form.color !== stored.color ||
      (form.enabled && form.height !== stored.height))

  async function save() {
    setSaving(true)
    setError('')
    try {
      const saved = await saveInfo(tile.id, withWater(tile, form))
      onSaved(saved)
      onClose()
    } catch (e) {
      setError(`Could not save the water: ${e.message}`)
    } finally {
      setSaving(false)
    }
  }

  /** Switch to Define Edges, once unsaved water changes may be dropped. */
  async function toEdges() {
    if (unsaved) {
      const choice = await showDialog(
        'The water changes are not saved. Switch to Define Edges and drop them?',
        'Unsaved Water',
        ['Discard', 'Cancel'],
      )
      if (choice !== 'Discard') return
    }
    onEdges()
  }

  function onPointerDown(e) {
    drag.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function onPointerMove(e) {
    if (!drag.current) return
    view.current?.orbit(e.clientX - drag.current.x, e.clientY - drag.current.y)
    drag.current = { x: e.clientX, y: e.clientY }
  }
  function onWheel(e) {
    e.preventDefault()
    view.current?.zoom(e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP)
  }

  const change = (part) => setForm((was) => ({ ...was, ...part }))
  // Water and painted squares never coexist (Alex, 2027-01-02).
  const painted = !tile?.water?.enabled && (tile?.painted?.length ?? 0) > 0

  return html`<${Modal}
    isOpen=${Boolean(tile)}
    onClose=${onClose}
    title=${tile?.name ?? ''}
    size="medium"
  >
    <div data-tile-orbit>
      <canvas
        ref=${canvas}
        aria-label=${tile ? `${tile.name}, orbit view` : ''}
        onPointerDown=${onPointerDown}
        onPointerMove=${onPointerMove}
        onPointerUp=${() => (drag.current = null)}
        onPointerCancel=${() => (drag.current = null)}
        onWheel=${onWheel}
        style=${{
          display: 'block',
          width: '100%',
          height: '360px',
          cursor: 'grab',
          touchAction: 'none',
          borderRadius: theme.border.radius.small,
          background: theme.colors.background.secondary,
        }}
      ></canvas>
      <${Caption}>drag to turn it around, the wheel zooms<//>
      ${
        defineWater &&
        html`<${HorizontalLayout}
          gap="medium"
          alignItems="center"
          style=${{ marginTop: theme.spacing.medium.gap }}
          data-water-controls
        >
          <${Checkbox}
            size="small"
            label="Water"
            widthScale="auto"
            checked=${form.enabled}
            disabled=${saving || painted}
            onChange=${(e) => change({ enabled: Boolean(e.target.checked) })}
            data-water-enabled
          />
          <${Slider}
            size="small"
            label="Height (inches)"
            widthScale="full"
            minAllowed=${0}
            maxAllowed=${top}
            snap=${WATER_STEP}
            value=${form.height}
            disabled=${saving || painted || !form.enabled || !top}
            onChange=${(height) => change({ height })}
            data-water-height
          />
          <${HorizontalLayout} gap="small" alignItems="center" fitContent>
            <${Label}>Water Color<//>
            <${ColorField}
              value=${form.color || DEFAULT_WATER_COLOR}
              colors=${palette.colors}
              error=${palette.error}
              disabled=${saving || painted}
              label="water colour"
              onChange=${(color) => change({ color: color.toLowerCase() })}
            />
          <//>
        <//>`
      }
      ${
        defineWater &&
        painted &&
        html`<${Caption} data-water-hint
          >squares are painted · remove them in Define Edges / Multicolor to add
          water<//
        >`
      }
      <${ErrorPanel} error=${error} />
      ${
        (onEdges || onProperties || defineWater) &&
        html`<${HorizontalLayout}
          gap="small"
          justifyContent="flex-end"
          style=${MODAL_ACTIONS_STYLE}
        >
          ${
            onEdges &&
            html`<${Button}
              size="small"
              icon="border-outer"
              onClick=${toEdges}
              disabled=${saving}
              data-switch-edges
              >Define Edges / Multicolor<//
            >`
          }
          ${
            onProperties &&
            html`<${Button}
              size="small"
              icon="edit"
              onClick=${onProperties}
              data-switch-properties
              >Edit Properties<//
            >`
          }
          ${
            defineWater &&
            html`<${Button}
                size="small"
                color="primary"
                icon="save"
                disabled=${saving}
                onClick=${save}
                data-save-water
                >Save<//
              >
              <${Button} size="small" onClick=${onClose} disabled=${saving}
                >Cancel<//
              >`
          }
        <//>`
      }
    </div>
  <//>`
}
