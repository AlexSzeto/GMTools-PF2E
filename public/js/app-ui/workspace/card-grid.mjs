// The Cards panel: a grid of cards (homebrews and rules entries), left to
// right, then top to bottom, as many to a row as the panel is wide. A card in
// the grid is its column view in a fixed card-sized box with no header; its
// own actions menu carries Float and Close (`gridCardActions`).
import { html } from 'htm/preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { css } from '../../custom-ui/goober-setup.mjs'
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
import { useStore } from './store.mjs'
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

// The id of the card being dragged: a drag's data can only be read on drop,
// so a card uses this to ignore itself while hovered.
let draggedCard = null

function isCardDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(CARD_DRAG_TYPE))
}

/**
 * Drop-zone handlers for a dragged grid card: `over` while one hovers the
 * zone (never the zone's own card, `self`), `onCard(id)` on a drop.
 */
function useCardDrop(onCard, self) {
  const [over, setOver] = useState(false)
  const accepts = (event) => isCardDrag(event) && draggedCard !== self
  const props = {
    ondragover: (event) => {
      if (!accepts(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      if (!over) setOver(true)
    },
    ondragleave: (event) => {
      if (event.currentTarget.contains?.(event.relatedTarget)) return
      setOver(false)
    },
    ondrop: (event) => {
      setOver(false)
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
 * The Float and Close items a card's actions menu ends with while the card
 * sits in the grid, where it has no header. Elsewhere, none.
 *
 * @param {{ id: string, grid?: boolean }} column
 * @param {object} state - Workspace state
 * @returns {object[]} Context menu items
 */
export function gridCardActions(column, state) {
  if (!column?.grid) return []
  return [
    {
      id: 'grid-float',
      label: 'Float',
      icon: 'window-mini',
      dividerBefore: true,
      run: () => state.floatGridCard(column.id),
    },
    {
      id: 'grid-close',
      label: 'Close',
      icon: 'x',
      run: () => state.closeGridCard(column.id),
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
  const drop = useCardDrop(
    (id) => state.moveGridCard(id, state.gridCards.value.length),
    undefined,
  )
  return html`<button
    type="button"
    class=${endClass(currentTheme.value, drop.over)}
    style=${{ width: `${width}px`, height: `${height}px` }}
    aria-label="Open Rules and Homebrews"
    data-grid-end
    data-drop-over=${drop.over ? '' : undefined}
    ...${tooltipHandlers(
      tip,
      'Click to find a card in Rules and Homebrews. Drop a card here to move it last',
    )}
    onClick=${() => onEmpty?.()}
    ...${drop.props}
  ></button>`
}

/** One card in the grid: its view in a card-sized box. */
function GridCard({ card, state, registry, links }) {
  const ref = useRef(null)
  const [flashing, setFlashing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const request = useStore(state.focusRequest)
  const drop = useCardDrop((id) => {
    const list = state.gridCards.value
    const from = list.findIndex((c) => c.id === id)
    const at = list.findIndex((c) => c.id === card.id)
    if (from < 0 || at < 0) return
    // Takes this card's slot: counted before the move, a card moving
    // forward goes after it.
    state.moveGridCard(id, at > from ? at + 1 : at)
  }, card.id)

  useEffect(() => {
    if (!request || request.id !== card.id) return
    ref.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    })
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), FLASH_MS)
    return () => clearTimeout(timer)
  }, [request])

  const View = getColumnView(card.target.kind)
  const width = defaultColumnWidth(card.target.kind)
  const column = { ...card, width, grid: true }
  // Lower-case drag handlers: Preact keeps a camel-case name as it is when
  // the element has no matching on-property, as in the test DOM, and events
  // bubbling up from inside the card then miss it.
  return html`<section
    ref=${ref}
    class=${cardClass(currentTheme.value, flashing, drop.over, dragging)}
    draggable="true"
    data-dragging=${dragging ? '' : undefined}
    data-drop-over=${drop.over ? '' : undefined}
    ondragstart=${(event) => {
      if (event.target?.closest?.(NOT_A_HANDLE)) {
        event.preventDefault()
        return
      }
      if (!event.dataTransfer) return
      draggedCard = card.id
      event.dataTransfer.setData(CARD_DRAG_TYPE, card.id)
      event.dataTransfer.setData('text/plain', card.title)
      event.dataTransfer.effectAllowed = 'move'
      setColumnDragImage(event, ref.current, card, currentTheme.value)
      setDragging(true)
    }}
    ondragend=${() => {
      draggedCard = null
      setDragging(false)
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
      panelMenu(event, () => state.closeGridCard(card.id))}
  >
    <div class="grid-card-body">
      <${View}
        column=${column}
        state=${state}
        registry=${registry}
        links=${links}
      />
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
  return html`<div class=${gridClass(currentTheme.value)} data-card-grid>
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
}
