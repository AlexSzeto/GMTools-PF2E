// The Cards panel: a grid of cards (homebrews and rules entries), left to
// right, then top to bottom, as many to a row as the panel is wide. A card in
// the grid is its column view in a fixed card-sized box with no header: a
// close button (`GridCloseButton`) at its top right, and its actions, Float
// and Close panel in its right-click menu.
import { html } from 'htm/preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { HeaderActionsContext } from './panel-actions.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  defaultFloatingHeight,
  getColumnView,
  registerColumnView,
} from './column-views.mjs'
import { DROP_AREA_BORDER_WIDTH, dropAreaBorder } from './drop-area.mjs'
import { setColumnDragImage } from './columns.mjs'
import { linkActions } from './link-actions.mjs'
import { panelMenu } from './panel-menu.mjs'
import { panels } from './panel-registry.mjs'
import { createStore, useLayoutLocked, useStore } from './store.mjs'
import {
  CARD_GRID_TARGET,
  CARD_GRID_TITLE,
  defaultColumnWidth,
  workspace,
} from './workspace-state.mjs'

/** How long a focused card's border stays highlighted, as a column's does. */
const FLASH_MS = 900

/** Data type a dragged grid card carries: the card's id. */
export const CARD_DRAG_TYPE = 'application/x-gmtools-card'

/**
 * Where a drag on a card must not start: links, buttons, fields and pick
 * text keep their own pointer behaviour.
 */
const NOT_A_HANDLE =
  'a, button, input, textarea, select, [contenteditable], [data-target], [role="button"]'

/**
 * Data type a dragged card target carries (a Rules and Homebrews result):
 * JSON `{ kind, path, title }`.
 */
export const CARD_TARGET_DRAG_TYPE = 'application/x-gmtools-card-target'

/**
 * Data type that marks a card target drag as a Rulebook entry (a Rule
 * result): the Rulebook takes it, the Card Grid does not.
 */
export const RULEBOOK_DRAG_TYPE = 'application/x-gmtools-rulebook'

// The id of the card being dragged: a drag's data can only be read on drop,
// so a card uses this to ignore itself while hovered.
let draggedCard = null
// The card target being dragged, standing in when a drop zone cannot read
// the drag's data.
let draggedTarget = null

/**
 * Where a floating card being moved would dock: `{ card: id }` over a grid
 * card, `{ end: true }` over the end slot or the grid's open space, or null.
 * Read by the grid's cards and end slot to show the drop outline.
 */
export const gridPointerOver = createStore(null)

/**
 * What of the Card Grid is under the pointer at `x`, `y`, looking past
 * `skip` (the floating panel being moved): `{ card: id }`, `{ end: true }`
 * for the end slot or open space, or null when it is not the grid.
 */
export function gridDropAt(x, y, skip) {
  const under = document.elementsFromPoint?.(x, y) ?? []
  const top = under.find((el) => !skip?.contains?.(el))
  if (!top?.closest) return null
  const card = top.closest('[data-grid-card]')
  if (card) return { card: card.dataset.gridCard }
  if (top.closest('[data-card-grid]')) return { end: true }
  return null
}

/**
 * Docks a card into the grid where `hit` (from `gridDropAt`) says: in that
 * card's slot, or last.
 */
export function dockIntoGrid(state, target, title, hit) {
  return openDropped(state, { ...target, title }, hit?.card)
}

function hasType(event, type) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(type))
}

function isCardDrag(event) {
  return hasType(event, CARD_DRAG_TYPE)
}

/** Whether a drag carries a Rulebook entry (a Rule result). */
export function isRulebookDrag(event) {
  return hasType(event, RULEBOOK_DRAG_TYPE)
}

/**
 * Starts dragging a card that is not open yet (a search result), to drop it
 * in the Card Grid.
 *
 * @param {DragEvent} event
 * @param {{ kind: string, path: string }} target
 * @param {{ title?: string, text?: string, rulebook?: boolean }} [options] -
 *   `text` is the plain-text form (the result's link markdown); `rulebook`
 *   marks a Rule result, which drops in the Rulebook instead of the grid
 */
export function startCardTargetDrag(
  event,
  target,
  { title, text, rulebook = false } = {},
) {
  if (!event.dataTransfer) return
  const payload = { kind: target.kind, path: target.path, title }
  draggedTarget = payload
  event.dataTransfer.setData(CARD_TARGET_DRAG_TYPE, JSON.stringify(payload))
  if (rulebook) event.dataTransfer.setData(RULEBOOK_DRAG_TYPE, '1')
  if (text) event.dataTransfer.setData('text/plain', text)
  event.dataTransfer.effectAllowed = 'copyMove'
}

/** Ends a card target drag, dropped or not. */
export function endCardTargetDrag() {
  draggedTarget = null
}

function readCardTargetDrag(event) {
  const raw = event.dataTransfer?.getData(CARD_TARGET_DRAG_TYPE)
  if (!raw) return draggedTarget
  try {
    const payload = JSON.parse(raw)
    return typeof payload?.kind === 'string' &&
      typeof payload?.path === 'string'
      ? payload
      : null
  } catch {
    return null
  }
}

/**
 * Whether a drag carries a card from elsewhere: a Card Grid card or a card
 * target (a Rules and Homebrews result). Only the types can be read before
 * the drop.
 */
export function isAnyCardDrag(event) {
  return isCardDrag(event) || hasType(event, CARD_TARGET_DRAG_TYPE)
}

/**
 * The target a dropped card stands for, `{ kind, path, title }`, or null:
 * a card target's own, or a grid card's from its panel id (`kind:path`).
 * Clears the drag it reads.
 */
export function droppedCardTarget(event) {
  if (hasType(event, CARD_TARGET_DRAG_TYPE) && !isCardDrag(event)) {
    const payload = readCardTargetDrag(event)
    draggedTarget = null
    return payload
  }
  if (!isCardDrag(event)) return null
  const id = event.dataTransfer?.getData(CARD_DRAG_TYPE) || draggedCard
  draggedCard = null
  const at = typeof id === 'string' ? id.indexOf(':') : -1
  if (at <= 0) return null
  return { kind: id.slice(0, at), path: id.slice(at + 1) }
}

/**
 * Drop-zone handlers for a dragged grid card or card target: `over` while
 * one hovers the zone (never the zone's own card, `self`); `onCard(id)` on a
 * card's drop, `onTarget({ kind, path, title })` on a target's.
 */
function useCardDrop(onCard, self, onTarget) {
  const [over, setOver] = useState(false)
  // A Rule result goes to the Rulebook, never the grid.
  const isTargetDrag = (event) =>
    Boolean(onTarget) &&
    hasType(event, CARD_TARGET_DRAG_TYPE) &&
    !isRulebookDrag(event)
  const accepts = (event) =>
    (isCardDrag(event) && draggedCard !== self) || isTargetDrag(event)
  const props = {
    ondragover: (event) => {
      if (!accepts(event)) return
      event.preventDefault()
      if (event.dataTransfer)
        event.dataTransfer.dropEffect = isCardDrag(event) ? 'move' : 'copy'
      if (!over) setOver(true)
    },
    ondragleave: (event) => {
      if (event.currentTarget.contains?.(event.relatedTarget)) return
      setOver(false)
    },
    ondrop: (event) => {
      setOver(false)
      if (isTargetDrag(event) && !isCardDrag(event)) {
        event.preventDefault()
        event.stopPropagation()
        const payload = readCardTargetDrag(event)
        draggedTarget = null
        if (payload) onTarget(payload)
        return
      }
      if (!isCardDrag(event)) return
      event.preventDefault()
      event.stopPropagation()
      const id = event.dataTransfer?.getData(CARD_DRAG_TYPE) || draggedCard
      draggedCard = null
      if (id && id !== self) onCard(id)
    },
  }
  return { over, props }
}

function gridClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: ${theme.spacing.medium.gap};
    min-height: 100%;
  `
}

function cardClass(theme, flashing, dropping, dragging) {
  return css`
    flex: 0 0 auto;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-height: 0;
    opacity: ${dragging ? 0.5 : 1};
    cursor: grab;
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
    & > .grid-card-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: ${theme.spacing.large.padding};
    }
  `
}

/**
 * The close button at the top right of a card in the grid, where it has no
 * header: a column header's Close, an `x` with no background.
 *
 * @param {{ column: { id: string }, state: object }} props
 */
export function GridCloseButton({ column, state }) {
  // A locked layout keeps its cards.
  if (useLayoutLocked(state)) return null
  return html`<${Button}
    type="button"
    size="small"
    icon="x"
    color="transparent"
    tooltip="close"
    aria-label="Close"
    data-grid-close
    onClick=${() => state.closeGridCard(column.id)}
  />`
}

/** Link actions a grid card leaves out of its menu: it is in the grid. */
const IN_GRID = new Set(['open-column'])

/**
 * A grid card's right-click menu items: its link actions, then Float
 * (`panelMenu` adds Close panel).
 */
function gridCardMenuItems(card, state, links, locked) {
  const actions = links
    .getLinkActions(card.target)
    .filter((action) => !IN_GRID.has(action.id))
  if (locked) return actions
  return [
    ...actions,
    {
      id: 'grid-float',
      label: 'Float',
      icon: 'window-mini',
      dividerBefore: true,
      run: () => state.floatGridCard(card.id),
    },
  ]
}

/**
 * The empty slot after the last card: a faint dashed box the size of a card.
 * A card dropped on it moves to the end; a click runs `onEmpty`.
 */
function endClass(theme, dropping) {
  return css`
    flex: 0 0 auto;
    box-sizing: border-box;
    border: ${
      dropping
        ? dropAreaBorder(theme, true)
        : `${DROP_AREA_BORDER_WIDTH} dashed ${theme.colors.border.secondary}`
    };
    border-radius: ${theme.border.radius.medium};
    background: none;
    padding: 0;
    opacity: ${dropping ? 1 : 0.55};
    cursor: pointer;
    &:hover,
    &:focus-visible {
      opacity: 1;
      background: ${theme.colors.background.hover};
      outline: none;
    }
  `
}

function EndSlot({ state, onEmpty, width, height }) {
  const tip = useContext(TooltipContext)
  const pointer = useStore(gridPointerOver)
  const drop = useCardDrop(
    (id) => state.moveGridCard(id, state.gridCards.value.length),
    undefined,
    (payload) => openDropped(state, payload),
  )
  return html`<button
    type="button"
    class=${endClass(currentTheme.value, drop.over || Boolean(pointer?.end))}
    style=${{ width: `${width}px`, height: `${height}px` }}
    aria-label="Open Rules and Homebrews"
    data-grid-end
    data-drop-over=${drop.over || pointer?.end ? '' : undefined}
    ...${tooltipHandlers(
      tip,
      'click to find a card in Rules and Homebrews. drop a card here to move it last',
    )}
    onClick=${() => onEmpty?.()}
    ...${drop.props}
  ></button>`
}

/**
 * Opens a dropped card target in the grid: in the slot of the card it was
 * dropped on (`onId`), else last. A target already in the grid moves there,
 * as a dragged grid card would.
 */
function openDropped(state, { kind, path, title }, onId) {
  const target = { kind, path }
  const list = state.gridCards.value
  const at = onId ? list.findIndex((c) => c.id === onId) : list.length
  const from = list.findIndex((c) => c.id === `${kind}:${path}`)
  const index = from >= 0 && at > from ? at + 1 : at
  return state.openInGrid(target, { title, index: Math.max(index, 0) })
}

/** One card in the grid: its view in a card-sized box. */
function GridCard({ card, state, registry, links }) {
  const ref = useRef(null)
  const [flashing, setFlashing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const request = useStore(state.focusRequest)
  const pointer = useStore(gridPointerOver)
  const locked = useLayoutLocked(state)
  // Where the pointer held the card when its drag started, so a card dragged
  // out of the grid floats where it was let go.
  const grip = useRef({ x: 0, y: 0 })
  const drop = useCardDrop(
    (id) => {
      const list = state.gridCards.value
      const from = list.findIndex((c) => c.id === id)
      const at = list.findIndex((c) => c.id === card.id)
      if (from < 0 || at < 0) return
      // Takes this card's slot: counted before the move, a card moving
      // forward goes after it.
      state.moveGridCard(id, at > from ? at + 1 : at)
    },
    card.id,
    (payload) => openDropped(state, payload, card.id),
  )

  useEffect(() => {
    if (!request || request.id !== card.id || request.quiet) return
    ref.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    })
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), FLASH_MS)
    return () => clearTimeout(timer)
  }, [request])

  /** Whether a point is outside the grid (a cancelled drag's 0, 0 is not). */
  function outsideGrid(x, y) {
    if (x === 0 && y === 0) return false
    const grid = ref.current?.closest?.('[data-card-grid]')
    const box = grid?.getBoundingClientRect?.()
    return !(
      box &&
      x >= box.left &&
      x <= box.right &&
      y >= box.top &&
      y <= box.bottom
    )
  }

  function floatAt(x, y) {
    state.floatGridCard(card.id, {
      position: { left: x - grip.current.x, top: y - grip.current.y },
    })
  }

  /**
   * A drag that ended with no drop outside the grid floats the card where
   * it was let go. A cancelled drag reports no place (0, 0) and does nothing.
   * Normally the drop outside is taken by `acceptDropOutside` and this sees
   * `dropEffect: 'move'`; it is the fallback for a drop nothing saw.
   */
  function floatIfOutside(event) {
    if (
      event.dataTransfer?.dropEffect &&
      event.dataTransfer.dropEffect !== 'none'
    )
      return
    const x = event.clientX ?? 0
    const y = event.clientY ?? 0
    if (outsideGrid(x, y)) floatAt(x, y)
  }

  // While the card is dragged, a drop outside the grid that no drop target
  // takes is accepted here and floats the card. An accepted drop ends the
  // drag without the browser's snap-back of the drag image.
  const stopAccepting = useRef(null)
  function acceptDropOutside() {
    stopAccepting.current?.()
    const take = (event) =>
      !event.defaultPrevented &&
      outsideGrid(event.clientX ?? 0, event.clientY ?? 0)
    const onDragOver = (event) => {
      if (!take(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    }
    const onDrop = (event) => {
      if (!take(event)) return
      event.preventDefault()
      // Floating unmounts this card, so its dragend may never arrive: end
      // the drag here first.
      draggedCard = null
      stopAccepting.current?.()
      floatAt(event.clientX, event.clientY)
    }
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('drop', onDrop)
    stopAccepting.current = () => {
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('drop', onDrop)
      stopAccepting.current = null
    }
  }
  useEffect(() => () => stopAccepting.current?.(), [])

  const dropping = drop.over || pointer?.card === card.id
  const View = getColumnView(card.target.kind)
  const width = defaultColumnWidth(card.target.kind)
  const column = { ...card, width, grid: true }
  // Lower-case drag handlers: Preact keeps a camel-case name as it is when
  // the element has no matching on-property, as in the test DOM, and events
  // bubbling up from inside the card then miss it.
  return html`<section
    ref=${ref}
    class=${cardClass(currentTheme.value, flashing, dropping, dragging)}
    draggable=${locked ? 'false' : 'true'}
    data-dragging=${dragging ? '' : undefined}
    data-drop-over=${dropping ? '' : undefined}
    ondragstart=${(event) => {
      if (locked || event.target?.closest?.(NOT_A_HANDLE)) {
        event.preventDefault()
        return
      }
      if (!event.dataTransfer) return
      draggedCard = card.id
      const box = ref.current?.getBoundingClientRect?.()
      grip.current = {
        x: (event.clientX ?? 0) - (box?.left ?? 0),
        y: (event.clientY ?? 0) - (box?.top ?? 0),
      }
      event.dataTransfer.setData(CARD_DRAG_TYPE, card.id)
      event.dataTransfer.setData('text/plain', card.title)
      event.dataTransfer.effectAllowed = 'move'
      setColumnDragImage(event, ref.current, card, currentTheme.value)
      setDragging(true)
      acceptDropOutside()
    }}
    ondragend=${(event) => {
      draggedCard = null
      stopAccepting.current?.()
      setDragging(false)
      floatIfOutside(event)
    }}
    ...${drop.props}
    style=${{
      width: `${width}px`,
      height: `${defaultFloatingHeight(card.target.kind)}px`,
    }}
    aria-label=${card.title}
    data-grid-card=${card.id}
    data-flash=${flashing}
    onContextMenu=${(event) =>
      panelMenu(
        event,
        locked ? null : () => state.closeGridCard(card.id),
        gridCardMenuItems(card, state, links, locked),
      )}
  >
    <div class="grid-card-body">
      <${HeaderActionsContext.Provider} value=${undefined}>
        <${View}
          column=${column}
          state=${state}
          registry=${registry}
          links=${links}
        />
      <//>
    </div>
  </section>`
}

/**
 * The Cards panel's view: every card in the grid, in order.
 *
 * @param {{ state?: object, registry?: object, links?: object,
 *   onEmpty?: () => void }} props
 */
export function CardGrid({
  state = workspace,
  registry = panels,
  links = linkActions,
  onEmpty,
}) {
  const cards = useStore(state.gridCards)
  const last = cards[cards.length - 1]
  const kind = last?.target.kind ?? 'card'
  // The grid's open space takes a dropped result too, opening it last.
  const drop = useCardDrop(
    (id) => state.moveGridCard(id, state.gridCards.value.length),
    undefined,
    (payload) => openDropped(state, payload),
  )
  return html`<div
    class=${gridClass(currentTheme.value)}
    data-card-grid
    ...${drop.props}
  >
    ${cards.map(
      (card) =>
        html`<${GridCard}
          key=${card.id}
          card=${card}
          state=${state}
          registry=${registry}
          links=${links}
        />`,
    )}
    <${EndSlot}
      state=${state}
      onEmpty=${onEmpty}
      width=${defaultColumnWidth(kind)}
      height=${defaultFloatingHeight(kind)}
    />
  </div>`
}

/**
 * The Card Grid's width when it opens: two cards side by side (350 px each),
 * the gap between them, the panel's padding and border, and room for its
 * scroll bar, so the two still fit once the cards overflow.
 */
export const CARD_GRID_WIDTH = 2 * 350 + 8 + 2 * 16 + 2 * 2 + 16

/** What a click on the grid's empty end slot does (set by the rules feature). */
let emptyAction = null

/** Sets what a click on the grid's empty end slot does. */
export function setCardGridEmptyAction(action) {
  emptyAction = action
}

/**
 * Registers the Cards panel's column view for a workspace. Called by every
 * feature with cards, so it is there whichever of them a workspace has.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function registerCardGrid({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registerColumnView(
    CARD_GRID_TARGET.kind,
    () =>
      html`<${CardGrid}
        state=${state}
        registry=${registry}
        links=${links}
        onEmpty=${() => emptyAction?.(state)}
      />`,
    { title: CARD_GRID_TITLE, width: CARD_GRID_WIDTH },
  )
  // Opens the Card Grid docked where a new panel goes, or focuses it.
  state.registerMenuEntry({
    id: 'card-grid',
    label: CARD_GRID_TITLE,
    icon: 'grid',
    onClick: () =>
      state.openColumn(CARD_GRID_TARGET, {
        placement: 'beside',
        title: CARD_GRID_TITLE,
      }),
  })
}
