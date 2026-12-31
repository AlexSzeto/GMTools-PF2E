/**
 * The Orbit View of a library tile: its model in its colour and the tiles'
 * light, which a drag turns around (orbits) and the wheel zooms. **Define
 * Edges** switches to the tile's Define Edges modal.
 */
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  Mesh,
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
import { addTileLights } from './tile-lighting.mjs'
import { loadTileGeometry } from './tile-thumbs.mjs'
import { orbitCamera, orbitDrag } from './view-math.mjs'

/** How much one wheel notch zooms. */
const ZOOM_STEP = 1.15

/**
 * Show `geometry` on `canvas`, orbiting with the pointer. Throws where
 * WebGL is missing.
 *
 * @returns {{ orbit: (dx: number, dy: number) => void, zoom: (factor: number) => void, dispose: () => void }}
 */
export function createOrbitView(canvas, geometry, color) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(window.devicePixelRatio || 1)
  renderer.setSize(canvas.clientWidth || 480, canvas.clientHeight || 360, false)
  const scene = new Scene()
  addTileLights(scene)
  const material = new MeshStandardMaterial({ color, flatShading: true })
  scene.add(new Mesh(geometry, material))

  geometry.computeBoundingBox()
  const center = geometry.boundingBox.getCenter(new Vector3())
  const size = geometry.boundingBox.getSize(new Vector3()).length()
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
    renderer.render(scene, camera)
  }
  draw()

  return {
    orbit(dx, dy) {
      Object.assign(state, orbitDrag(state, dx, dy))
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
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 * }} props - `tile` is the library tile shown (null when closed);
 *   `onEdges`, when given, adds a **Define Edges** action that switches to
 *   the tile's Define Edges modal
 */
export function TileOrbitModal({
  tile,
  onClose,
  onEdges = null,
  loadGeometry = loadTileGeometry,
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
          view.current = createOrbitView(
            canvas.current,
            geometry,
            tile.colors?.[0] ?? '#8c8c8c',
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
        onEdges &&
        html`<${HorizontalLayout}
          gap="small"
          justifyContent="flex-end"
          style=${MODAL_ACTIONS_STYLE}
        >
          <${Button} icon="border-outer" onClick=${onEdges} data-switch-edges
            >Define Edges<//
          >
        <//>`
      }
    </div>
  <//>`
}
