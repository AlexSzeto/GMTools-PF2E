/**
 * Editing a battle map on the canvas. Left-click selects the tile under the
 * pointer and left-drag moves the selection; a left-drag on empty space
 * selects by box (a dashed outline, the tiles it covers selected as it
 * grows). Right-click places the drawing tile and right-drag fills a box with
 * it; the pointer shows the drawing tile see-through, turned as it would be
 * placed, and a fill shows its outline and every tile it would add.
 * While tiles are selected nothing is placed: right-click and right-drag
 * do nothing and the drawing tile's preview hides.
 * Alt+Click on a tile makes it the drawing tile. A tile dragged from the
 * Tiles list and dropped on the grid adds one copy, keeping the selection.
 * R turns the selection, or with nothing selected the drawing tile (never a
 * placed tile that is not selected), D or Delete deletes the selection, Escape clears
 * it, Ctrl+Z undoes and Ctrl+Y or Ctrl+Shift+Z redoes. The 45° View button
 * (or V) tilts the view; tilted, the map is view only and left-drag pans.
 * Shift+R turns the map 90° clockwise on screen, top down or tilted.
 * Ctrl+Shift+O fills the squares the selected tiles cover again with their
 * tile types, largest first (`tile-optimize.mjs`). Ctrl+Shift+E walls the
 * selected floor with the selected walls (`tile-walling.mjs`).
 *
 * Only the open layer's content takes the pointer. In the Props layer the
 * same moves work on props, which centre on grid line crossings: right-click
 * places the drawing prop (never a fill), left-click selects, left-drag
 * moves in whole squares or selects by box, R turns 45°, D deletes and
 * Alt+Click picks a placed prop to draw with.
 *
 * The Visibility button opens a panel that shows or hides the tiles' edges,
 * the props and the labels, in both views. While the open layer's content
 * is hidden the map takes no edits for it (the layer counts as no layer).
 */
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { createHistory } from './history.mjs'
import { optimizeTiles } from './tile-optimize.mjs'
import { wallTiles } from './tile-walling.mjs'
import { PROP_DRAG_TYPE, TILE_DRAG_TYPE } from './tile-library.mjs'
import { MapCanvas } from './map-canvas.mjs'
import { MapCompass } from './map-compass.mjs'
import { MapLabels } from './map-labels.mjs'
import { layerHidden, visibleMap, VisibilityPanel } from './visibility.mjs'
import {
  addLabel,
  boxBetween,
  deleteProps,
  deleteTilesCarrying,
  fillBox,
  footprint,
  libraryById,
  moveProps,
  moveTilesCarrying,
  placeProp,
  placeTile,
  PROP_ROTATION_STEP,
  propAt,
  propsInBox,
  propsOf,
  rotateProps,
  rotateTileGroup,
  rotateTiles,
  snapToGridPoint,
  tileAt,
  tilesInBox,
  updateLabel,
} from './map-model.mjs'

const NO_SELECTION = new Set()

/**
 * `selection` with `index` added, or taken out when it is in it (Shift+Click
 * on a placed tile or prop); `NO_SELECTION` when nothing is left.
 *
 * @param {Set<number>} selection
 * @param {number} index
 * @returns {Set<number>}
 */
export function toggledSelection(selection, index) {
  const next = new Set(selection)
  if (next.has(index)) next.delete(index)
  else next.add(index)
  return next.size ? next : NO_SELECTION
}
const NO_PROPS = []
const ALL_VISIBLE = Object.freeze({
  edges: false,
  props: true,
  propNames: false,
  labels: true,
})

// A selection or fill box: a dashed outline in the theme's colour, no fill.
function outlineClass(theme) {
  return css`
    position: absolute;
    box-sizing: border-box;
    pointer-events: none;
    border: 2px dashed ${theme.colors.primary.background};
    border-radius: ${theme.border.radius.tiny};
  `
}

// The row over the top of the map: the hint line, then the view toggle.
function overlayClass(theme) {
  return css`
    position: absolute;
    top: ${theme.spacing.small.padding};
    left: ${theme.spacing.medium.padding};
    right: ${theme.spacing.medium.padding};
    display: flex;
    align-items: flex-start;
    gap: ${theme.spacing.medium.gap};
    pointer-events: none;
    /* Instructions on a solid rounded box, so they read over the grid. */
    & > [data-drawing-line] {
      flex: 0 1 auto;
      min-width: 0;
      margin-right: auto;
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.small.padding};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
    & [data-view-buttons] {
      pointer-events: auto;
      flex: none;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: ${theme.spacing.small.gap};
    }
    font-size: ${theme.typography.fontSize.small};
    color: ${theme.colors.text.secondary};
  `
}

/**
 * The instructions over the map for what can be done now: in the 45° view,
 * with tiles selected, with a drawing tile, or with neither.
 */
export function hintLine({
  tilted,
  drawing,
  selected,
  layer = 'tiles',
  hidden = null,
}) {
  if (tilted) {
    return '45° view · drag to pan, the wheel zooms, Shift+R turns it · Top Down to edit'
  }
  if (hidden) {
    return `${hidden} are hidden · show them in Visibility to edit them`
  }
  if (layer === 'labels') {
    return 'click the map to add a label, click a label to edit it, drag to move it, right-click for more'
  }
  if (layer === 'props') {
    if (selected > 0) {
      return 'drag to move, R turns 45°, D deletes, clicking outside selection deselects'
    }
    if (drawing) {
      return 'right-click places, R turns it 45°, Alt+Click to pick another prop'
    }
    return 'pick a prop in the list to place, or Alt+Click a prop to place copies of it'
  }
  if (selected > 0) {
    return 'drag to move, R turns, D deletes, Ctrl+Shift+O optimizes, Ctrl+Shift+E walls, clicking outside selection deselects'
  }
  if (drawing) {
    return 'right-click places, right-drag fills, R turns it, Alt+Click to pick another tile'
  }
  return 'pick a tile in the library to draw, or Alt+Click a tile to draw clones of it'
}

/**
 * Whether a key from `target` is one the map should take though the map
 * is not focused: not from the map canvas (it handles its own keys), not
 * typed in a text field, and not while a modal is open.
 */
export function offMapKey(target) {
  if (target?.closest?.('[data-map-canvas]')) return false
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false
  if (target?.isContentEditable) return false
  return !document.querySelector('[aria-modal="true"]')
}
/** Whether two placed tiles are the same tile in the same place. */
const sameTile = (a, b) =>
  Boolean(a && b) &&
  a.tile === b.tile &&
  a.x === b.x &&
  a.y === b.y &&
  a.rotation === b.rotation

/**
 * @param {{
 *   map: { name: string, tiles: object[] },
 *   tiles: object[],
 *   onChange: (map: object) => void,
 *   drawTile?: string|null,
 *   drawRotation?: number,
 *   onDrawRotation?: (rotation: number) => void,
 *   tilted?: boolean,
 *   onTilted?: (tilted: boolean) => void,
 *   deselect?: number,
 *   visibility?: { edges: boolean, props: boolean, labels: boolean },
 *   onVisibility?: (next: object) => void,
 *   onPickTile?: (id: string) => void,
 *   onSelectionCount?: (count: number) => void,
 *   onView?: (view: object|null) => void,
 *   createView?: Function,
 *   layer?: 'tiles'|'props'|'labels',
 *   props?: object[],
 *   drawProp?: string|null,
 *   drawPropRotation?: number,
 *   onDrawPropRotation?: (rotation: number) => void,
 *   onPickProp?: (id: string) => void,
 *   onNote?: (text: string) => void,
 * }} props - `props` is the props library, `drawProp` the prop a
 *   right-click places in the Props layer at `drawPropRotation` degrees,
 *   and `onPickProp` hears Alt+Click on a placed prop. `onNote` hears what
 *   Ctrl+Shift+O (tile optimization) or Ctrl+Shift+E (automatic walling)
 *   did or why it did nothing, and ''
 *   after any other edit, undo or redo.
 *   `onChange` hears every edit, undo and redo. Mount it again
 *   (a new `key`) for another map, which starts a fresh history. `tilted`
 *   shows the 45° view, which is view only. A new `deselect` value clears
 *   the selection, as a click on empty ground does (the page counts actions
 *   in the layer panel). `visibility` says whether the
 *   tiles' wall edges, the props and the labels show (`onVisibility` hears
 *   the Visibility panel change it). `onPickTile` hears Alt+Click
 *   on a placed tile; `onSelectionCount` hears how many tiles are selected
 *   whenever that changes; `onView` hears the 3D view once made.
 */
export function EditableMap({
  map,
  tiles,
  onChange,
  drawTile = null,
  drawRotation = 0,
  onDrawRotation = () => {},
  tilted = false,
  onTilted = () => {},
  deselect = 0,
  visibility = ALL_VISIBLE,
  onVisibility = () => {},
  onPickTile = () => {},
  onSelectionCount = () => {},
  onView = () => {},
  createView,
  layer: openLayer = 'tiles',
  props = NO_PROPS,
  drawProp = null,
  drawPropRotation = 0,
  onDrawPropRotation = () => {},
  onPickProp = () => {},
  onNote = () => {},
}) {
  const theme = currentTheme.value
  const lib = useMemo(() => libraryById(tiles), [tiles])
  const propLib = useMemo(() => libraryById(props), [props])
  const view = useRef(null)
  const history = useMemo(() => createHistory(), [])
  const [selection, setSelection] = useState(NO_SELECTION)
  // While dragging, the map as it would be (a move in progress).
  const [preview, setPreview] = useState(null)
  const drag = useRef(null)
  // The last group turn: the selection's indexes, the tiles it left and
  // its anchor, so the next R of the same untouched selection carries on
  // from the same start (`rotateTileGroup`).
  const groupTurn = useRef(null)
  const hover = useRef(null)
  // The exact ground point under the pointer (props centre on crossings).
  const hoverPoint = useRef(null)
  // Whether Alt (the eyedropper) is held.
  const alt = useRef(false)
  // The dashed box being dragged: `{ kind: 'select'|'fill', left, top, width, height }`.
  const [outline, setOutline] = useState(null)
  // The 3D view once made, for the labels drawn over it.
  const [madeView, setMadeView] = useState(null)
  // The label being typed: `{ index, x, y, text, font }`, index null for new.
  const [labelEdit, setLabelEditState] = useState(null)
  // The same, read at once: Enter and the field's blur both finish typing,
  // and only the first may keep the label.
  const labelEditNow = useRef(null)
  const setLabelEdit = (next) => {
    const value = typeof next === 'function' ? next(labelEditNow.current) : next
    labelEditNow.current = value
    setLabelEditState(value)
  }
  // Hidden content is not edited: its layer counts as no layer.
  const hidden = layerHidden(openLayer, visibility)
  const layer = hidden ? 'hidden' : openLayer
  const tiling = layer === 'tiles'
  const propping = layer === 'props'
  // The Visibility panel's anchor (its button) while it is open.
  const [visibilityAt, setVisibilityAt] = useState(null)

  useEffect(() => {
    history.push(map)
  }, [map])

  useEffect(() => {
    onSelectionCount(selection.size)
  }, [selection.size])

  const shown = preview ?? map

  function commit(next, nextSelection = NO_SELECTION) {
    setSelection(nextSelection)
    history.push(next)
    onChange(next)
    onNote('')
  }

  /**
   * R with several tiles selected: turn them as one piece. The anchor of
   * the last turn is kept while the same selection turns again and its
   * tiles are as that turn left them; anything else starts afresh.
   */
  function turnGroup() {
    const indexes = [...selection].sort((a, b) => a - b)
    const last = groupTurn.current
    const same =
      last &&
      last.indexes.length === indexes.length &&
      last.indexes.every((i, n) => i === indexes[n]) &&
      indexes.every((i, n) => sameTile(map.tiles[i], last.tiles[n]))
    const { map: next, anchor } = rotateTileGroup(
      map,
      lib,
      indexes,
      same ? last.anchor : null,
    )
    groupTurn.current = {
      indexes,
      tiles: indexes.map((i) => next.tiles[i]),
      anchor,
    }
    commit(next, selection)
  }

  /**
   * Ctrl+Shift+O: fill the squares the selected tiles cover again with
   * their tile types, largest first (`optimizeTiles`), as one edit.
   */
  function optimize() {
    const result = optimizeTiles(map, lib, [...selection])
    if (result.error) {
      onNote(result.error)
      return
    }
    commit(result.map, new Set(result.added))
    const made = result.added.length
    onNote(
      `optimized ${result.removed} ${result.removed === 1 ? 'tile' : 'tiles'} into ${made}`,
    )
  }

  /**
   * Ctrl+Shift+E: wall the selected floor with the selected walls
   * (`wallTiles`), as one edit.
   */
  function wallUp() {
    const result = wallTiles(map, lib, [...selection])
    if (result.error) {
      onNote(result.error)
      return
    }
    commit(result.map, new Set(result.added))
    const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
    const { walls, corners, unfilled } = result
    onNote(
      `walled with ${count(walls, 'wall')} and ${count(corners, 'corner')}` +
        (unfilled ? ` · ${count(unfilled, 'square')} left unfilled` : ''),
    )
  }

  function cellOf(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    return view.current?.screenToCell(
      e.clientX - rect.left,
      e.clientY - rect.top,
    )
  }

  /** The exact ground point under a pointer event, in squares. */
  function pointOf(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    return view.current?.screenToPoint?.(
      e.clientX - rect.left,
      e.clientY - rect.top,
    )
  }

  function clearGhosts() {
    view.current?.setGhost(null)
    view.current?.setGhostTiles?.([])
    view.current?.setGhostProps?.([])
  }

  /**
   * The drawing prop see-through at the crossing nearest the pointer, at
   * its rotation; while Alt is held, the placed prop under the pointer as
   * it would place once picked. Nothing while props are selected.
   */
  function showPropGhost(point) {
    let id = drawProp
    if (selection.size && !alt.current) id = null
    if (alt.current) {
      const index = point ? propAt(map, propLib, point) : -1
      id = index >= 0 ? propsOf(map)[index].prop : null
    }
    if (!id || !point || !propLib.has(id)) {
      clearGhosts()
      return
    }
    view.current?.setGhostProps?.([
      { prop: id, ...snapToGridPoint(point), rotation: drawPropRotation },
    ])
  }

  /**
   * The drawing tile under the pointer: see-through, under its overlay.
   * While Alt is held (the eyedropper), it is the placed tile under the
   * pointer instead, as it would draw once picked, or nothing off a tile.
   */
  function showDrawGhost(cell) {
    let id = drawTile
    // With a selection nothing is placed, so the drawing tile hides.
    if (selection.size && !alt.current) id = null
    if (alt.current) {
      const index = cell ? tileAt(map, lib, cell) : -1
      id = index >= 0 ? map.tiles[index].tile : null
    }
    const tile = id && lib.get(id)
    if (!tile || !cell) {
      clearGhosts()
      return
    }
    const { w, d } = footprint(tile, drawRotation)
    view.current?.setGhostTiles?.([
      { tile: id, x: cell.x, y: cell.y, rotation: drawRotation },
    ])
    view.current?.setGhost({ x: cell.x, y: cell.y, w, d }, true)
  }

  /** The dashed outline of a box of squares. */
  function showOutline(kind, box) {
    const rect = view.current?.cellRectToScreen?.(box)
    setOutline(rect ? { kind, ...rect } : null)
  }

  // Tilt the view to match the prop, now and whenever the view is remade.
  useEffect(() => {
    view.current?.setTilted?.(tilted)
    if (tilted) setSelection(NO_SELECTION)
  }, [tilted])

  // Only the open layer's content is edited: another layer drops the
  // selection (tiles' or props') and the drawing preview, leaving Labels
  // the typing.
  useEffect(() => {
    setSelection(NO_SELECTION)
    clearGhosts()
    if (layer !== 'labels') setLabelEdit(null)
  }, [layer])

  // An action in the layer panel clears the selection, as a click on empty
  // ground does (not on mount).
  const deselected = useRef(deselect)
  useEffect(() => {
    if (deselected.current === deselect) return
    deselected.current = deselect
    setSelection(NO_SELECTION)
  }, [deselect])

  /** Start typing a label: a new one at a grid point, or the one at `index`. */
  function editLabel(index, point) {
    if (index === null) {
      setLabelEdit({ index: null, ...point, text: '', font: 'header' })
      return
    }
    const label = map.labels?.[index]
    if (label) setLabelEdit({ index, ...label })
  }

  /** Finish typing: keep the text (dropping an empty label), or drop it. */
  function finishLabel(keep) {
    const current = labelEditNow.current
    if (!current) return
    setLabelEdit(null)
    const text = current.text.trim()
    if (current.index === null) {
      if (keep && text) {
        const { x, y, font } = current
        commit(addLabel(map, { x, y, text, font }), selection)
      }
      return
    }
    const label = map.labels?.[current.index]
    if (!keep || !label || !text || text === label.text) return
    commit(updateLabel(map, current.index, { text }), selection)
  }

  // Show the edges as chosen, now and whenever the view is remade.
  useEffect(() => {
    view.current?.setEdges?.(visibility.edges)
  }, [visibility.edges])

  function onViewReady(v) {
    view.current = v
    setMadeView(v)
    v?.setTilted?.(tilted)
    v?.setEdges?.(visibility.edges)
    onView(v)
  }

  function onPointerDown(e) {
    const cell = cellOf(e)
    if (!cell) return
    e.currentTarget.focus?.()
    if (propping && !tilted) {
      propPointerDown(e, cell)
      return
    }
    // Alt+Click picks the tile under the pointer to draw with (Tiles layer
    // only: other layers leave the tiles alone).
    if (e.button === 0 && e.altKey && tiling) {
      const index = tileAt(map, lib, cell)
      // A pick clears the selection, as a pick from the list does.
      if (index >= 0) {
        onPickTile(map.tiles[index].tile)
        setSelection(NO_SELECTION)
      }
      return
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    if (tilted) {
      // View only: a left-drag pans.
      if (e.button === 0)
        drag.current = { kind: 'pan', x: e.clientX, y: e.clientY }
      return
    }
    if (!tiling) {
      // Labels: a click on the map adds one.
      if (layer === 'labels' && e.button === 0) {
        drag.current = { kind: 'label', x: e.clientX, y: e.clientY }
      }
      return
    }
    if (e.button === 2) {
      // Nothing is placed while tiles are selected.
      if (selection.size === 0) {
        drag.current = { kind: 'fill', start: cell, end: cell }
      }
      return
    }
    if (e.button !== 0) return
    const index = tileAt(map, lib, cell)
    // Shift+Click adds a tile to the selection or takes it out.
    if (index >= 0 && e.shiftKey) {
      setSelection(toggledSelection(selection, index))
      return
    }
    if (index >= 0) {
      const picked = selection.has(index) ? selection : new Set([index])
      setSelection(picked)
      drag.current = { kind: 'move', start: cell, picked, dx: 0, dy: 0 }
    } else {
      setSelection(NO_SELECTION)
      drag.current = { kind: 'box', start: cell, end: cell }
    }
  }

  /**
   * The Props layer: Alt+Click picks, right-click places (on release, one
   * prop, nothing while props are selected), left-click selects and starts a
   * move (Shift+Click adds or takes out one prop), and on empty ground starts
   * a box.
   */
  function propPointerDown(e, cell) {
    const point = pointOf(e)
    if (!point) return
    if (e.button === 0 && e.altKey) {
      const index = propAt(map, propLib, point)
      if (index >= 0) {
        onPickProp(propsOf(map)[index].prop)
        setSelection(NO_SELECTION)
      }
      return
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    if (e.button === 2) {
      if (selection.size === 0) drag.current = { kind: 'place-prop' }
      return
    }
    if (e.button !== 0) return
    const index = propAt(map, propLib, point)
    // Shift+Click adds a prop to the selection or takes it out.
    if (index >= 0 && e.shiftKey) {
      setSelection(toggledSelection(selection, index))
      return
    }
    if (index >= 0) {
      const picked = selection.has(index) ? selection : new Set([index])
      setSelection(picked)
      drag.current = {
        kind: 'move',
        prop: true,
        start: point,
        picked,
        dx: 0,
        dy: 0,
      }
    } else {
      setSelection(NO_SELECTION)
      drag.current = { kind: 'box', prop: true, start: cell, end: cell }
    }
  }

  /** The Props layer: the preview, a move in whole squares, or a box. */
  function propPointerMove(e, cell, current) {
    const point = pointOf(e)
    if (!point) return
    if (!current) {
      alt.current = e.altKey
      showPropGhost(point)
      return
    }
    if (current.kind === 'move') {
      const dx = Math.round(point.x - current.start.x)
      const dy = Math.round(point.y - current.start.y)
      if (dx === current.dx && dy === current.dy) return
      current.dx = dx
      current.dy = dy
      const moved = moveProps(map, [...current.picked], dx, dy)
      current.result = moved
      setPreview(moved.map)
      setSelection(new Set(moved.indexes))
      return
    }
    if (current.kind === 'box') {
      current.end = cell
      const box = boxBetween(current.start, cell)
      showOutline('select', box)
      const found = propsInBox(map, propLib, box)
      setSelection(found.length ? new Set(found) : NO_SELECTION)
    }
  }

  function onPointerMove(e) {
    const cell = cellOf(e)
    if (!cell) return
    hover.current = cell
    hoverPoint.current = pointOf(e)
    const current = drag.current
    if (current?.kind === 'pan') {
      view.current?.panBy(e.clientX - current.x, e.clientY - current.y)
      current.x = e.clientX
      current.y = e.clientY
      return
    }
    if (tilted) return
    if (propping) {
      propPointerMove(e, cell, current)
      return
    }
    if (!tiling) return
    if (!current) {
      alt.current = e.altKey
      showDrawGhost(cell)
      return
    }
    if (current.kind === 'move') {
      const dx = cell.x - current.start.x
      const dy = cell.y - current.start.y
      if (dx === current.dx && dy === current.dy) return
      current.dx = dx
      current.dy = dy
      // Props and labels on the tiles go with them.
      const moved = moveTilesCarrying(map, tiles, [...current.picked], dx, dy)
      current.result = moved
      setPreview(moved.map)
      setSelection(new Set(moved.indexes))
      return
    }
    current.end = cell
    const box = boxBetween(current.start, cell)
    if (current.kind === 'box') {
      // The tiles the box covers take the selected colour as it grows.
      showOutline('select', box)
      const found = tilesInBox(map, lib, box)
      setSelection(found.length ? new Set(found) : NO_SELECTION)
      return
    }
    // A fill: one square places one tile, a bigger box shows what it adds.
    if (box.w === 1 && box.d === 1) {
      setOutline(null)
      showDrawGhost(current.start)
      return
    }
    showOutline('fill', box)
    view.current?.setGhost(null)
    if (drawTile && lib.has(drawTile)) {
      const filled = fillBox(map, lib, box, drawTile, drawRotation)
      view.current?.setGhostTiles?.(
        filled.added.map((index) => filled.map.tiles[index]),
      )
    }
  }

  function onPointerUp(e) {
    const current = drag.current
    drag.current = null
    if (!current || current.kind === 'pan') return
    if (current.kind === 'label') {
      // A click (not a drag) adds a label at the nearest grid point.
      if (Math.hypot(e.clientX - current.x, e.clientY - current.y) > 4) return
      const rect = e.currentTarget.getBoundingClientRect()
      const point = view.current?.screenToPoint?.(
        e.clientX - rect.left,
        e.clientY - rect.top,
      )
      if (point) editLabel(null, snapToGridPoint(point))
      return
    }
    if (current.kind === 'place-prop') {
      const point = pointOf(e)
      if (!point || !drawProp || !propLib.has(drawProp)) return
      commit(placeProp(map, drawProp, snapToGridPoint(point), drawPropRotation))
      return
    }
    setOutline(null)
    clearGhosts()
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
      const found = current.prop
        ? propsInBox(map, propLib, box)
        : tilesInBox(map, lib, box)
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

  /**
   * A tile dragged from the Tiles list may drop here, top down, in the
   * Tiles layer; a prop from the Props list in the Props layer.
   */
  function onDragOver(e) {
    const type = tiling ? TILE_DRAG_TYPE : propping ? PROP_DRAG_TYPE : null
    if (tilted || !type || !e.dataTransfer?.types?.includes(type)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  /**
   * One copy of the dropped tile, its top-left square under the pointer,
   * at the drawing tile's rotation; the selection stays (the new tile is
   * added last, so the selected indexes still hold).
   */
  function onDrop(e) {
    if (propping) {
      // One copy of the prop at the crossing nearest the pointer.
      const id = e.dataTransfer?.getData(PROP_DRAG_TYPE)
      if (tilted || !id || !propLib.has(id)) return
      e.preventDefault()
      const point = pointOf(e)
      if (!point) return
      commit(
        placeProp(map, id, snapToGridPoint(point), drawPropRotation),
        selection,
      )
      return
    }
    const id = e.dataTransfer?.getData(TILE_DRAG_TYPE)
    if (tilted || !tiling || !id || !lib.has(id)) return
    e.preventDefault()
    const cell = cellOf(e)
    if (!cell) return
    commit(placeTile(map, id, cell, drawRotation), selection)
  }

  function undoRedo(step) {
    const next = step === 'undo' ? history.undo() : history.redo()
    if (!next) return
    setSelection(NO_SELECTION)
    onChange(next)
    onNote('')
  }

  function onKeyDown(e) {
    const key = e.key.toLowerCase()
    const ctrl = e.ctrlKey || e.metaKey
    if (key === 'v' && !ctrl && !e.altKey) {
      e.preventDefault()
      onTilted(!tilted)
      return
    }
    // Shift+R turns the map, top down or tilted, in any layer.
    if (key === 'r' && e.shiftKey && !ctrl && !e.altKey) {
      e.preventDefault()
      view.current?.turnView?.(1)
      return
    }
    // Tilted, the map is view only.
    if (tilted) return
    if (ctrl && key === 'z' && !e.shiftKey) {
      e.preventDefault()
      undoRedo('undo')
    } else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault()
      undoRedo('redo')
    } else if (ctrl && e.shiftKey && key === 'o' && !e.altKey) {
      // The browser's own Ctrl+Shift+O (its bookmarks) never runs here.
      e.preventDefault()
      if (tiling) optimize()
    } else if (ctrl && e.shiftKey && key === 'e' && !e.altKey) {
      e.preventDefault()
      if (tiling) wallUp()
    } else if (ctrl || e.altKey) {
      return
    } else if (propping) {
      propKey(e, key)
    } else if (!tiling) {
      return
    } else if (key === 'r') {
      e.preventDefault()
      if (selection.size > 1) {
        turnGroup()
      } else if (selection.size) {
        commit(rotateTiles(map, lib, [...selection]), selection)
      } else {
        onDrawRotation((drawRotation + 90) % 360)
      }
    } else if (
      (key === 'd' || key === 'delete' || key === 'backspace') &&
      selection.size
    ) {
      e.preventDefault()
      commit(deleteTilesCarrying(map, lib, [...selection]))
    } else if (key === 'escape') {
      setSelection(NO_SELECTION)
    }
  }

  /** The Props layer's keys: R turns 45°, D or Delete deletes, Escape deselects. */
  function propKey(e, key) {
    if (key === 'r') {
      e.preventDefault()
      if (selection.size) {
        commit(rotateProps(map, [...selection]), selection)
      } else {
        onDrawPropRotation((drawPropRotation + PROP_ROTATION_STEP) % 360)
      }
    } else if (
      (key === 'd' || key === 'delete' || key === 'backspace') &&
      selection.size
    ) {
      e.preventDefault()
      commit(deleteProps(map, [...selection]))
    } else if (key === 'escape') {
      setSelection(NO_SELECTION)
    }
  }

  // R, Ctrl+Shift+O and Ctrl+Shift+E work wherever focus is (after a pick in the library
  // list, say), not only on the focused map; the canvas's own handler
  // already took them there. A text field keeps its keys, and an open modal
  // keeps every key.
  const keyDown = useRef(onKeyDown)
  keyDown.current = onKeyDown
  useEffect(() => {
    const down = (e) => {
      if (e.defaultPrevented || e.altKey) return
      const key = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey
      const turn = key === 'r' && !ctrl
      const building = (key === 'o' || key === 'e') && ctrl && e.shiftKey
      if (!turn && !building) return
      if (!offMapKey(e.target)) return
      keyDown.current(e)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  // A new drawing prop, rotation or selection shows at once under the pointer.
  useEffect(() => {
    if (!drag.current && !tilted && propping) showPropGhost(hoverPoint.current)
  }, [drawProp, drawPropRotation, propLib, selection.size > 0, propping])

  // A new drawing tile, rotation or selection shows at once under the pointer.
  useEffect(() => {
    if (!drag.current && !tilted && tiling) showDrawGhost(hover.current)
  }, [drawTile, drawRotation, lib, selection.size > 0, tiling])

  // Pressing or letting go of Alt switches the pointer's preview at once,
  // without waiting for the pointer to move.
  const altChanged = useRef(null)
  altChanged.current = (held) => {
    if (alt.current === held) return
    alt.current = held
    if (!drag.current && !tilted && tiling && hover.current)
      showDrawGhost(hover.current)
    if (!drag.current && !tilted && propping && hoverPoint.current)
      showPropGhost(hoverPoint.current)
  }
  useEffect(() => {
    const down = (e) => e.key === 'Alt' && altChanged.current(true)
    const up = (e) => e.key === 'Alt' && altChanged.current(false)
    const blur = () => altChanged.current(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  const drawing = propping
    ? (drawProp && propLib.get(drawProp)) || null
    : drawTile
      ? lib.get(drawTile)
      : null
  // What shows: without hidden props and labels, with prop names if on.
  const visible = visibleMap(shown, visibility, props)
  return html`
    <${MapCanvas}
      map=${visible}
      tiles=${tiles}
      selection=${tiling ? selection : NO_SELECTION}
      props=${props}
      propSelection=${propping ? selection : NO_SELECTION}
      createView=${createView}
      onViewReady=${onViewReady}
      canvasProps=${{
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerLeave: () => {
          hover.current = null
          if (!drag.current) clearGhosts()
        },
        onKeyDown,
        // Lowercase, so Preact binds the native event names even where the
        // element has no ondragover property (the test DOM's canvas).
        ondragover: onDragOver,
        ondrop: onDrop,
        'aria-label': `map ${map.name}`,
      }}
    >
      ${
        outline &&
        html`<div
          class=${outlineClass(theme)}
          data-select-box=${outline.kind === 'select' ? '' : undefined}
          data-fill-box=${outline.kind === 'fill' ? '' : undefined}
          style=${{
            left: `${outline.left}px`,
            top: `${outline.top}px`,
            width: `${outline.width}px`,
            height: `${outline.height}px`,
          }}
        ></div>`
      }
      <${MapLabels}
        view=${madeView}
        map=${visible}
        interactive=${layer === 'labels' && !tilted}
        editing=${labelEdit}
        onEdit=${(index) => editLabel(index)}
        onEditText=${(text) =>
          setLabelEdit((current) => current && { ...current, text })}
        onEditDone=${finishLabel}
        onChange=${(next) => commit(next, selection)}
      />
      <${MapCompass} view=${madeView} />
      <div class=${overlayClass(theme)}>
        <div data-drawing-line>
          ${hintLine({
            tilted,
            drawing,
            selected: selection.size,
            layer,
            hidden: hidden ? openLayer : null,
          })}
        </div>
        <div data-view-buttons>
          <${Button}
            size="small"
            icon=${tilted ? 'grid' : 'eye'}
            tooltip="switch between top down and 45° (V)"
            onClick=${() => onTilted(!tilted)}
            data-tilt-toggle
            >${tilted ? 'Top Down' : '45° View'}<//
          >
          <${Button}
            size="small"
            icon="eye"
            tooltip="show or hide edges, props and labels"
            aria-haspopup="true"
            aria-expanded=${visibilityAt ? 'true' : 'false'}
            onClick=${(e) => {
              const button = e.currentTarget
              setVisibilityAt((open) => (open ? null : button))
            }}
            data-visibility-toggle
            >Visibility<//
          >
        </div>
        <${VisibilityPanel}
          anchor=${visibilityAt}
          visibility=${visibility}
          onChange=${onVisibility}
          onClose=${() => setVisibilityAt(null)}
        />
      </div>
    <//>
  `
}
