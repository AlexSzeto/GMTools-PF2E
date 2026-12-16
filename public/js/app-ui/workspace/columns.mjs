// Columns area: the document column first, resource columns to its right.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css, styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import {
  columnMenuItems,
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
import { useStore } from './store.mjs'
import { MIN_COLUMN_WIDTH, workspace } from './workspace-state.mjs'
import { DROP_AREA_BORDER_WIDTH, dropAreaBorder } from './drop-area.mjs'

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

/** Class for a column frame; a plain element so its ref is the DOM node. */
function frameClass(theme, flashing, dropping, dragging) {
  return css`
    flex: 0 0 auto;
    opacity: ${dragging ? 0.5 : 1};
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: ${theme.colors.background.card};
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

const Header = styled('header')`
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
  flex: 0 0 8px;
  cursor: col-resize;
  align-self: stretch;
  border-radius: ${() => currentTheme.value.border.radius.small};
  border: ${(props) =>
    dropAreaBorder(currentTheme.value, Boolean(props['data-drop-over']))};
  &:hover {
    background: ${() => currentTheme.value.colors.border.focus};
  }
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

/** One column: header with title and close button, then its view. */
function Column({ column, state, registry, links }) {
  const ref = useRef(null)
  const [flashing, setFlashing] = useState(false)
  const [dragging, setDragging] = useState(false)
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
      style=${{ width: `${column.width}px` }}
      onContextMenu=${(event) =>
        panelMenu(
          event,
          () => state.closeColumn(column.id),
          columnMenuItems(column, { state, registry }),
        )}
    >
      <${Header}
        draggable="true"
        title="Click to scroll into view. Drag onto another column to swap, or between columns to move"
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
          startColumnDrag(event, column)
          setColumnDragImage(event, ref.current, column, currentTheme.value)
          setDragging(true)
        }}
        onDragEnd=${() => {
          endColumnDrag()
          setDragging(false)
        }}
      >
        <${Title} title=${column.target.path}>${column.title}<//>
        ${
          Status &&
          html`<${Status}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links}
          />`
        }
        <${Button}
          size="small"
          icon="x"
          color="transparent"
          tooltip="Close"
          onClick=${() => state.closeColumn(column.id)}
        />
      <//>
      <${Body}
        ><${View}
          column=${column}
          state=${state}
          registry=${registry}
          links=${links}
      /><//>
    </section>
  `
}

/**
 * Drag handle that resizes the column to its left. A document dropped on it
 * opens in a new column at `index`; a column dropped on it moves there.
 */
function ColumnDivider({ column, state, index }) {
  const drop = useDocumentDrop(
    (doc) =>
      state.insertColumn(
        { kind: 'document', path: doc.path },
        { title: doc.label, index },
      ),
    (id) => state.moveColumn(id, index),
  )
  function start(event) {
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
    title=${`Drag to resize (at least ${MIN_COLUMN_WIDTH}px)`}
    onPointerDown=${start}
    data-drop-index=${index}
    data-drop-over=${drop.over ? '' : undefined}
    ...${drop.props}
  />`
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
        label: 'Close all',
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
  const columns = useStore(state.columns)
  const openSpace = useDocumentDrop(
    (doc) =>
      state.insertColumn(
        { kind: 'document', path: doc.path },
        { title: doc.label },
      ),
    (id) => state.moveColumn(id, state.columns.value.length),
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
      ${columns.map(
        (column, index) => html`
          <${Column}
            key=${column.id}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links}
          />
          <${ColumnDivider}
            key=${`${column.id}-divider`}
            column=${column}
            state=${state}
            index=${index + 1}
          />
        `,
      )}
      <${OpenSpace}
        data-open-space
        data-drop-over=${openSpace.over ? '' : undefined}
        title="Right-click for workspace actions"
        onContextMenu=${(event) => openSpaceMenu(event, state)}
        ...${openSpace.props}
      />
    <//>
  `
}
