// Columns area: the document column first, resource columns to its right.
// A column can be split into a top and a bottom row. Floating panels sit
// above the columns at a fixed size.
import { html } from 'htm/preact'
import { Fragment } from 'preact'
import { createPortal } from 'preact/compat'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { css, styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import {
  FLOATING_HEIGHT,
  columnMenuItems,
  defaultFloatingHeight,
  getColumnStatus,
  getColumnView,
} from './column-views.mjs'
import { showContextMenu } from './context-menu.mjs'
import { panelMenu } from './panel-menu.mjs'
import {
  endColumnDrag,
  startColumnDrag,
  useDocumentDrop,
} from './document-drag.mjs'
import { linkActions } from './link-actions.mjs'
import { panels } from './panel-registry.mjs'
import { useLayoutLocked, useStore } from './store.mjs'
import {
  defaultColumnWidth,
  MIN_COLUMN_WIDTH,
  columnGroups,
  isGridKind,
  workspace,
} from './workspace-state.mjs'
import { dockIntoGrid, gridDropAt, gridPointerOver } from './card-grid.mjs'
import { DROP_AREA_BORDER_WIDTH, dropAreaBorder } from './drop-area.mjs'
import { placeNear } from './click-point.mjs'
import { focusRequestedField } from './panel-focus.mjs'
import { HeaderActionsContext } from './panel-actions.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'

export const FLASH_MS = 900

const Area = styled('main')`
  grid-area: columns;
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  overflow-y: hidden;
  min-width: 0;
  min-height: 0;
  padding: ${() => currentTheme.value.spacing.medium.padding};
`

/**
 * Class for a column frame; a plain element so its ref is the DOM node. A
 * docked frame takes the theme's optional `background.panel` (the parchment
 * theme lets the page show through it); a floating one stays opaque, since it
 * sits over other panels.
 */
function frameClass(theme, flashing, dropping, dragging, floating = false) {
  return css`
    flex: 0 0 auto;
    opacity: ${dragging ? 0.5 : 1};
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: ${
      floating
        ? theme.colors.background.card
        : (theme.colors.background.panel ?? theme.colors.background.card)
    };
    border: ${
      dropping
        ? dropAreaBorder(theme, true)
        : `${DROP_AREA_BORDER_WIDTH} solid ${
            flashing
              ? theme.colors.border.highlight
              : theme.colors.border.secondary
          }`
    };
    border-radius: ${theme.border.radius.medium};
    transition: border-color 0.3s ease;
  `
}

/**
 * The height a column header has with its small icon buttons in it: one
 * small control, the header's top and bottom padding, and its bottom border.
 * A locked layout hides those buttons, so the header keeps this as its
 * minimum height to stay the same size (43px in the default theme).
 */
export function headerMinHeight(theme) {
  const { height } = theme.controlSize.small
  const padding = theme.spacing.small.padding
  return `calc(${height} + 2 * ${padding} + 1px)`
}

const Header = styled('header')`
  box-sizing: border-box;
  min-height: ${() => headerMinHeight(currentTheme.value)};
  display: flex;
  cursor: grab;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.medium.padding};
  border-bottom: 1px solid ${() => currentTheme.value.colors.border.secondary};
`

const Title = styled('h2')`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
`

const Body = styled('div')`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: ${() => currentTheme.value.spacing.large.padding};
`

const Divider = styled('div')`
  /* 8px in all: a 4px bar with 2px of space on each side. */
  flex: 0 0 4px;
  margin: 2px;
  cursor: col-resize;
  align-self: stretch;
  border-radius: ${() => currentTheme.value.border.radius.small};
  border: ${(props) =>
    dropAreaBorder(currentTheme.value, Boolean(props['data-drop-over']))};
  &:hover {
    background: ${() => currentTheme.value.colors.border.focus};
  }
`

// The bar between the two rows of a split column: drag to resize the rows.
const RowDivider = styled('div')`
  /* 8px in all: a 4px bar with 2px of space on each side. */
  flex: 0 0 4px;
  margin: 2px;
  cursor: row-resize;
  align-self: stretch;
  border-radius: ${() => currentTheme.value.border.radius.small};
  border: ${() => dropAreaBorder(currentTheme.value, false)};
  &:hover {
    background: ${() => currentTheme.value.colors.border.focus};
  }
`

// A split column: its two rows stacked, at the column's width.
const Stack = styled('div')`
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
`

const EmptyRowText = styled('div')`
  margin: auto;
  padding: ${() => currentTheme.value.spacing.large.padding};
  text-align: center;
`

// Open space to the right of the last column: dropping a document there opens
// it in a new column at the end, and dropping a column moves it to the end.
const OpenSpace = styled('div')`
  flex: 1 0 120px;
  align-self: stretch;
  border-radius: ${() => currentTheme.value.border.radius.medium};
  border: ${(props) =>
    dropAreaBorder(currentTheme.value, Boolean(props['data-drop-over']))};
`

const Empty = styled('div')`
  margin: auto;
  text-align: center;
`

/** Largest size of the picture that follows the pointer in a column drag. */
const GHOST_MAX = { width: 320, height: 240 }

/**
 * Gives a column drag its own picture: an outline of the whole column,
 * scaled down to fit, with every corner rounded and the border unbroken on
 * all four sides, and the column's title at the top. Browsers otherwise
 * picture only the dragged title bar.
 */
export function setColumnDragImage(event, frame, column, theme) {
  const transfer = event.dataTransfer
  if (!transfer || typeof transfer.setDragImage !== 'function') return null
  const rect = frame?.getBoundingClientRect?.()
  const width = rect?.width || column.width || GHOST_MAX.width
  const height = rect?.height || GHOST_MAX.height
  const scale = Math.min(1, GHOST_MAX.width / width, GHOST_MAX.height / height)
  const ghost = document.createElement('div')
  ghost.setAttribute('data-column-drag-ghost', column.id)
  Object.assign(ghost.style, {
    position: 'fixed',
    top: '-10000px',
    left: '-10000px',
    boxSizing: 'border-box',
    width: `${Math.round(width * scale)}px`,
    height: `${Math.round(height * scale)}px`,
    border: `2px solid ${theme.colors.border.highlight}`,
    borderRadius: theme.border.radius.medium,
    background: theme.colors.background.card,
    color: theme.colors.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: theme.typography.fontSize.medium,
    fontWeight: theme.typography.fontWeight.bold,
    padding: theme.spacing.small.padding,
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    textOverflow: 'ellipsis',
    pointerEvents: 'none',
  })
  ghost.textContent = column.title
  document.body.appendChild(ghost)
  try {
    transfer.setDragImage(ghost, 16, 12)
  } catch {
    // No drag pictures here (a test DOM): the drag still works.
  }
  // The browser takes its picture straight away, so the element can go.
  setTimeout(() => ghost.remove(), 0)
  return ghost
}

/**
 * Where a panel's own favorite and menu buttons go in its header
 * (`HeaderActions` portals them here). It lays its children out as header
 * items (`display: contents`), so it takes no room while empty, and it stays
 * in a locked layout, which hides only the layout buttons.
 */
function HeaderSlot({ onSlot }) {
  return html`<span
    data-header-actions
    style=${{ display: 'contents' }}
    ref=${onSlot}
  ></span>`
}

/**
 * The header button that splits a full column into two rows. Only a full
 * column shows it: once a column has two rows, empty or not, it is hidden.
 */
function SplitButton({ column, group, state }) {
  if (column.row === 'bottom' || group.split) return null
  return html`<${Button}
    size="small"
    icon="rows"
    color="transparent"
    data-split-button
    aria-label="Split into two rows"
    tooltip="split into two rows"
    onClick=${() => state.splitColumn(column.id)}
  />`
}

/** The header button that takes a docked panel out of the columns and floats it. */
function FloatButton({ column, state }) {
  return html`<${Button}
    size="small"
    icon="window-mini"
    color="transparent"
    data-float-button
    aria-label="Float"
    tooltip="float"
    onClick=${() => state.floatColumn(column.id)}
  />`
}

/**
 * One panel: header with status, title, float, split and close buttons, then its
 * view. It fills the share of its column's height in `rowStyle` (all of it
 * for a full column); its column sets the width.
 */
function Column({ column, group, state, registry, links, rowStyle }) {
  const tip = useContext(TooltipContext)
  const locked = useLayoutLocked(state)
  const ref = useRef(null)
  const [flashing, setFlashing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [slot, setSlot] = useState(null)
  const drop = useDocumentDrop(
    (doc) =>
      state.replaceColumn(
        column.id,
        { kind: 'document', path: doc.path },
        { title: doc.label },
      ),
    (id) => state.swapColumns(id, column.id),
    { self: column.id },
  )
  const request = useStore(state.focusRequest)

  useEffect(() => {
    if (!request || request.id !== column.id) return
    focusRequestedField(request, ref.current)
    if (request.quiet) return
    ref.current?.scrollIntoView?.({ behavior: 'smooth', inline: 'nearest' })
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), FLASH_MS)
    return () => clearTimeout(timer)
  }, [request])

  const View = getColumnView(column.target.kind)
  const Status = getColumnStatus(column.target.kind)
  return html`
    <section
      class=${frameClass(currentTheme.value, flashing, drop.over, dragging)}
      ref=${ref}
      data-column=${column.id}
      data-flash=${flashing}
      data-dragging=${dragging ? '' : undefined}
      data-drop-over=${drop.over ? '' : undefined}
      ...${drop.props}
      data-row=${column.row === 'bottom' ? 'bottom' : group.split ? 'top' : undefined}
      style=${rowStyle}
      onContextMenu=${(event) =>
        panelMenu(
          event,
          locked ? null : () => state.closeColumn(column.id),
          columnMenuItems(column, { state, registry }),
        )}
    >
      <${Header}
        draggable=${locked ? 'false' : 'true'}
        style=${locked ? { cursor: 'default' } : undefined}
        ...${tooltipHandlers(
          tip,
          locked
            ? 'click to scroll into view'
            : 'click to scroll into view. drag onto another column to swap, or between columns to move',
        )}
        data-column-handle=${column.id}
        onClick=${(event) => {
          if (event.target.closest?.('button')) return
          // Scroll only as far as needed to show the whole column.
          ref.current?.scrollIntoView?.({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'nearest',
          })
        }}
        onDragStart=${(event) => {
          if (locked) {
            event.preventDefault()
            return
          }
          startColumnDrag(event, column)
          setColumnDragImage(event, ref.current, column, currentTheme.value)
          setDragging(true)
        }}
        onDragEnd=${() => {
          endColumnDrag()
          setDragging(false)
        }}
      >
        ${
          Status &&
          html`<${Status}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links}
          />`
        }
        <${Title} ...${tooltipHandlers(tip, column.target.path)}
          >${column.title}<//
        >
        ${
          !locked &&
          html`<${FloatButton} column=${column} state=${state} />
            <${SplitButton} column=${column} group=${group} state=${state} />`
        }
        <${HeaderSlot} onSlot=${setSlot} />
        ${
          !locked &&
          html`<${Button}
            size="small"
            icon="x"
            color="transparent"
            tooltip="close"
            data-close-button
            onClick=${() => state.closeColumn(column.id)}
          />`
        }
      <//>
      <${Body}
        ><${HeaderActionsContext.Provider} value=${slot}
          ><${View}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links} /><//
      ><//>
    </section>
  `
}

/**
 * The empty bottom row of a split column. The next panel opened goes here; a
 * document or a panel dropped here fills it. Its Close button joins the rows,
 * so the top panel fills the column again.
 */
function EmptyRow({ group, state, rowStyle }) {
  const topId = group.top.id
  const locked = useLayoutLocked(state)
  const drop = useDocumentDrop(
    (doc) =>
      state.openInRow(
        topId,
        { kind: 'document', path: doc.path },
        { title: doc.label },
      ),
    (id) => state.moveToRow(id, topId),
    { self: topId },
  )
  return html`
    <section
      class=${frameClass(currentTheme.value, false, drop.over, false)}
      data-empty-row=${topId}
      data-drop-over=${drop.over ? '' : undefined}
      style=${rowStyle}
      ...${drop.props}
    >
      <${Header} style=${{ cursor: 'default' }}>
        <${Title}>Empty Row<//>
        ${
          !locked &&
          html`<${Button}
            size="small"
            icon="x"
            color="transparent"
            tooltip="close"
            aria-label="Close empty row"
            data-empty-row-close
            onClick=${() => state.joinColumn(topId)}
          />`
        }
      <//>
      <${EmptyRowText}>
        <${Caption}>The next panel you open goes here, or drag one in.<//>
      <//>
    </section>
  `
}

/** The bar between a split column's rows; dragging it sets the row heights. */
function RowResizer({ group, state }) {
  const tip = useContext(TooltipContext)
  const locked = useLayoutLocked(state)
  function start(event) {
    if (locked) return
    event.preventDefault()
    const stack = event.currentTarget.parentElement
    const rect = stack?.getBoundingClientRect?.()
    if (!rect?.height) return
    const move = (e) =>
      state.setRowHeight(group.top.id, (e.clientY - rect.top) / rect.height)
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }
  return html`<${RowDivider}
    role="separator"
    aria-orientation="horizontal"
    ...${tooltipHandlers(tip, locked ? null : 'drag to resize the rows')}
    style=${locked ? { cursor: 'default' } : undefined}
    data-row-divider=${group.top.id}
    onPointerDown=${start}
  />`
}

/**
 * A column at its width: its panel, or when split the top row, the row
 * divider and the bottom row. Every column renders through this, so the top
 * panel stays mounted when its column splits or joins.
 */
function ColumnStack({ group, state, registry, links }) {
  const share = group.split ? (group.top.rowHeight ?? 0.5) : 1
  const row = (grow) => ({ flex: `${grow} 1 0px`, minHeight: 0 })
  return html`
    <${Stack}
      data-column-stack=${group.top.id}
      style=${{ width: `${group.top.width}px` }}
    >
      <${Column}
        key=${group.top.id}
        column=${group.top}
        group=${group}
        state=${state}
        registry=${registry}
        links=${links}
        rowStyle=${row(share)}
      />
      ${group.split && html`<${RowResizer} group=${group} state=${state} />`}
      ${
        group.split &&
        (group.bottom
          ? html`<${Column}
              key=${group.bottom.id}
              column=${group.bottom}
              group=${group}
              state=${state}
              registry=${registry}
              links=${links}
              rowStyle=${row(1 - share)}
            />`
          : html`<${EmptyRow}
              group=${group}
              state=${state}
              rowStyle=${row(1 - share)}
            />`)
      }
    <//>
  `
}

/**
 * Drag handle that resizes the column to its left (both rows of a split
 * column). A document dropped on it opens in a new column at `index`, which
 * counts columns; a panel dropped on it moves there as a new column.
 */
function ColumnDivider({ column, state, index }) {
  const tip = useContext(TooltipContext)
  const locked = useLayoutLocked(state)
  const drop = useDocumentDrop(
    (doc) =>
      state.insertColumn(
        { kind: 'document', path: doc.path },
        { title: doc.label, index },
      ),
    (id) => state.moveColumn(id, index),
  )
  function start(event) {
    if (locked) return
    event.preventDefault()
    const startX = event.clientX
    const startWidth = column.width
    const move = (e) =>
      state.setColumnWidth(column.id, startWidth + e.clientX - startX)
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }
  return html`<${Divider}
    role="separator"
    aria-orientation="vertical"
    ...${tooltipHandlers(
      tip,
      locked ? null : `drag to resize (at least ${MIN_COLUMN_WIDTH}px)`,
    )}
    style=${locked ? { cursor: 'default' } : undefined}
    onPointerDown=${start}
    data-drop-index=${index}
    data-drop-over=${drop.over ? '' : undefined}
    ...${drop.props}
  />`
}

/**
 * A floating panel's height is its kind's (`defaultFloatingHeight`, else 3/4
 * of the default column width); its width is its kind's default column width
 * (`defaultColumnWidth`).
 */
export { FLOATING_HEIGHT }

/** Where the `index`th floating panel first appears: a cascade from the top left. */
function startPosition(index) {
  const step = 32 * (index % 8)
  return { left: 120 + step, top: 96 + step }
}

/** Keeps a floating panel's header on screen. */
function clampPosition({ left, top }) {
  const maxLeft = Math.max(0, (window.innerWidth || 0) - 120)
  const maxTop = Math.max(0, (window.innerHeight || 0) - 48)
  return {
    left: Math.min(Math.max(0, left), maxLeft || left),
    top: Math.min(Math.max(0, top), maxTop || top),
  }
}

/**
 * One floating panel: a fixed-size window over the columns. Drag its header
 * to move it. The header has its status, title, Dock (into the columns,
 * where a newly opened panel goes) and Close.
 */
function FloatingColumn({ panel, index, state, registry, links }) {
  const tip = useContext(TooltipContext)
  const locked = useLayoutLocked(state)
  const ref = useRef(null)
  const [position, setPosition] = useState(() => {
    if (panel.position) return clampPosition(panel.position)
    if (!panel.at) return startPosition(index)
    // A card opened by a click appears beside the pointer, all of it on screen.
    return placeNear(
      panel.at,
      defaultColumnWidth(panel.target.kind),
      defaultFloatingHeight(panel.target.kind),
      { width: window.innerWidth || 0, height: window.innerHeight || 0 },
      parseFloat(currentTheme.value.spacing.small.gap),
    )
  })
  const [slot, setSlot] = useState(null)
  const [flashing, setFlashing] = useState(false)
  const request = useStore(state.focusRequest)

  useEffect(() => {
    if (!request || request.id !== panel.id) return
    focusRequestedField(request, ref.current)
    if (request.quiet) return
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), FLASH_MS)
    return () => clearTimeout(timer)
  }, [request])

  function startMove(event) {
    if (event.button !== undefined && event.button !== 0) return
    if (event.target.closest?.('button')) return
    event.preventDefault()
    const startX = event.clientX
    const startY = event.clientY
    const from = position
    // A card dropped on the Card Grid docks there, in the slot under the
    // pointer; the grid outlines that slot while it is over it. In a locked
    // layout it only moves.
    const card = !locked && isGridKind(panel.target.kind)
    let hit = null
    let to = from
    const move = (e) => {
      to = clampPosition({
        left: from.left + e.clientX - startX,
        top: from.top + e.clientY - startY,
      })
      setPosition(to)
      if (card) {
        hit = gridDropAt(e.clientX, e.clientY, ref.current)
        gridPointerOver.value = hit
      }
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      // The layout keeps where it was left.
      if (to !== from) state.moveFloating?.(panel.id, to)
      if (!card) return
      gridPointerOver.value = null
      if (hit) dockIntoGrid(state, panel.target, panel.title, hit)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  const View = getColumnView(panel.target.kind)
  const Status = getColumnStatus(panel.target.kind)
  const width = defaultColumnWidth(panel.target.kind)
  const column = { ...panel, width }
  return html`
    <section
      class=${frameClass(currentTheme.value, flashing, false, false, true)}
      ref=${ref}
      data-floating-column=${panel.id}
      data-flash=${flashing}
      style=${{
        position: 'fixed',
        left: `${position.left}px`,
        top: `${position.top}px`,
        width: `${width}px`,
        height: `${defaultFloatingHeight(panel.target.kind)}px`,
        zIndex: 900 + index,
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
      }}
      onPointerDown=${() => state.raiseFloating(panel.id)}
      onContextMenu=${(event) =>
        panelMenu(
          event,
          locked ? null : () => state.closeFloating(panel.id),
          columnMenuItems(column, { state, registry }),
        )}
    >
      <${Header}
        style=${{ cursor: 'move' }}
        ...${tooltipHandlers(tip, 'drag to move')}
        data-floating-handle=${panel.id}
        onPointerDown=${startMove}
      >
        ${
          Status &&
          html`<${Status}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links}
          />`
        }
        <${Title} ...${tooltipHandlers(tip, panel.target.path)}
          >${panel.title}<//
        >
        ${
          !locked &&
          html`<${Button}
            size="small"
            icon="dock-bottom-1"
            color="transparent"
            data-dock-button
            aria-label="Dock"
            tooltip="dock"
            onClick=${() => state.dockFloating(panel.id)}
          />`
        }
        <${HeaderSlot} onSlot=${setSlot} />
        ${
          !locked &&
          html`<${Button}
            size="small"
            icon="x"
            color="transparent"
            tooltip="close"
            aria-label="Close"
            onClick=${() => state.closeFloating(panel.id)}
          />`
        }
      <//>
      <${Body}
        ><${HeaderActionsContext.Provider} value=${slot}
          ><${View}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links} /><//
      ><//>
    </section>
  `
}

/** Every floating panel, drawn over the page; the last in the list on top. */
export function FloatingColumns({
  state = workspace,
  registry = panels,
  links = linkActions,
}) {
  const floating = useStore(state.floating)
  if (floating.length === 0) return null
  // Drawn in a steady order, so raising a panel never moves it in the page
  // (a click on it still lands); its place in the list sets how high it is.
  // A panel's `key` outlives a retarget (`replaceFloating`), so it keeps its
  // place on screen.
  const keyOf = (panel) => panel.key ?? panel.id
  const steady = [...floating].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1))
  return createPortal(
    html`${steady.map(
      (panel) =>
        html`<${FloatingColumn}
          key=${keyOf(panel)}
          panel=${panel}
          index=${floating.indexOf(panel)}
          state=${state}
          registry=${registry}
          links=${links}
        />`,
    )}`,
    document.body,
  )
}

/** The right-click menu of the open space after the last column. */
function openSpaceMenu(event, state) {
  event.preventDefault()
  showContextMenu({
    x: event.clientX,
    y: event.clientY,
    items: [
      {
        id: 'close-all',
        label: 'Close All',
        icon: 'x',
        run: () => state.clearWorkspace(),
      },
    ],
  })
}

/**
 * @param {{ state?: object, registry?: object, links?: object }} props -
 *   Workspace state, panel registry and link model (default to the app's);
 *   each column view receives them with its column
 */
export function Columns({
  state = workspace,
  registry = panels,
  links = linkActions,
}) {
  const tip = useContext(TooltipContext)
  const columns = useStore(state.columns)
  const openSpace = useDocumentDrop(
    (doc) =>
      state.insertColumn(
        { kind: 'document', path: doc.path },
        { title: doc.label },
      ),
    (id) => state.moveColumn(id, columnGroups(state.columns.value).length),
  )
  if (columns.length === 0) {
    return html`
      <${Area} data-open-space ...${openSpace.props}>
        <${Empty}>
          <${Caption}>Open a document from the list on the left.<//>
        <//>
      <//>
    `
  }
  return html`
    <${Area}>
      ${columnGroups(columns).map(
        // Keyed as a pair, so closing a column moves the ones after it
        // instead of remounting them, which would lose their scroll.
        (group, index) => html`
          <${Fragment} key=${group.top.id}>
            <${ColumnStack}
              group=${group}
              state=${state}
              registry=${registry}
              links=${links}
            />
            <${ColumnDivider}
              column=${group.top}
              state=${state}
              index=${index + 1}
            />
          <//>
        `,
      )}
      <${OpenSpace}
        data-open-space
        data-drop-over=${openSpace.over ? '' : undefined}
        ...${tooltipHandlers(tip, 'right-click for workspace actions')}
        onContextMenu=${(event) => openSpaceMenu(event, state)}
        ...${openSpace.props}
      />
    <//>
  `
}

/**
 * One column frame that a page docks itself, outside the workspace's column
 * list: the same frame, header and body as a workspace column, with the
 * column drag bar on its right edge to resize it. It has no close, split,
 * float or swap; the page owns it (the map editor's tile library).
 *
 * @param {{
 *   title: string,
 *   width: number,
 *   onResize: (width: number) => void,
 *   side?: 'left'|'right',
 *   actions?: any,
 *   children?: any,
 * }} props - `width` in px; `onResize` hears every width a drag passes,
 *   never below `MIN_COLUMN_WIDTH`. `side` is the page edge it is docked
 *   at: the drag bar is on its other edge. `actions` go at the header's right.
 */
export function DockedColumn({
  title,
  width,
  onResize,
  side = 'left',
  actions = null,
  children,
  ...rest
}) {
  const tip = useContext(TooltipContext)
  const toward = side === 'right' ? -1 : 1
  function start(event) {
    event.preventDefault()
    const startX = event.clientX
    const move = (e) =>
      onResize(
        Math.max(MIN_COLUMN_WIDTH, width + toward * (e.clientX - startX)),
      )
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }
  const frame = html`<section
    class=${frameClass(currentTheme.value, false, false, false)}
    style=${{ width: `${width}px` }}
    data-docked-column
    ...${rest}
  >
    <${Header} style=${{ cursor: 'default' }}>
      <${Title}>${title}<//>
      ${actions}
    <//>
    <${Body}>${children}<//>
  </section>`
  const bar = html`<${Divider}
    role="separator"
    aria-orientation="vertical"
    data-docked-resize
    ...${tooltipHandlers(tip, `drag to resize (at least ${MIN_COLUMN_WIDTH}px)`)}
    onPointerDown=${start}
  />`
  return html`
    <${Fragment}>${side === 'right' ? [bar, frame] : [frame, bar]}<//>
  `
}

/**
 * One floating panel that a page opens itself, outside the workspace's
 * floating list: the same frame, header and body as a workspace floating
 * panel (drag the header to move it, Close at its right), with no Dock;
 * the page owns it (the map editor's Tiles Inventory).
 *
 * @param {{
 *   title: string,
 *   onClose: () => void,
 *   width?: number,
 *   height?: number,
 *   start?: { left: number, top: number },
 *   status?: any,
 *   children?: any,
 * }} props - `width` and `height` in px (`height` unset fits the content);
 *   `start` is where it first appears; `status` goes left of the title.
 */
export function FloatingWindow({
  title,
  onClose,
  width = 320,
  height,
  start = startPosition(0),
  status = null,
  children,
  ...rest
}) {
  const tip = useContext(TooltipContext)
  const [position, setPosition] = useState(() => clampPosition(start))

  function startMove(event) {
    if (event.button !== undefined && event.button !== 0) return
    if (event.target.closest?.('button')) return
    event.preventDefault()
    const startX = event.clientX
    const startY = event.clientY
    const from = position
    const move = (e) =>
      setPosition(
        clampPosition({
          left: from.left + e.clientX - startX,
          top: from.top + e.clientY - startY,
        }),
      )
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  return createPortal(
    html`<section
      class=${frameClass(currentTheme.value, false, false, false, true)}
      data-floating-window
      style=${{
        position: 'fixed',
        left: `${position.left}px`,
        top: `${position.top}px`,
        width: `${width}px`,
        ...(height ? { height: `${height}px` } : { maxHeight: '70vh' }),
        zIndex: 900,
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
      }}
      ...${rest}
    >
      <${Header}
        style=${{ cursor: 'move' }}
        ...${tooltipHandlers(tip, 'drag to move')}
        data-floating-window-handle
        onPointerDown=${startMove}
      >
        ${status}
        <${Title}>${title}<//>
        <${Button}
          size="small"
          icon="x"
          color="transparent"
          tooltip="close"
          aria-label="Close"
          onClick=${onClose}
        />
      <//>
      <${Body}>${children}<//>
    </section>`,
    document.body,
  )
}
