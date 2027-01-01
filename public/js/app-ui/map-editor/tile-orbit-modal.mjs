/**
 * The Orbit View of a library tile: its model in its colour and the tiles'
 * light, which a drag turns around (orbits) and the wheel zooms. **Define
 * Edges** switches to a tile's Define Edges modal, **Edit Properties** to a
 * prop's Edit Properties modal.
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
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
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
import { loadTileGeometry } from './tile-thumbs.mjs'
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
 * behind it. Throws where WebGL is missing.
 *
 * @returns {{ orbit: (dx: number, dy: number) => void, zoom: (factor: number) => void, orient: (rotation: number[]) => void, dispose: () => void }}
 */
export function createOrbitView(
  canvas,
  geometry,
  color,
  rotation = null,
  { arrow = null } = {},
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(window.devicePixelRatio || 1)
  renderer.setSize(canvas.clientWidth || 480, canvas.clientHeight || 360, false)
  const scene = new Scene()
  addTileLights(scene)
  const material = new MeshStandardMaterial({ color, flatShading: true })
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
      material.dispose()
      geometry.dispose()
      renderer.dispose()
    },
  }
}

/**
 * @param {{
 *   tile: object|null,
 *   onClose: () => void,
 *   onEdges?: () => void,
 *   onProperties?: () => void,
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   createView?: typeof createOrbitView,
 * }} props - `tile` is the library tile or prop shown (null when closed),
 *   standing by its `baseRotation` when it has one; `onEdges`, when given,
 *   adds a **Define Edges** action that switches to the tile's Define Edges
 *   modal, and `onProperties` an **Edit Properties** action that switches
 *   to a prop's Edit Properties modal; `loadGeometry` and `createView` are
 *   stand-ins in tests
 */
export function TileOrbitModal({
  tile,
  onClose,
  onEdges = null,
  onProperties = null,
  loadGeometry = loadTileGeometry,
  createView = createOrbitView,
}) {
  const canvas = useRef(null)
  const view = useRef(null)
  const drag = useRef(null)
  const [error, setError] = useState('')
  const theme = currentTheme.value

  useEffect(() => {
    if (!tile) return undefined
    let live = true
    setError('')
    loadGeometry(tile.id)
      .then((geometry) => {
        if (!live || !canvas.current) return geometry.dispose()
        try {
          view.current = createView(
            canvas.current,
            geometry,
            tile.colors?.[0] ?? '#8c8c8c',
            tile.baseRotation,
            {
              arrow: {
                color: opaque(theme.colors.primary.background),
                width: parseFloat(theme.border.width) || 2,
              },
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
      <${ErrorPanel} error=${error} />
      ${
        (onEdges || onProperties) &&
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
              onClick=${onEdges}
              data-switch-edges
              >Define Edges<//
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
        <//>`
      }
    </div>
  <//>`
}
