/**
 * The map area: the 3D map view on a canvas that fills it. Middle-drag pans
 * and the wheel zooms toward the pointer.
 */
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import {
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { createMapView } from './map-view.mjs'

const NO_PROPS = []
const NO_SELECTION = new Set()

/** How much one wheel notch zooms. */
const ZOOM_STEP = 1.15

/** A CSS colour without its alpha, which Three.js colours do not take. */
export function opaque(color) {
  return String(color).replace(
    /rgba\(\s*([^,]+),\s*([^,]+),\s*([^,]+),[^)]*\)/,
    'rgb($1, $2, $3)',
  )
}

/** The view's colours from the theme. */
export function viewColors(theme) {
  return {
    line: opaque(theme.colors.text.secondary),
    selected: opaque(theme.colors.primary.background),
    ok: opaque(theme.colors.primary.background),
    bad: opaque(theme.colors.danger.background),
    edge: opaque(theme.colors.primary.background),
  }
}

function areaClass() {
  return css`
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    & > canvas {
      display: block;
      width: 100%;
      height: 100%;
      outline: none;
    }
  `
}

/**
 * @param {{
 *   map: { tiles: object[] },
 *   tiles: object[],
 *   selection?: Set<number>,
 *   props?: object[],
 *   propSelection?: Set<number>,
 *   createView?: typeof createMapView,
 *   onViewReady?: (view: object|null) => void,
 *   canvasProps?: object,
 *   children?: any,
 * }} props - `props` is the props library and `propSelection` the
 *   selected props' indexes. `createView` makes the 3D view (a stand-in in tests);
 *   `onViewReady` hears it once made; `canvasProps` adds handlers to the
 *   canvas; `children` overlay the map area.
 */
export function MapCanvas({
  map,
  tiles,
  selection = new Set(),
  props = NO_PROPS,
  propSelection = NO_SELECTION,
  createView = createMapView,
  onViewReady = () => {},
  canvasProps = {},
  children,
}) {
  const canvas = useRef(null)
  const view = useRef(null)
  const [error, setError] = useState('')
  // A new canvas and view each time: after a failed start (Try Again) or
  // once the browser gives back a lost WebGL context.
  const [attempt, setAttempt] = useState(0)
  const [broken, setBroken] = useState(false)
  const theme = currentTheme.value

  useEffect(() => {
    setError('')
    setBroken(false)
    try {
      view.current = createView(canvas.current, {
        colors: viewColors(currentTheme.value),
        onError: setError,
      })
    } catch (e) {
      log('map-editor', 'warn', `No map view: ${e.message}`)
      setError(
        `The map needs WebGL, which this browser could not start: ${e.message}. Try again, or reload the page if it keeps failing.`,
      )
      setBroken(true)
      onViewReady(null)
      return undefined
    }
    const current = view.current
    // A weak GPU can drop every WebGL context on the page (a big export, a
    // driver reset). Say so, and make the view again once it is back.
    const element = canvas.current
    function onLost(e) {
      e.preventDefault()
      log('map-editor', 'warn', 'The map view lost its WebGL context')
      setError(
        'The graphics card stopped drawing the map. It comes back by itself when the browser allows; reload the page if it does not.',
      )
      setBroken(true)
    }
    function onRestored() {
      log('map-editor', 'info', 'The map view got its WebGL context back')
      setAttempt((n) => n + 1)
    }
    element.addEventListener('webglcontextlost', onLost)
    element.addEventListener('webglcontextrestored', onRestored)
    current.resize()
    onViewReady(current)
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => current.resize())
        : null
    observer?.observe(canvas.current)
    return () => {
      element.removeEventListener('webglcontextlost', onLost)
      element.removeEventListener('webglcontextrestored', onRestored)
      observer?.disconnect()
      current.dispose()
      view.current = null
    }
  }, [theme, attempt])

  useEffect(() => {
    view.current?.setMap(map, tiles, selection, { props, propSelection })
  }, [map, tiles, selection, props, propSelection, theme, attempt])

  const pan = useRef(null)
  function onPointerDown(e) {
    if (e.button === 1) {
      e.preventDefault()
      pan.current = { x: e.clientX, y: e.clientY }
      canvas.current.setPointerCapture?.(e.pointerId)
      return
    }
    canvasProps.onPointerDown?.(e)
  }
  function onPointerMove(e) {
    if (pan.current) {
      view.current?.panBy(e.clientX - pan.current.x, e.clientY - pan.current.y)
      pan.current = { x: e.clientX, y: e.clientY }
      return
    }
    canvasProps.onPointerMove?.(e)
  }
  function onPointerUp(e) {
    if (pan.current && e.button === 1) {
      pan.current = null
      return
    }
    canvasProps.onPointerUp?.(e)
  }
  function onWheel(e) {
    e.preventDefault()
    const rect = canvas.current.getBoundingClientRect()
    view.current?.zoomAt(
      e.clientX - rect.left,
      e.clientY - rect.top,
      e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP,
    )
  }

  return html`
    <div class=${areaClass()} data-map-area>
      <canvas
        key=${attempt}
        ref=${canvas}
        tabindex="0"
        data-map-canvas
        ...${canvasProps}
        onPointerDown=${onPointerDown}
        onPointerMove=${onPointerMove}
        onPointerUp=${onPointerUp}
        onWheel=${onWheel}
        onContextMenu=${(e) => e.preventDefault()}
        onMouseDown=${(e) => e.button === 1 && e.preventDefault()}
      ></canvas>
      ${children}
      ${
        error &&
        html`<div
          style=${{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
        >
          <${VerticalLayout} gap="small">
            <${ErrorPanel} error=${error} />
            ${
              broken &&
              html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
                <${Button}
                  size="small"
                  icon="refresh"
                  data-map-retry
                  onClick=${() => setAttempt((n) => n + 1)}
                  >Try Again</${Button}
                >
              </${HorizontalLayout}>`
            }
          </${VerticalLayout}>
        </div>`
      }
    </div>
  `
}
