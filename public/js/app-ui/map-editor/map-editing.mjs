/**
 * Editing a battle map on the canvas. Left-click selects the tile under the
 * pointer and left-drag moves the selection; a left-drag on empty space
 * selects by box. Right-click places the drawing tile and right-drag fills
 * a box with it. R turns the selection (or the tile under the pointer, or
 * else the drawing tile), D or Delete deletes the selection, Escape clears
 * it, Ctrl+Z undoes and Ctrl+Y or Ctrl+Shift+Z redoes.
 */
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { createHistory } from './history.mjs'
import { MapCanvas } from './map-canvas.mjs'
import {
  boxBetween,
  deleteTiles,
  fillBox,
  footprint,
  libraryById,
  moveTiles,
  placeTile,
  rotateTiles,
  tileAt,
  tilesInBox,
} from './map-model.mjs'

const NO_SELECTION = new Set()

function overlayClass(theme) {
  return css`
    position: absolute;
    top: ${theme.spacing.small.padding};
    left: ${theme.spacing.medium.padding};
    right: ${theme.spacing.medium.padding};
    pointer-events: none;
    font-size: ${theme.typography.fontSize.small};
    color: ${theme.colors.text.secondary};
    & strong {
      color: ${theme.colors.text.primary};
      font-weight: ${theme.typography.fontWeight.bold};
    }
  `
}

/**
 * @param {{
 *   map: { name: string, tiles: object[] },
 *   tiles: object[],
 *   onChange: (map: object) => void,
 *   drawTile?: string|null,
 *   drawRotation?: number,
 *   onDrawRotation?: (rotation: number) => void,
 *   createView?: Function,
 * }} props - `onChange` hears every edit, undo and redo. Mount it again
 *   (a new `key`) for another map, which starts a fresh history.
 */
export function EditableMap({
  map,
  tiles,
  onChange,
  drawTile = null,
  drawRotation = 0,
  onDrawRotation = () => {},
  createView,
}) {
  const theme = currentTheme.value
  const lib = useMemo(() => libraryById(tiles), [tiles])
  const view = useRef(null)
  const history = useMemo(() => createHistory(), [])
  const [selection, setSelection] = useState(NO_SELECTION)
  // While dragging, the map as it would be (a move in progress).
  const [preview, setPreview] = useState(null)
  const drag = useRef(null)
  const hover = useRef(null)

  useEffect(() => {
    history.push(map)
  }, [map])

  const shown = preview ?? map

  function commit(next, nextSelection = NO_SELECTION) {
    setSelection(nextSelection)
    history.push(next)
    onChange(next)
  }

  function cellOf(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    return view.current?.screenToCell(
      e.clientX - rect.left,
      e.clientY - rect.top,
    )
  }

  function showDrawGhost(cell) {
    const tile = drawTile && lib.get(drawTile)
    if (!tile || !cell) {
      view.current?.setGhost(null)
      return
    }
    const { w, d } = footprint(tile, drawRotation)
    view.current?.setGhost({ x: cell.x, y: cell.y, w, d }, true)
  }

  function onPointerDown(e) {
    const cell = cellOf(e)
    if (!cell) return
    e.currentTarget.focus?.()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    if (e.button === 2) {
      drag.current = { kind: 'fill', start: cell, end: cell }
      return
    }
    if (e.button !== 0) return
    const index = tileAt(map, lib, cell)
    if (index >= 0) {
      const picked = selection.has(index) ? selection : new Set([index])
      setSelection(picked)
      drag.current = { kind: 'move', start: cell, picked, dx: 0, dy: 0 }
    } else {
      setSelection(NO_SELECTION)
      drag.current = { kind: 'box', start: cell, end: cell }
    }
  }

  function onPointerMove(e) {
    const cell = cellOf(e)
    if (!cell) return
    hover.current = cell
    const current = drag.current
    if (!current) {
      showDrawGhost(cell)
      return
    }
    if (current.kind === 'move') {
      const dx = cell.x - current.start.x
      const dy = cell.y - current.start.y
      if (dx === current.dx && dy === current.dy) return
      current.dx = dx
      current.dy = dy
      const moved = moveTiles(map, [...current.picked], dx, dy)
      current.result = moved
      setPreview(moved.map)
      setSelection(new Set(moved.indexes))
      return
    }
    current.end = cell
    view.current?.setGhost(
      boxBetween(current.start, cell),
      current.kind === 'fill',
    )
  }

  function onPointerUp(e) {
    const current = drag.current
    drag.current = null
    if (!current) return
    view.current?.setGhost(null)
    if (current.kind === 'move') {
      setPreview(null)
      if (current.result && (current.dx || current.dy)) {
        commit(current.result.map, new Set(current.result.indexes))
      } else {
        setSelection(current.picked)
      }
      return
    }
    const box = boxBetween(current.start, current.end)
    if (current.kind === 'box') {
      const found = tilesInBox(map, lib, box)
      setSelection(found.length ? new Set(found) : NO_SELECTION)
      return
    }
    // Fill: a click places one tile, a drag fills the box.
    if (!drawTile || !lib.has(drawTile)) return
    if (box.w === 1 && box.d === 1) {
      commit(placeTile(map, drawTile, current.start, drawRotation))
    } else {
      commit(fillBox(map, lib, box, drawTile, drawRotation).map)
    }
    showDrawGhost(cellOf(e))
  }

  function undoRedo(step) {
    const next = step === 'undo' ? history.undo() : history.redo()
    if (!next) return
    setSelection(NO_SELECTION)
    onChange(next)
  }

  function onKeyDown(e) {
    const key = e.key.toLowerCase()
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && key === 'z' && !e.shiftKey) {
      e.preventDefault()
      undoRedo('undo')
    } else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault()
      undoRedo('redo')
    } else if (ctrl || e.altKey) {
      return
    } else if (key === 'r') {
      e.preventDefault()
      const under = hover.current ? tileAt(map, lib, hover.current) : -1
      if (selection.size) {
        commit(rotateTiles(map, lib, [...selection]), selection)
      } else if (under >= 0) {
        commit(rotateTiles(map, lib, [under]))
      } else {
        onDrawRotation((drawRotation + 90) % 360)
      }
    } else if (
      (key === 'd' || key === 'delete' || key === 'backspace') &&
      selection.size
    ) {
      e.preventDefault()
      commit(deleteTiles(map, [...selection]))
    } else if (key === 'escape') {
      setSelection(NO_SELECTION)
    }
  }

  // A new drawing tile or rotation shows at once under the pointer.
  useEffect(() => {
    if (!drag.current) showDrawGhost(hover.current)
  }, [drawTile, drawRotation, lib])

  const drawing = drawTile ? lib.get(drawTile) : null
  return html`
    <${MapCanvas}
      map=${shown}
      tiles=${tiles}
      selection=${selection}
      createView=${createView}
      onViewReady=${(v) => {
        view.current = v
      }}
      canvasProps=${{
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerLeave: () => {
          hover.current = null
          if (!drag.current) view.current?.setGhost(null)
        },
        onKeyDown,
        'aria-label': `map ${map.name}`,
      }}
    >
      <div class=${overlayClass(theme)} data-drawing-line>
        ${
          drawing
            ? html`drawing <strong>${drawing.name}</strong>, ${drawRotation}° ·
                right-click places, right-drag fills, r turns it`
            : 'pick a tile in the library to draw with'
        }
        ${
          selection.size > 0 &&
          html` · ${selection.size} selected: drag to move, r turns, d deletes`
        }
      </div>
    <//>
  `
}
